# Data Model: خطوط السير وخطوط التوزيع الأسبوعية وربط المديونية بالمندوب البائع

**Feature**: `006-routes-distribution` | **Date**: 2026-12-16

## 1. قواعد البيانات المشتركة

- جميع المبالغ والكميات المالية `DECIMAL(18,4)`، وتُتعامل في JavaScript كنصوص عشرية عبر `lib/money.js` دون `parseFloat` أو `FLOAT/DOUBLE`.
- كل عملية متعددة الجداول (إنشاء/تعديل خط، تغيير مندوب وتبديل أصول، حفظ خط توزيع، تحصيل مكتبي) تُنفَّذ داخل `pool.getConnection()` مع `beginTransaction` / `commit` / `rollback` و`finally conn.release()`.
- كل الاستعلامات معاملات (`?`) ومكانها الوحيد `models/`، ولا تُحذف مستندات مالية أو سطور قيود محاسبية حذفًا فعليًا؛ التصحيح يكون بالعكس أو بالإلغاء وفق القواعد المعتمدة.
- الكيانات المالية القائمة (`invoices`, `invoice_returns`, `customer_receipts`, `journal_entries`, `journal_lines`) لا تتغير بنيتها في هذه المرحلة، ويُحافظ على لقطة `rep_id` التاريخية فيها.

## 2. الجداول الجديدة

### 2.1 `routes` — خطوط السير

| العمود | النوع | القيود | ملاحظات |
|---|---|---|---|
| `id` | `INT UNSIGNED` | `AUTO_INCREMENT PRIMARY KEY` | المعرّف |
| `code` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | كود المنطقة الموحد؛ يُطبَّع بحروف كبيرة وحد أقصى فعلي 20 حرفًا ليطابق `warehouses.code` و`treasuries.code` |
| `name` | `VARCHAR(150)` | `NOT NULL` | اسم خط السير/المنطقة |
| `rep_id` | `INT UNSIGNED` | `NULL, UNIQUE`, FK → `reps(id)` | مندوب واحد فقط لكل خط، وخط واحد فقط لكل مندوب (1:1) |
| `is_active` | `TINYINT(1)` | `NOT NULL DEFAULT 1` | حالة النشاط |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | تاريخ الإنشاء |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | آخر تعديل |

**قواعد العمل:**
- `code` فريد على مستوى النظام عبر `routes` و`warehouses` و`treasuries` معًا (فحص داخل المعاملة + قيود `UNIQUE` في الجداول).
- عند ترك `code` فارغًا يُولَّد تلقائيًا بصيغة `R000001` (مع تخطي الأكواد المستخدمة).
- كود خط السير = كود مخزن مندوبه = كود خزنته؛ يُحدَّث الثلاثة معًا قبل أول حركة فقط.
- بعد وجود أي حركة في `warehouse_transactions` للمخزن أو `treasury_transactions` للخزنة يُرفض تعديل الكود.
- `rep_id = NULL` مسموح مؤقتًا (خط بلا مندوب)، ويمكن أن يوجد مندوب بلا خط أو عميل بلا خط مؤقتًا.

### 2.2 `route_assignments` — تاريخ تعيين المناديب على الخط

| العمود | النوع | القيود | ملاحظات |
|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `AUTO_INCREMENT PRIMARY KEY` | المعرّف |
| `route_id` | `INT UNSIGNED` | `NOT NULL`, FK → `routes(id)` | الخط |
| `rep_id` | `INT UNSIGNED` | `NOT NULL`, FK → `reps(id)` | المندوب |
| `from_date` | `DATE` | `NOT NULL` | تاريخ بداية التعيين |
| `to_date` | `DATE` | `NULL` | `NULL` = التعيين الحالي المفتوح |
| `created_by` | `INT UNSIGNED` | `NULL`, FK → `users(id)` | منشئ التعيين (إن وجد) |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | وقت التسجيل |

**الفهارس:** `idx_route_assignments_route (route_id, from_date)` و`idx_route_assignments_rep (rep_id, from_date)`.

