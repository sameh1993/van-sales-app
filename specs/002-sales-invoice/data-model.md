# Data Model: فاتورة البيع + المحاسبة ذات القيد المزدوج

**Feature**: 002-sales-invoice | **Date**: 2026-12-08 | **Plan**: [plan.md](./plan.md) | **Research**: [research.md](./research.md)

كل المبالغ `DECIMAL(18,4)`، والكميات `DECIMAL(12,2)`. كل الجداول `ENGINE=InnoDB`، والتواريخ `DATE`/`DATETIME` كما في `database/schema.sql`.

---

## 1. الجداول الجديدة

### 1.1 `accounts` — دليل الحسابات

| العمود | النوع | القيود |
|---|---|---|
| `id` | INT UNSIGNED AUTO_INCREMENT | PK |
| `code` | VARCHAR(10) | NOT NULL, UNIQUE |
| `name` | VARCHAR(150) | NOT NULL (عربي) |
| `name_en` | VARCHAR(150) | NULL |
| `parent_id` | INT UNSIGNED | NULL, FK → `accounts(id)` |
| `account_type` | ENUM('asset','liability','equity','revenue','expense') | NOT NULL |
| `normal_balance` | ENUM('debit','credit') | NOT NULL |
| `is_postable` | TINYINT(1) | NOT NULL DEFAULT 0 |
| `is_active` | TINYINT(1) | NOT NULL DEFAULT 1 |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

**قواعد**:
- الترحيل على `is_postable = 1` فقط (FR-018).
- لا حذف ولا إعادة تسمية لكود بعد ترحيل قيود عليه؛ الإيقاف بـ `is_active = 0`.
- `code` هرمي: `1` أصول، `2` التزامات، `3` حقوق ملكية، `4` إيرادات، `5` مصروفات، والأبناء 4 أرقام.

**البيانات المزروعة (Leaf postable)**: `1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109, 1201, 1202, 1203, 1204, 2101, 2102, 2103, 2104, 2105, 2106, 2201, 3101, 3102, 3103, 3104, 4101, 4102, 4104, 4110, 5101…5114`. الآباء (`1, 11, 12, 2, 21, 22, 3, 4, 5`) غير قابلة للترحيل.

### 1.2 `fiscal_years` — السنوات المالية

| العمود | النوع | القيود |
|---|---|---|
| `id` | INT UNSIGNED AUTO_INCREMENT | PK |
| `name` | VARCHAR(50) | NOT NULL, UNIQUE |
| `start_date` | DATE | NOT NULL |
| `end_date` | DATE | NOT NULL |
| `status` | ENUM('open','closed') | NOT NULL DEFAULT 'open' |
| `closed_at` | DATETIME | NULL |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

**قاعدة**: `start_date < end_date`، ولا تتقاطع سنوات مالية (فحص في سكربت الترحيل).

### 1.3 `accounting_periods` — الفترات المحاسبية

| العمود | النوع | القيود |
|---|---|---|
| `id` | INT UNSIGNED AUTO_INCREMENT | PK |
| `fiscal_year_id` | INT UNSIGNED | NOT NULL, FK → `fiscal_years(id)` |
| `name` | VARCHAR(50) | NOT NULL |
| `start_date` | DATE | NOT NULL |
| `end_date` | DATE | NOT NULL |
| `status` | ENUM('open','closed') | NOT NULL DEFAULT 'open' |
| `closed_at` | DATETIME | NULL |
| UNIQUE | (`fiscal_year_id`, `start_date`) | |

**الانتقالات**: `open → closed` فقط (لا إعادة فتح إلا بقرار إداري موثق خارج النطاق). فترات شهرية للسنة الحالية تُنشأ تلقائيًا.

### 1.4 `journal_entries` — رأس القيد

