# Data Model: المرتجع متعدد الأصناف وخصم المرتجع من مستحق الفاتورة

**Feature**: `013-multi-item-return-collection` | **Date**: 2026-12-23

> لا تغييرات على schema قاعدة البيانات. جميع الجداول والأعمدة المذكورة أدناه موجودة بالفعل في `database/schema.sql`.

## 1. الكيانات القائمة المستخدمة

### `invoices` — الفاتورة الأصلية / مستحق الفاتورة

| العمود | النوع | الاستخدام في الميزة |
|---|---|---|
| `id` | INT UNSIGNED PK | مرجع الفاتورة |
| `invoice_no` | VARCHAR(30) | يظهر بجانب التاريخ |
| `invoice_date` | DATE | تاريخ الفاتورة (تنسيق موحد dd/mm/yyyy) |
| `rep_id`, `customer_id`, `visit_id` | INT UNSIGNED | النطاق والربط بالزيارة |
| `payment_type` | ENUM('cash','credit') | الآجل فقط يدخل في التحصيل؛ الكاش يُرد نقدًا |
| `grand_total` | DECIMAL(18,4) | إجمالي الفاتورة |
| `paid_amount` | DECIMAL(18,4) | المدفوع/المحصّل |
| `returned_amount` | DECIMAL(18,4) | مجموع قيمة المرتجعات المحسوبة (يُحدَّث مركزيًا) |
| `remaining_amount` | DECIMAL(18,4) | المتبقي = max(0, grand_total − returned_amount − paid_amount) |
| `payment_status` | ENUM('unpaid','partial','paid') | حالة السداد، تُحدَّث مع كل تغيير |
| `status` | ENUM('draft','active','cancelled') | الفاتورة النشطة/المسودة المرتبطة بزيارة مفتوحة |

**قواعد الحساب (مصدر الحقيقة الوحيد)**:
```text
returned_amount  = SUM(grand_total) من invoice_returns حيث invoice_id = inv.id
                   و status IN ('draft','active')   -- غير الملغاة
remaining_amount = max(0, grand_total − returned_amount − paid_amount)
payment_status   = remaining_amount == 0 ? 'paid'
                 : (paid_amount > 0 OR returned_amount > 0 ? 'partial' : 'unpaid')
```
> تُنفَّذ كل العمليات الحسابية عبر `lib/money.js` (قيم DECIMAL(18,4))، وتُستدعى دالة إعادة الحساب داخل نفس transaction التي تغيّر المرتجع أو التحصيل أو بنود الفاتورة.

### `invoice_items` — سطور الفاتورة الأصلية

| العمود | النوع | الاستخدام |
|---|---|---|
| `id` | INT UNSIGNED PK | `invoice_return_items.invoice_item_id` |
| `invoice_id` | INT UNSIGNED FK | الفاتورة |
| `item_id` | INT UNSIGNED FK | الصنف |
| `qty` | DECIMAL(12,2) | الكمية المباعة |
| `line_total` | DECIMAL(18,4) | أساس سعر الوحدة للمرتجع (`line_total / qty`) |
| `tax_total` | DECIMAL(18,4) | أساس ضريبة السطر (`tax_total / qty`) |
| `sale_unit` | VARCHAR(30) | وحدة البيع للعرض |
| `units_per_sale` | DECIMAL(18,4) | معامل تحويل الكمية إلى `stock_qty` |
| `is_bonus` | TINYINT(1) | البونص (سعر صفر) |

**المتاح للإرجاع لكل سطر**:
```text
returned_qty = SUM(iri.qty) للمرتجعات status IN ('draft','active') و iri.invoice_item_id = ii.id
               (مع استثناء المرتجع الجاري عند التعديل)
available    = max(0, ii.qty − returned_qty)
```

### `invoice_returns` — إشعار المرتجع (رأس واحد لعدة أصناف)

| العمود | النوع | ملاحظات |
|---|---|---|
| `id` | INT UNSIGNED PK | |
| `return_no` | VARCHAR(30) UNIQUE | رقم إشعار المرتجع |
| `invoice_id` | INT UNSIGNED FK | الفاتورة الأصلية |
| `visit_id` | INT UNSIGNED FK NULL | الزيارة (وحدة الترحيل) |
| `rep_id`, `customer_id` | INT UNSIGNED FK | النطاق |
| `return_date` | DATE | تاريخ المرتجع |
| `refund_type` | ENUM('cash','credit') | مشتق من `invoices.payment_type` |
| `treasury_id` | INT UNSIGNED NULL | خزنة المندوب لفواتير الكاش |
| `grand_total` | DECIMAL(18,4) | مجموع `line_total + tax_total` لكل السطور |
| `tax_total` | DECIMAL(18,4) | مجموع الضرائب |
| `status` | ENUM('draft','active','cancelled') | دورة الحياة أدناه |
| `client_uuid` | CHAR(36) UNIQUE NULL | منع التكرار (idempotency) |
| `notes`, `created_by`, `created_at` | | |