**قواعد العمل:**
- يُسجَّل تعيين مفتوح واحد عند إنشاء الخط لمندوب أو عند إسناد مندوب.
- عند تغيير المندوب أو إلغاء إسناده يُغلق التعيين الحالي بجعل `to_date = CURDATE()` ثم يُضاف تعيين جديد مفتوح للمندوب الجديد.
- عند نقل مندوب كان مرتبطًا بخط آخر يُغلق تعيينه على الخط القديم أيضًا للحفاظ على علاقة 1:1.
- السجل تاريخي لا يتغير بأثر رجعي ولا يغيّر نسبة أي مستند مالي قديم.

### 2.3 `distribution_routes` — خطوط التوزيع الأسبوعية

| العمود | النوع | القيود | ملاحظات |
|---|---|---|---|
| `id` | `INT UNSIGNED` | `AUTO_INCREMENT PRIMARY KEY` | المعرّف |
| `route_id` | `INT UNSIGNED` | `NOT NULL`, FK → `routes(id)` | خط السير التابع له |
| `code` | `VARCHAR(30)` | `NOT NULL` | كود خط التوزيع (مطلوب) |
| `name` | `VARCHAR(150)` | `NOT NULL` | الاسم |
| `weekday` | `TINYINT UNSIGNED` | `NOT NULL` | 0 = الأحد … 6 = السبت |
| `is_active` | `TINYINT(1)` | `NOT NULL DEFAULT 1` | حالة النشاط |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | تاريخ الإنشاء |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | آخر تعديل |

**القيود والفهارس:**
- `UNIQUE KEY uq_distribution_route_code (route_id, code)` — الكود فريد داخل نفس خط السير فقط.
- `INDEX idx_distribution_route_day (route_id, weekday, is_active)` لدعم استعلام جدول اليوم.

**قواعد العمل:**
- `weekday` يجب أن يكون عددًا صحيحًا بين 0 و6، وإلا يُرفض الطلب برسالة عربية.
- لا يُسمح بحذف خط سير له خطوط توزيع؛ التعديل/التعطيل متاح، ويُمنع تكرار الكود داخل نفس الخط.
- الحفظ يستبدل قائمة عملاء خط التوزيع داخل معاملة واحدة.

### 2.4 `distribution_route_customers` — عملاء خطوط التوزيع

| العمود | النوع | القيود | ملاحظات |
|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `AUTO_INCREMENT PRIMARY KEY` | المعرّف |
| `distribution_route_id` | `INT UNSIGNED` | `NOT NULL`, FK → `distribution_routes(id) ON DELETE CASCADE` | خط التوزيع |
| `customer_id` | `INT UNSIGNED` | `NOT NULL`, FK → `customers(id)` | العميل |
| `sort_order` | `INT` | `NOT NULL DEFAULT 0` | ترتيب العميل داخل خط التوزيع |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | وقت الإضافة |

**القيود والفهارس:**
- `UNIQUE KEY uq_distribution_route_customer (distribution_route_id, customer_id)` — منع تكرار العميل داخل نفس خط التوزيع.
- `INDEX idx_distribution_route_customer (customer_id)`.

**قواعد العمل:**
- العميل يجب أن يكون نشطًا وتابعًا لنفس خط السير (`customers.route_id = route_id`) أو غير مرتبط بعد (`route_id IS NULL`) فيُربط بالخط عند الحفظ.
- يمكن للعميل الانتماء إلى أكثر من خط توزيع (أيام مختلفة أو أكثر خلال الأسبوع).
- `ON DELETE CASCADE` يخص جدول الربط فقط عند حذف خط توزيع، وليس حذف العميل أو أي مستند مالي.

## 3. التعديل على الجداول القائمة

### 3.1 `customers`

| العمود | النوع | القيود | ملاحظات |
|---|---|---|---|
| `route_id` | `INT UNSIGNED` | `NULL`, FK → `routes(id)`, `INDEX idx_customers_route (route_id)` | المرجع الأساسي لخط سير العميل (1.12.9) |