| العمود | النوع | القيود |
|---|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | PK |
| `entry_no` | VARCHAR(30) | NOT NULL, UNIQUE (`JE-YYYY-NNNNNN`) |
| `entry_date` | DATE | NOT NULL |
| `fiscal_year_id` | INT UNSIGNED | NOT NULL, FK |
| `period_id` | INT UNSIGNED | NOT NULL, FK → `accounting_periods(id)` |
| `description` | VARCHAR(255) | NOT NULL |
| `source_type` | VARCHAR(50) | NOT NULL (`invoice`, `opening`, لاحقًا: `receipt`, `return`, …) |
| `source_id` | BIGINT UNSIGNED | NOT NULL |
| `event_type` | VARCHAR(30) | NOT NULL DEFAULT 'sale' |
| `status` | ENUM('posted','reversed') | NOT NULL DEFAULT 'posted' |
| `reversed_entry_id` | BIGINT UNSIGNED | NULL, FK → `journal_entries(id)` |
| `created_by` | INT UNSIGNED | NULL, FK → `users(id)` |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

**الفهارس**: `UNIQUE (source_type, source_id, event_type)` (منع الترحيل المزدوج)، `INDEX (entry_date)`, `INDEX (period_id)`.

**قواعد**:
- القيد المرحّل غير قابل للتعديل أو الحذف (تُمنع على مستوى الكود؛ لا `UPDATE`/`DELETE`).
- التصحيح بقيد عكسي `status='reversed'` + `reversed_entry_id` (التنفيذ خارج النطاق).
- `entry_date` يجب أن يقع في فترة `open` وسنة `open`.

### 1.5 `journal_lines` — سطور القيد

| العمود | النوع | القيود |
|---|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | PK |
| `journal_entry_id` | BIGINT UNSIGNED | NOT NULL, FK → `journal_entries(id)` ON DELETE RESTRICT |
| `line_no` | SMALLINT UNSIGNED | NOT NULL |
| `account_id` | INT UNSIGNED | NOT NULL, FK → `accounts(id)` |
| `debit` | DECIMAL(18,4) | NOT NULL DEFAULT 0 |
| `credit` | DECIMAL(18,4) | NOT NULL DEFAULT 0 |
| `party_type` | ENUM('customer','rep_treasury') | NULL |
| `party_id` | INT UNSIGNED | NULL |
| `description` | VARCHAR(255) | NULL |
| UNIQUE | (`journal_entry_id`, `line_no`) | |

**قيود التحقق** (كود + فحص قبل الإدراج):
- `debit = 0 XOR credit = 0`، و`debit + credit > 0`.
- `SUM(debit) = SUM(credit)` على مستوى القيد، بمقياس 4 وبـ BigInt.
- `party_id` مطلوب عند `party_type != NULL`، ويُمنع عند حسابات لا تقبل أطرافًا.
- `party_type='customer'` يُستخدم مع `1103` فقط، و`rep_treasury` مع `1109` فقط (فحص في `postEntry`).

**المعنى**: `party_type/party_id` هو دفتر الأستاذ الفرعي؛ حساب المراقبة = `SUM` السطور على الحساب.

### 1.6 `settings` — الإعدادات بتاريخ سريان

