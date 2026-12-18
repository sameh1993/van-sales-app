# Contracts: Routes & UI (Back-office EJS)

كل المسارات back-office EJS (لا Vue). كل مسار state-changing يمر عبر `requireLogin` + `can(<permission>)` + validator + controller. الاستجابات HTML redirect/render مع flash messages عربية؛ لا JSON إلا إن وُجد endpoint داخلي صغير (غير مطلوب).

## 1) الأرصدة الافتتاحية
| Method | Path | Permission | Body/Query | Behavior |
|---|---|---|---|---|
| GET | `/opening-balances` | `opening_balance.manage` | — | عرض حالة الافتتاحية (غير مُرحّل/مُرحّل) والرصيد التجريبي |
| GET | `/opening-balances/new` | `opening_balance.manage` | — | نموذج إدخال سطور (حساب، طرف اختياري، مدين، دائن) |
| POST | `/opening-balances` | `opening_balance.manage` | lines[], opening_date, notes | يتحقق عدم وجود journal posted؛ توازن؛ ينشئ batch draft |
| POST | `/opening-balances/:id/post` | `opening_balance.manage` | — | اعتماد + ترحيل قيد افتتاحي ذري + idempotency |
| GET | `/opening-balances/:id` | `opening_balance.manage` | — | عرض التفاصيل |

## 2) سندات القبض/المصروفات/إيرادات أخرى
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/cash-receipts` | `cash_receipt.view/create` | kind=customer_collection|customer_advance|other_income |
| GET | `/cash-receipts/new?kind=...` | `cash_receipt.create` | |
| GET | `/cash-receipts/:id` | `cash_receipt.view` | |
| POST | `/cash-receipts/:id/cancel` | `cash_receipt.create` | ينشئ reversal |

| GET/POST | `/expenses` | `cash_expense.view/create` | مصروف عام |
| GET | `/expenses/new` | `cash_expense.create` | |
| GET | `/expenses/:id` | `cash_expense.view` | |
| POST | `/expenses/:id/cancel` | `cash_expense.create` | reversal |

Validation: مبلغ > 0، خزنة موجودة، عميل مطلوب للقبض/السلفة، حساب/طرف صحيح، period مفتوح.

## 3) سداد الموردين
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/supplier-payments` | `supplier_payment.view/request` | إنشاء طلب (draft/pending) |
| GET | `/supplier-payments/new` | `supplier_payment.request` | |
| GET | `/supplier-payments/:id` | `supplier_payment.view` | |
| POST | `/supplier-payments/:id/submit` | `supplier_payment.request` | draft->pending |
| POST | `/supplier-payments/:id/approve` | `supplier_payment.approve` | يتحقق حد الاعتماد |
| POST | `/supplier-payments/:id/reject` | `supplier_payment.approve` | سبب مطلوب |
| POST | `/supplier-payments/:id/execute` | `supplier_payment.execute` | ينشئ سند صرف/قيد/تحديث رصيد مورد |

## 4) التحويل بين الخزائن
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/treasury-transfers` | `treasury_transfer.view/request` | طلب تحويل pending |
| GET | `/treasury-transfers/new` | `treasury_transfer.request` | |
| POST | `/treasury-transfers/:id/confirm` | `treasury_transfer.confirm` | يطبق الحركة ذريًا |
| POST | `/treasury-transfers/:id/reject` | `treasury_transfer.confirm` | |

## 5) الإقفال اليومي الشامل
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/treasury-closings` | `treasury.close` | لوحة شمولية: كل خزنة + رصيد دفتر/حركات/متوقع/حالة/تسوية مندوب |
| GET | `/treasuries/:id` | `treasury.view` | موجود؛ يُوسع بعرض actual/variance/settlement ref |
| POST | `/treasuries/:id/close` | `treasury.close` | موجود؛ يُوسع: مندوب=يتطلب settlement approved؛ رئيسية=actual_cash مطلوب |

## 6) القيود اليدوية / دليل الحسابات / الفترات
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/manual-journals` | `manual_journal.view/create` | |
| GET | `/manual-journals/new` | `manual_journal.create` | |
| GET | `/manual-journals/:id` | `manual_journal.view` | |
| POST | `/manual-journals/:id/reverse` | `manual_journal.create` (أو صلاحية أعلى) | reversal |

| GET/POST | `/accounts` | `accounts.manage/view` | CRUD مقيد |
| GET | `/accounts/new` | `accounts.manage` | |
| POST | `/accounts/:id` | `accounts.manage` | تعديل الاسم/تفعيل فقط |

| GET | `/periods` | `period.close` (view) | |
| POST | `/periods/:id/close` | `period.close` | |
| POST | `/periods/:id/reopen` | `period.reopen` | سبب + audit |

## 7) التقارير
تمديد `GET /reports?type=...` بأنواع جديدة:
- `customer_statement` (customer_id, from,to)
- `supplier_statement` (supplier_id, from,to)
- `rep_statement` (rep_id, from,to)
- `ar_aging` (as_of)
- `cogs_gross_margin` (from,to)
- `income_statement_detailed` (from,to)

كلها تقرأ من `journal_lines` المرحّلة (والـ aging من invoices remaining + تحقق GL).

## استجابات الأخطاء
- فشل تحقق: إعادة render بنفس الصفحة، status 422، `errors` per-field، `old` بدون أسرار.
- تعارض/تكرار: 409 أو redirect+flash عربي واضح.
- غير مصرح: 403 (HTML redirect+flash أو JSON حسب السياق الحالي).