- `default_rep_id` يبقى كما هو ويُزامن مؤقتًا مع `routes.rep_id` للتوافق مع الاستعلامات القائمة.
- العميل ينتمي لخط سير واحد كحد أقصى (`route_id` مفرد)، ولا يتغير `route_id` تلقائيًا عند تغيير مندوب الخط (الخط نفسه يبقى للعميل).
- عند إلغاء إسناد مندوب الخط تُفرَّغ `default_rep_id` للعملاء المرتبطين بذلك الخط ما لم يُسند مندوب جديد.

### 3.2 الجداول المرجعية القائمة

- **`reps`**: `warehouse_id` (FK → `warehouses.id`) يحدد مخزن المندوب، و`treasuries.rep_id` (`UNIQUE`, FK → `reps.id`) يحدد خزنته؛ كل مندوب له مخزن وخزنة واحدان.
- **`warehouses`**: `code VARCHAR(20) UNIQUE`، ويُطابق كود خط السير؛ حركاته في `warehouse_transactions` هي مصدر قرار قفل الكود.
- **`treasuries`**: `code VARCHAR(20) UNIQUE`، ويُطابق كود خط السير؛ حركاته في `treasury_transactions` (`from_treasury_id` / `to_treasury_id`) هي مصدر قرار قفل الكود.
- **`invoices`**: `rep_id NOT NULL` (FK → `reps.id`) لقطة دائمة للمندوب البائع وقت البيع؛ `payment_type ENUM('cash','credit')`، `status ENUM('draft','active','cancelled')`، `paid_amount`, `remaining_amount`, `payment_status ENUM('unpaid','partial','paid')`. لا تُعدَّل `rep_id` عند تغيير مندوب الخط.
- **`invoice_returns`**: `rep_id NOT NULL` لقطة المندوب البائع/المنشئ للمرتجع.
- **`customer_receipts`**: `rep_id NOT NULL` لقطة المندوب المنسوب له السند، `treasury_id NOT NULL`، `status ENUM('draft','posted','cancelled')`، `client_uuid CHAR(36) NULL UNIQUE` للحماية من التكرار.
- **`receipt_allocations`**: `UNIQUE(receipt_id, invoice_id)` يربط سند القبض بالفواتير المخصصة.
- **`journal_entries` / `journal_lines`**: القيد المكتبي يُسجَّل بمصدر `source_type = 'customer_receipt'` و`source_id = receipt.id` و`event_type = 'collection'`، مع قيد فريد `uq_journal_source (source_type, source_id, event_type)` يمنع الترحيل المزدوج، وسطور مدين 1101 / دائن 1103 (طرف `customer`).

## 4. انتقالات الحالة

### 4.1 حالة كود خط السير

```text
كود قابل للتعديل (لا حركات على المخزن/الخزنة)
        │
        ├─ تعديل ناجح (فريد + تحديث routes/warehouses/treasuries معًا)
        │
        └─ أول حركة مخزنية أو نقدية ──▶ كود مقفول نهائيًا (يرفض أي تعديل)
```

### 4.2 تعيين المندوب على الخط

```text
خط بلا مندوب ──(إسناد)──▶ تعيين مفتوح (rep A, to_date = NULL)
                              │
                              ├─(تغيير إلى rep B)──▶ إغلاق تعيين A + تعيين مفتوح B
                              │                       (مع نقل أصول الخط وتبديل أصول B النظيفة)
                              │
                              └─(إلغاء الإسناد)──▶ إغلاق تعيين A + rep_id = NULL
```

### 4.3 التحصيل المكتبي لمديونية مندوب سابق

```text
فاتورة آجلة نشطة عليها متبقي (rep = مندوب سابق على الخط)
        │
        └─(طلب تحصيل مكتبي بمفتاح client_uuid)
                ├─ مكرر: إعادة نتيجة الطلب السابق دون أي كتابة جديدة
                └─ جديد: سند posted + تخصيص + تحديث الفاتورة + رصيد العميل
                         + حركة خزنة للخزنة الرئيسية + قيد متوازن (معاملة واحدة)
```