| العمود | النوع | القيود |
|---|---|---|
| `id` | INT UNSIGNED AUTO_INCREMENT | PK |
| `setting_key` | VARCHAR(64) | NOT NULL |
| `setting_value` | VARCHAR(255) | NOT NULL |
| `effective_from` | DATE | NOT NULL |
| `updated_by` | INT UNSIGNED | NULL, FK → `users(id)` |
| `updated_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP |
| UNIQUE | (`setting_key`, `effective_from`) | |

**القيمة الافتراضية**: `inventory_cost_method = moving_average` بتاريخ بداية السنة المالية. القراءة = أحدث صف `effective_from <= date`. القيم المسموحة: `moving_average`, `purchase_price`؛ غير ذلك → خطأ عربي.

---

## 2. تعديلات على جداول قائمة

| الجدول | العمود | الغرض |
|---|---|---|
| `items` | `avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0` | المتوسط المتحرك على مستوى الشركة (FR-026) |
| `invoice_items` | `unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0` | Snapshot تكلفة الوحدة وقت البيع (يدعم `COGS` والعكس لاحقًا) |

لا حذف ولا إعادة تسمية لأي عمود قائم. السكربت Idempotent ويضيف العمود فقط إن لم يوجد.

---

## 3. الكيانات القائمة المستخدمة (بلا تغيير هيكلي)

| الكيان | الاستخدام في الشريحة |
|---|---|
| `invoices` | `payment_type`, `subtotal`, `discount_total`, `tax_total`, `grand_total`, `promotion_id`, `visit_id`, `warehouse_id`, `treasury_id`, `invoice_date`, `status` |
| `invoice_items` | `qty`, `unit_price` (Snapshot), `discount`, `line_total`, `is_bonus`, `promotion_id`, + `unit_cost` |
| `customers` | `price_list_id`, `balance`, `credit_limit`, `is_active` |
| `items` / `price_lists` / `item_prices` | حل السعر من شريحة العميل |
| `promotions` | أفضل عرض واحد (نسبة/كمية) |
| `warehouse_current_stock` / `warehouse_transactions` | رصيد وحركة مخزن المندوب |
| `treasuries` / `treasury_transactions` | خزنة المندوب وحركتها (`sale_cash`) |
| `visits` | زيارة مختارة أو تلقائية (`open`) |
| `document_sequences` | توليد `INV-` و`JE-` |
| `receipt_vouchers` / `receipt_voucher_items` | مصدر تكلفة الاستلام لتحديث `avg_cost` والافتتاحي |

---

## 4. العلاقات

```text
fiscal_years 1 ── * accounting_periods 1 ── * journal_entries
journal_entries 1 ── * journal_lines * ── 1 accounts (parent_id self-reference)
journal_entries.source_type/source_id  →  invoices.id | fiscal_years.id (opening)
journal_lines.party_type='customer'    →  customers.id      (حساب 1103)
journal_lines.party_type='rep_treasury'→  treasuries.id     (حساب 1109)
settings (inventory_cost_method)       →  items.avg_cost عند حساب COGS
invoices 1 ── * invoice_items ── 1 items (avg_cost snapshot في unit_cost)
```

---

## 5. قواعد التحقق الإجمالية

| القاعدة | الموضع |
|---|---|
| `SUM(debit) = SUM(credit)` لكل قيد | `accountingModel.postEntry` قبل `INSERT` |
| منع الترحيل المزدوج | فهرس فريد + فحص `FOR UPDATE` |
| الترحيل على حساب leaf فقط | استعلام `accounts` يتحقق من `is_postable` |
| الفترة مفتوحة | `accountingModel.getOpenPeriod` |
| `grand_total = subtotal − discount_total` | `invoiceModel.create` |
| `Σ discount` على السطور = `discount_total` | `pricingModel.allocateDiscount` |
| كمية البيع (مدفوعة + بونص) ≤ رصيد مخزن المندوب | `stockModel.applyMove` داخل الـ transaction |
| حد الائتمان على `grand_total` | `invoiceModel.create` |
| `COGS = Σ (qty + bonus) × unit_cost` | `invoiceModel.create` + `items.avg_cost`/`purchase_price` |
| `unit_price` من السيرفر فقط | `pricingModel.resolvePrices` |
| تكلفة الافتتاحي = `qty × COALESCE(NULLIF(avg_cost,0), purchase_price)` | `post-opening-balances.js` |

---

## 6. حالات المستند

```text
invoices.status: active → cancelled (خارج النطاق؛ لا حذف)
journal_entries.status: posted → reversed (خارج النطاق؛ قيد عكسي فقط)
accounting_periods.status: open → closed (لا إعادة فتح في الشريحة)
```

---

## 7. المطابقات المطلوبة بعد كل سيناريو

1. `SUM(journal_lines.debit) = SUM(journal_lines.credit)`.
2. `1103` = `SUM(customers.balance)`.
3. `1109` = `SUM(treasuries.balance WHERE type='rep')`؛ خزائن الإدارة (`type='main'`) لا تدخل رصيد حساب المناديب.
4. `1104 + 1105` = تقييم المخزون (`Σ qty × avg_cost`)، في سيناريو الافتتاح + البيع.
5. `4101` = `SUM(invoices.subtotal)` للفواتير المرحّلة، و`4110` = `SUM(invoices.discount_total)`.
6. `5101` = `SUM(invoice_items.(qty+bonus) × unit_cost)`.
