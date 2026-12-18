# Data Model: إغلاق فجوات الحسابات والخزائن والتقارير

**Branch**: `010-accounting-gaps-closure` | **Date**: 2026-12-17  
**Type**: Additive (لا حذف/إعادة تسمية لأي جدول/عمود قائم)

## المبادئ العامة

- المبالغ `DECIMAL(18,4)`؛ IDs `INT UNSIGNED`/`BIGINT UNSIGNED` حسب النمط القائم.
- كل مستند مالي: `status`, `created_by`, `created_at`, `updated_at` (عند الحاجة), `client_uuid`/idempotency key UNIQUE NULL، `journal_entry_id` NULLABLE FK منطقي (بدون FK صلب إن كان يسبب دورات؛ المراجعة بالتطبيق) أو مرجع رقمي.
- الإلغاء = `status='cancelled'` + قيد عكسي (`reversed`/reversal entry)؛ لا DELETE.

## الكيانات الجديدة/الممتدة

### A. Opening Balance Batch (جديد: `opening_balance_batches`)
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| batch_no | VARCHAR(30) UNIQUE | `OB-YYYY-000001` |
| opening_date | DATE NOT NULL | تاريخ الأرصدة |
| status | ENUM('draft','posted','cancelled') | posted = مرحّل |
| total_debit/total_credit | DECIMAL(18,4) | يجب التساوي |
| notes | VARCHAR(255) | |
| journal_entry_id | BIGINT UNSIGNED NULL | قيد الافتتاحية المجمّع |
| posted_by/posted_at | NULLABLE | |
| created_by | INT UNSIGNED | |

**`opening_balance_lines`**
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| batch_id | FK -> opening_balance_batches | |
| account_id | FK -> accounts | leaf فقط |
| party_type | ENUM('customer','supplier','rep_treasury') NULL | حسب PARTY_RULES |
| party_id | INT UNSIGNED NULL | |
| debit / credit | DECIMAL(18,4) | واحد منهما >0 أو صفر حسب السطر |
| line_note | VARCHAR(255) | |

**Constraints**: خط واحد طرفيًا لكل party_type+party_id+account ضمن الدفعة (UNIQUE). منع الإنشاء/الاعتماد إذا وُجد أي `journal_entries.status IN ('posted','reversed')`.

**State**: draft -> posted (ينشئ journal_entry source=`opening_balance` id=batch_id event=`opening`)؛ posted -> cancelled فقط عبر reversal (نادر/مقيد) أو يُمنع حسب السياسة — الافتراضي: منع الإلغاء بعد وجود حركات لاحقة؛ السماح بعكس قبل أي حركة أخرى (يتحقق بالاستعلام).

### B. Cash Receipt Voucher (جديد: `cash_receipts`)
يمثل سند قبض عميل / سلفة عميل / إيراد آخر.
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| receipt_no | VARCHAR(30) UNIQUE | CRV-... |
| receipt_date | DATE | |
| treasury_id | FK treasuries | خزنة الاستلام |
| kind | ENUM('customer_collection','customer_advance','other_income') | |
| customer_id | FK customers NULL | مطلوب لـ collection/advance |
| amount | DECIMAL(18,4) > 0 | |
| payment_method | ENUM('cash') default cash | extensible |
| reference_no / notes | VARCHAR | |
| status | ENUM('posted','cancelled') | ينشأ posted مباشرة (ذري) أو draft ثم post؛ الافتراضي posted ذري |
| journal_entry_id | BIGINT NULL | |
| source_visit_id / source_invoice_id | NULLABLE | اختياري |
| client_uuid | CHAR(36) UNIQUE NULL | idempotency |
| created_by / cancelled_by / cancelled_at / cancel_reason | | |

**Posting**:
- collection: Dr treasury cash account / Cr 1103 (party customer).
- advance: Dr treasury cash account / Cr 2104 (party customer).
- other_income: Dr treasury cash account / Cr 4202.

### C. Cash Expense Voucher (جديد: `cash_expenses`)
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| expense_no | VARCHAR(30) UNIQUE | EXP-... |
| expense_date | DATE | |
| treasury_id | FK treasuries | |
| expense_category | VARCHAR(100) | |
| beneficiary | VARCHAR(150) NULL | |
| amount | DECIMAL(18,4) > 0 | |
| vat_rate | DECIMAL(7,4) NULL | اختياري |
| vat_amount | DECIMAL(18,4) NOT NULL DEFAULT 0 | |
| net_amount | DECIMAL(18,4) | |
| notes | VARCHAR(255) | |
| status | ENUM('posted','cancelled') | |
| journal_entry_id | BIGINT NULL | |
| client_uuid | CHAR(36) UNIQUE NULL | |
| created_by / cancelled_* | | |

**Posting**: Dr 5104 (net) [+ Dr 2202 (vat_amount) إن وجد] / Cr treasury cash account (total).