## 5. قواعد التحقق الملزمة

| الحقل/العملية | القاعدة |
|---|---|
| اسم خط السير | مطلوب، نص مُشذّب بحد أقصى 150 حرفًا |
| كود خط السير | اختياري عند الإنشاء (يُولَّد تلقائيًا)، يُطبَّع uppercase بحد أقصى 20 حرفًا، فريد عبر الخطوط والمخازن والخزائن |
| مندوب الخط | اختياري، لكن إن وُجد يجب أن يكون نشطًا وداخل نطاق المستخدم وغير مرتبط بخط آخر؛ النقل من خط آخر يفك التعيين القديم |
| تعديل الكود | مرفوض إذا وُجدت حركة على المخزن أو الخزنة؛ وقبلها يُحدَّث الثلاثة معًا أو يُرفض الكل |
| تغيير المندوب | يُرفض كاملًا إذا كانت أصول المندوب الجديد عليها حركات أو تعذّر التبديل الآمن |
| خط التوزيع | `route_id` موجود وداخل النطاق، `code` و`name` مطلوبان، `weekday` صحيح 0..6، الكود غير مكرر داخل نفس الخط |
| عملاء خط التوزيع | عملاء نشطون تابعون لنفس الخط أو غير مرتبطين، بلا تكرار داخل نفس خط التوزيع، والترتيب محفوظ حسب الإرسال |
| التحصيل المكتبي | `client_uuid` بصيغة UUID صحيحة إن وُجد؛ فاتورة واحدة على الأقل؛ مبلغ كل فاتورة > 0 ولا يتجاوز `remaining_amount`؛ الفاتورة `active` و`credit` و`remaining_amount > 0`؛ `invoice.rep_id` مندوب سابق على الخط وليس المندوب الحالي وداخل النطاق |
| النطاق | `visit.schedule` لإدارة الخطوط/التوزيع، و`collection.review` للمديونية والتحصيل المكتبي، والفلترة تُطبَّق في الاستعلامات وليس في الواجهة فقط |

## 6. الترحيل والمزامنة مع `schema.sql`

- **الملف**: `database/migrations/2026-12-14_phase4_routes.js` — Idempotent، يفحص وجود الجداول/الأعمدة/الفهارس/المفاتيح الأجنبية قبل الإنشاء أو الإضافة.
- **محتوى الترحيل**:
  1. إنشاء `routes`, `route_assignments`, `distribution_routes`, `distribution_route_customers` بـ `CREATE TABLE IF NOT EXISTS`.
  2. إضافة `customers.route_id` وفهرسه ومفتاحه الأجنبي عند غيابها.
  3. لكل مندوب حالي: إنشاء/إيجاد خط بكود موحد (تفضيل كود المخزن ثم كود الخزنة ثم `RT-000001`) مع تجنب التعارضات، ومزامنة كود المخزن/الخزنة فقط إذا لم تكن عليهما حركات ولم يتعارض الكود، وإنشاء تعيين مفتوح.
  4. ربط العملاء ذوي `default_rep_id` بالخط المناسب عندما يكون `route_id` فارغًا/صفرًا، ثم تمرير أخير لبقية العملاء المرتبطين بخط مندوب.
- **حماية الإنتاج**: يرفض الترحيل على قاعدة `van_sales_system` ما لم يُضبط `ALLOW_PRODUCTION_MIGRATION=1` مع نسخة احتياطية معتمدة.
- **المزامنة**: `database/schema.sql` يحتوي نفس تعريفات الجداول الأربعة وعمود `customers.route_id` والفهارس والمفاتيح الأجنبية. لا حاجة لتعديل `database/seed.sql` لهذه المرحلة.
- **إنشاء المناديب الجدد**: `models/userModel.js` ينشئ للمندوب الجديد مخزنه وخزنته وخط سيره وتعيينه المفتوح بنفس الكود داخل معاملة الإنشاء.