**دورة الحياة**:
```text
[إنشاء داخل زيارة مفتوحة] --> draft
draft --(إقفال الزيارة / postDraftsForVisit)--> active
draft/active --(إلغاء مع سبب)--> cancelled
active --(تعديل: عكس القديم ثم إعادة التسجيل)--> draft ثم active عند الترحيل
cancelled --> (نهائي، لا تعديل)
```

### `invoice_return_items` — سطور المرتجع (متعددة لنفس الإشعار)

| العمود | النوع | ملاحظات |
|---|---|---|
| `id` | INT UNSIGNED PK | |
| `invoice_return_id` | INT UNSIGNED FK | رأس الإشعار |
| `invoice_item_id` | INT UNSIGNED FK | سطر الفاتورة الأصلية |
| `item_id` | INT UNSIGNED FK | الصنف |
| `qty` | DECIMAL(12,2) | الكمية المرتجعة (> 0) |
| `unit_price` | DECIMAL(18,4) | Snapshot من الفاتورة (لا من الطلب) |
| `stock_qty` | DECIMAL(18,4) | `qty × units_per_sale` |
| `line_total` | DECIMAL(18,4) | `unit_price × qty` (قبل الضريبة) |
| `tax_rate`, `tax_total` | DECIMAL | Snapshot/نسبة من الفاتورة |

**قيد فريد**: `UNIQUE(invoice_return_id, invoice_item_id)` يمنع تكرار نفس سطر الفاتورة داخل الإشعار.

### `customer_receipts` و`receipt_allocations` — التحصيل

- `customer_receipts`: رأس سند القبض (`receipt_no`, `visit_id`, `rep_id`, `customer_id`, `amount`, `status ENUM('draft','posted','cancelled')`, `client_uuid`).
- `receipt_allocations`: تخصيص (`receipt_id`, `invoice_id`, `amount`, `UNIQUE(receipt_id, invoice_id)`).

**قاعدة التحصيل**:
```text
available_for_invoice = remaining_amount (بعد خصم كل المرتجعات)
                        − مجموع التحصيلات المسودة الأخرى لنفس الفاتورة
```
(`create`/`updateInVisit` يفحصان داخل transaction مع `SELECT ... FOR UPDATE`.)

### `customers.balance`

- الجانب الآجل: يُخصم من رصيد العميل مجموع المرتجع عند الترحيل؛ والجزء الزائد عن متبقي الفاتورة يُسجَّل رصيدًا دائنًا (القيد المحاسبي 2104) ويظل صافي مركز العميل = المتبقي بعد المرتجع.
- لا تتغير طريقة رد الكاش لفواتير الكاش (`sale_return_cash` من خزنة المندوب).

## 2. الحقول المشتقة المطلوبة للعرض (وليست أعمدة جديدة)

| الحقل | المصدر | مكان العرض |
|---|---|---|
| `invoice_date` | `invoices.invoice_date` | قائمة اختيار الفاتورة، عنوان النموذج، تفاصيل/قائمة/طباعة المرتجع، التحصيل |
| `invoice_grand_total` | `invoices.grand_total` | اختيار الفاتورة، تفاصيل المرتجع، التحصيل |
| `invoice_returned_amount` | `invoices.returned_amount` | التحصيل |
| `invoice_paid_amount` | `invoices.paid_amount` | التحصيل |
| `invoice_remaining_amount` | `invoices.remaining_amount` بعد المرتجع | اختيار الفاتورة، المرتجع، التحصيل، معاينة المديونية |
| `invoice_payment_status` | `invoices.payment_status` | التحصيل |
| `returned_qty` (لكل سطر) | مجموع `invoice_return_items.qty` للمرتجعات غير الملغاة | جدول المرتجع |
| `available_qty` (لكل سطر) | `qty − returned_qty` | جدول المرتجع |

## 3. Validation Rules (ملخصة)

1. يجب وجود سطر واحد على الأقل بكمية > 0 بعد تجاهل الأسطر الصفرية/الفارغة.
2. لكل سطر: `0 < qty ≤ invoice_item.qty − already_returned_qty`.
3. لا تكرار لنفس `invoice_item_id` داخل نفس الإشعار.
4. السعر والضريبة من `invoice_items` فقط؛ أي `unit_price`/`line_total` في الطلب يُتجاهل.
5. `refund_type` = `invoices.payment_type`؛ لا يُقبل من الطلب.
6. النطاق: `rep_id` للفاتورة/الزيارة يجب أن يطابق المندوب الحالي (أو نطاق الصلاحية للمشرف/الأدمن عند العرض فقط).
7. التحصيل: `payment_type = 'credit'`، و`amount ≤ remaining_amount` بعد المرتجع، والتخصيص يساوي مبلغ السند.
8. لا تعديل/إلغاء بعد إقفال الزيارة أو إقفال اليوم (نفس قواعد `dayCloseModel.assertDayOpen` القائمة).