### D. Supplier Payment Request (جديد: `supplier_payment_requests`)
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| request_no | VARCHAR(30) UNIQUE | SPR-... |
| supplier_id | FK suppliers | |
| treasury_id | FK treasuries | خزنة الدفع |
| amount | DECIMAL(18,4) > 0 | |
| request_date | DATE | |
| reason / notes | VARCHAR(255) | |
| status | ENUM('draft','pending_approval','approved','rejected','executed','cancelled') | |
| requested_by | FK users | |
| approved_by / approved_at | NULL | |
| rejected_by / rejected_at / rejection_reason | NULL | |
| executed_by / executed_at | NULL | |
| execution_expense_id / execution_treasury_tx_id | NULL | ربط التنفيذ |
| journal_entry_id | BIGINT NULL | |
| client_uuid | CHAR(36) UNIQUE NULL | |

**Rules**: approve يتحقق `users.supplier_payment_approval_limit >= amount` وlimit ليس NULL/>0. execute فقط من approved؛ ينشئ حركة خزينة + قيد Dr 2101/Cr cash + تحديث supplier balance.

### E. Treasury Transfer (جديد: `treasury_transfers`)
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| transfer_no | VARCHAR(30) UNIQUE | TRT-... |
| from_treasury_id / to_treasury_id | FK treasuries | مختلفان |
| amount | DECIMAL(18,4) > 0 | |
| transfer_date | DATE | |
| status | ENUM('pending','confirmed','rejected','cancelled') | |
| requested_by / confirmed_by / rejected_by | FK users NULL | |
| confirmed_at / rejected_at | NULL | |
| notes / rejection_reason | VARCHAR | |
| treasury_transaction_out_id / treasury_transaction_in_id | BIGINT NULL | |
| journal_entry_id | BIGINT NULL | فقط إذا عبر حسابات GL مختلفة |
| client_uuid | CHAR(36) UNIQUE NULL | |

**State**: pending -> confirmed (يخصم/يضيف رصيد تشغيلي ذريًا) أو rejected. confirmed لا يُعدّل؛ الإلغاء = reversing transfer (سجل جديد) إن لزم.

### F. Treasury Daily Closing Extension (امتداد `treasury_daily_closings`)
إضافة أعمدة (additive):
| Field | Type | Notes |
|---|---|---|
| actual_cash_amount | DECIMAL(18,4) NULL | للخزائن غير المندوب |
| variance_amount | DECIMAL(18,4) NULL | |
| variance_journal_entry_id | BIGINT UNSIGNED NULL | |
| settlement_id | INT UNSIGNED NULL | مرجع تسوية المندوب |
| status | ENUM('closed','approved') DEFAULT 'closed' | |
| approved_by / approved_at | NULL | |
| counting_notes | VARCHAR(255) NULL | |

**Rule**: unique موجود `(treasury_id, closing_date)`. إعادة الإقفال لنفس اليوم: يُرفض إذا موجود (أو يتطلب صلاحية reopen — حسب السياسة؛ الافتراضي رفض مكرر).

### G. Manual Journal (امتداد استخدام `journal_entries` الحالي)
لا جدول جديد إلزامي؛ نستخدم `journal_entries` مع `source_type='manual_journal'` و`source_id` من جدول `manual_journal_docs` خفيف (اختياري) أو نستخدم `journal_entries.id` نفسه. 
**Decision**: إضافة `manual_journal_docs` بسيط للـ idempotency/UI:
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| doc_no | VARCHAR(30) UNIQUE | MJV-... |
| entry_date | DATE | |
| description | VARCHAR(255) | |
| status | ENUM('posted','cancelled') | |
| journal_entry_id | FK journal_entries | |
| created_by | | |
| client_uuid | CHAR(36) UNIQUE NULL | |

### H. Users extension (امتداد `users`)
| Field | Type | Notes |
|---|---|---|
| supplier_payment_approval_limit | DECIMAL(18,4) NULL DEFAULT NULL | NULL/0 = لا يستطيع اعتماد |

### I. Account/Period (موجود)
- `accounts`: إضافة أعمدة فقط إن لزم (`is_system` TINYINT موجود؟ موجود في schema؟ نتحقق عند التنفيذ؛ إن غاب نضيفه). 
- `accounting_periods`: موجود (open/closed). إعادة الفتح تسجل audit_log.

## العلاقات

- `opening_balance_lines.batch_id -> opening_balance_batches.id`
- `cash_receipts.treasury_id -> treasuries.id`, `customer_id -> customers.id`
- `cash_expenses.treasury_id -> treasuries.id`
- `supplier_payment_requests.supplier_id/treasury_id/requested_by`
- `treasury_transfers.from_treasury_id/to_treasury_id`
- `treasury_daily_closings.settlement_id -> settlements.id` (nullable)

## الفهارس المطلوبة

- `cash_receipts(treasury_id, receipt_date)`, `(customer_id, receipt_date)`, UNIQUE(client_uuid)
- `cash_expenses(treasury_id, expense_date)`
- `supplier_payment_requests(status, request_date)`, `(supplier_id)`
- `treasury_transfers(status, transfer_date)`
- `opening_balance_batches(status)` unique posted guard منطقي
- الاستفادة من فهارس `journal_lines(account_id,party_type,party_id)` و`journal_entries(status,entry_date,source_type,source_id)` القائمة.

## Validation Rules (model-level)

- مبلغ > 0 لكل سند/تحويل/سداد.
- `from_treasury_id != to_treasury_id`.
- party مطلوب عندما الحساب ضمن PARTY_RULES.
- الحساب leaf وpostable=1 وغير محظور (للقيد اليدوي).
- period مفتوح.
- التوازن debit=credit.
