# البيئة والنسخ الاحتياطي والاستعادة والترحيل

**التاريخ:** 2026-12-09
**الغرض:** توثيق بيئات التشغيل، وإعادة إنشاء قاعدة الاختبار، ونسخة staging منزوعة الهوية، والنسخ الاحتياطي/الاستعادة، وخطة ترحيل الإنتاج.
**القاعدة:** لا يُنفَّذ أي ترحيل أو كتابة على `van_sales_system` قبل نسخة احتياطية جديدة وموافقة صريحة من المالك.

---

## 1. خريطة البيئات

| البيئة | قاعدة البيانات | الغرض | الكتابة مسموحة؟ |
|---|---|---|---|
| الإنتاج | `van_sales_system` | بيانات العمل الحقيقية | فقط بعد موافقة + نسخة احتياطية |
| الاختبار | `van_sales_refactor` | تشغيل الفحوص والسكربتات من `schema.sql` + `seed.sql` | ✅ آمنة — تُعاد بناؤها بالكامل |
| Staging | `van_sales_staging` | تدريب الترحيلات على نسخة منزوعة الهوية | ✅ للترحيل فقط، وليست بديلًا عن الإنتاج |
| استعادة | `van_sales_restore_test` | إثبات أن النسخة الاحتياطية قابلة للاستعادة | ✅ تُنشأ وتُحذف عند الحاجة |

- السيرفر المحلي للإنتاج: `PORT=3000` — **لا توقفه ولا تعِد تشغيله** أثناء الفحص.
- سيرفر الاختبار: `PORT=3101` على `DB_NAME=van_sales_refactor`.
- DBMS: MariaDB `10.11.16`، `utf8mb4_unicode_ci`.
- لا تفترض وجود `mysql`/`mysqldump` على `PATH`؛ السكربتات الحالية تستخدم `mysql2` مباشرة.

---

## 2. إعادة بناء قاعدة الاختبار

```powershell
# من جذر المشروع — يقرأ .env للاتصال، ويستبدل اسم قاعدة الإنتاج داخل SQL
node scripts/reset-test-db.js

# قاعدة باسم مختلف
$env:TEST_DB_NAME='van_sales_test2'; node scripts/reset-test-db.js
```

**ما يفعله:**

1. `DROP DATABASE IF EXISTS` للقاعدة الهدف فقط.
2. ينشئها `utf8mb4_unicode_ci`.
3. ينفّذ `database/schema.sql` ثم `database/seed.sql`.
4. يستبدل اسم `van_sales_system` داخل SQL باسم القاعدة الهدف.
5. يطبع عدد الجداول والمستخدمين.

**النتيجة الموثقة:**

```text
✓ van_sales_refactor: 46 جدول، 8 مستخدم
```

> السكربت لا يلمس `van_sales_system`، لكنه يقرأ ملفات SQL منها فقط. راجع `.env` قبل التشغيل للتأكد من `DB_HOST`/`DB_USER`.

---

## 3. تشغيل سيرفر الاختبار

```powershell
$env:DB_NAME='van_sales_refactor'
$env:PORT='3101'
node server.js
```

ثم في تيرمنال آخر:

```powershell
$env:BASE_URL='http://127.0.0.1:3101'
node scripts/check-pages.js
node scripts/smoke-test-15.js
node scripts/smoke-test-16.js
node scripts/smoke-test-visits.js
node scripts/smoke-test-invoices.js
```

- السكربتات تفترض قاعدة نظيفة (مثلًا `invoices = 2` بعد seed)؛ أعد `reset-test-db.js` قبل كل جولة.
- لا توجّه `BASE_URL` إلى `3000` أثناء الاختبار.
- السكربتات تنشئ بيانات ثم تتحقق منها؛ لا تعتمد عليها على قاعدة فيها بيانات سابقة.

---

## 4. نسخة Staging منزوعة الهوية

```powershell
$env:CONFIRM_STAGING='1'
node scripts/create-staging-db.js

# أسماء بديلة
$env:STAGING_SOURCE_DB='van_sales_system'
$env:STAGING_TARGET_DB='van_sales_staging'
```

**ما يفعله:**

1. ينشئ القاعدة الهدف من `database/schema.sql` (بنية نظيفة، وليس `SHOW CREATE TABLE` من الإنتاج).
2. ينسخ صفوف الإنتاج جدولًا بجدول.
3. يستبدل البيانات الشخصية:
   - `users`: الاسم `مستخدم <id>`، اسم الدخول `user<id>`، الهاتف وهمي، كلمة المرور ثابتة معروفة للاختبار.
   - `customers`/`suppliers`: أسماء وهواتف وعناوين وهمية.
   - `reps.region`: «منطقة <id>».
   - ملاحظات المستندات الحرة في `visits/settlements/cash_remittances/return_vouchers/forecasts`.
4. يطبع عدد الصفوف المنقولة.

**النتيجة الموثقة:** 46 جدولًا منقولًا، و**552 صفًا** في النسخة الاحتياطية الكاملة.

> Staging ليست آمنة للاستخدام التشغيلي: كلمات المرور موحدة، والبيانات مموّهة. استخدمها فقط لتجربة الترحيل والاستعلامات.

---

## 5. النسخ الاحتياطي والاستعادة

السكربت يعمل بـ JSON، ويشمل البنية والصفوف، ولا يحتاج أدوات MySQL خارجية.

### نسخة احتياطية

```powershell
node scripts/db-backup.js backup --db van_sales_system --out "C:\Users\sameh\AppData\Local\Temp\opencode\van_sales_system_<timestamp>.json"
```

- لا تكتب النسخة داخل المستودع (`.gitignore` لا يحمي كل المسارات).
- احتفظ بالنسخة خارج جهاز التطوير إن أمكن.
- تحقق من `tables` وعدد الصفوف داخل الملف قبل الاعتماد عليه.

### استعادة (اختبار فقط)

```powershell
node scripts/db-backup.js restore --db van_sales_restore_test --in "<backup>.json" --confirm
```

**قيود الأمان في السكربت:**

- `--confirm` إلزامي.
- يرفض الاستعادة إلى قاعدة لا تنتهي بـ `_restore` أو `_staging` أو `_test`.
- **لا يمكنه** الكتابة فوق `van_sales_system` (حماية مقصودة).
- يستعيد البنية والصفوف، ويتحقق من تطابق الأعداد.

**النتيجة الموثقة:** استعادة ناجحة إلى `van_sales_restore_test`، و**46 جدولًا / 552 صفًا**، وتطابق أعداد الصفوف مع المصدر.

> هذه النسخة ليست بديلًا عن نسخة MySQL الفيزيائية عند الترقية الكبرى، لكنها كافية للرجوع المنطقي قبل ترحيلات هذا المشروع.

---

## 6. سكربتات خط الأساس والانحراف

```powershell
# خط أساس كامل (قراءة فقط)
$env:DB_NAME='van_sales_system'; node scripts/phase0-baseline.js --out docs/phase0-baseline-production.json
$env:DB_NAME='van_sales_refactor'; node scripts/phase0-baseline.js --out docs/phase0-baseline-test.json
$env:DB_NAME='van_sales_staging'; node scripts/phase0-baseline.js --out docs/phase0-baseline-staging.json

# مقارنة بنية الإنتاج مع schema.sql عبر قاعدة الاختبار
$env:REFERENCE_DB='van_sales_refactor'; $env:TARGET_DB='van_sales_system'; node scripts/schema-drift.js --out docs/schema-drift-production.json
```

**فحوص خط الأساس:** 8 فحوص (سالب مخزون، تطابق الرصيد مع السجل، سالب خزنة، تطابق الخزنة، توازن القيود، تكرار المصدر، إجمالي الفاتورة، تغطية الشرائح). كلها تمر على test/staging/production، مع تحذيرات بيانات وليس أخطاء بنية.

---

## 7. انحراف الإنتاج الفعلي

**المرجع:** `docs/schema-drift-production.json` — 10 أعمدة ناقصة، 4 أعمدة مختلفة، 5 مفاتيح خارجية، 6 فهارس.

| الجدول | الناقص / المختلف |
|---|---|
| `items` | ❌ `avg_cost` |
| `invoice_items` | ❌ `unit_cost` |
| `invoices` | ❌ `visit_id` + FK + فهرس |
| `invoice_returns` | ❌ `visit_id`, `refund_type`, `treasury_id`, `status`, `notes`, `created_by` + 3 FKs + فهارس؛ ⚠️ `grand_total` من `DECIMAL(14,2)` إلى `DECIMAL(18,4)` |
| `invoice_return_items` | ❌ `invoice_item_id` + FK + فهرس؛ ⚠️ `unit_price` و`line_total` من خانتين إلى أربع |
| `treasury_transactions` | ⚠️ نوع الحركة لا يشمل `sale_return_cash` |

**فجوات بيانات إضافية (ليست بنية):**

- `accounts = 0`, `fiscal_years = 0`, `accounting_periods = 0`, `settings = 0` → لا يمكن ترحيل أي فاتورة جديدة قبل `2026-12-08_accounting_core.js`.
- `permissions = 49` بدلًا من 50، وناقص `rep_stocktake.submit` → ترحيل `2026-12-09_rbac.js` لم يُطبَّق بالكامل.
- 16 فاتورة قديمة بلا قيود (متوقع)، و18 سطر فاتورة بلا `unit_cost`.
- 5 شرائح سعرية، منها «نصف جملة» (`id=5`) بصفر أسعار في الإنتاج.

---

## 8. ترتيب ترحيل الإنتاج (بعد الموافقة)

### 8.1 قبل التنفيذ

- [ ] إبلاغ المالك وتحديد نافذة توقف قصيرة.
- [ ] إيقاف الكتابة على الإنتاج (أو وضع صيانة).
- [ ] نسخة احتياطية جديدة:

```powershell
node scripts/db-backup.js backup --db van_sales_system --out "C:\Users\sameh\AppData\Local\Temp\opencode\van_sales_system_pre_migration_<timestamp>.json"
```

- [ ] التحقق من وجود 46 جدولًا و552+ صفًا في النسخة.
- [ ] تجربة الترحيلات على `van_sales_staging` أولًا، وفحص `schema-drift` بعدها.
- [ ] التأكد من اعتماد قرارات D1–D4 (وحدة الأساس، التكلفة، القطع، الافتتاحي) قبل أي قيد افتتاحي.

### 8.2 التطبيق على staging أولًا

```powershell
$env:DB_NAME='van_sales_staging'
node database/migrations/2026-11-14_visits_invoice_returns.js
node database/migrations/2026-12-08_accounting_core.js
node database/migrations/2026-12-09_rbac.js
$env:DB_NAME='van_sales_staging'; node scripts/phase0-baseline.js
```

- كل الترحيلات الثلاثة idempotent (تتحقق من الجدول/العمود/الفهرس قبل الإنشاء).
- راجع نتيجة `2026-12-08` تحديدًا: دليل الحسابات 51 حسابًا، سنة مالية 2026، 12 فترة، وإعداد `inventory_cost_method=moving_average` بتاريخ `2026-01-01`.

### 8.3 التطبيق على الإنتاج

```powershell
$env:DB_NAME='van_sales_system'
node database/migrations/2026-11-14_visits_invoice_returns.js
node database/migrations/2026-12-08_accounting_core.js
node database/migrations/2026-12-09_rbac.js

# فحص البنية بعد الترحيل
$env:REFERENCE_DB='van_sales_refactor'; $env:TARGET_DB='van_sales_system'
node scripts/schema-drift.js --out docs/schema-drift-after.json

# خط أساس بعد الترحيل
$env:DB_NAME='van_sales_system'; node scripts/phase0-baseline.js --out docs/phase0-baseline-after.json
```

**معيار النجاح:**

- `missing_tables = 0`, `missing_columns = 0`, `changed_columns = 0`, `missing_foreign_keys = 0`, `missing_indexes = 0`.
- `accounts = 51`, `fiscal_years = 1`, `accounting_periods = 12`, `settings >= 1`.
- `permissions = 50` و`rep_stocktake.submit` موجودة، ودور المندوب 12 صلاحية.
- 8/8 فحوص خط الأساس تمر.
- فاتورة تجريبية واحدة تُرحّل قيدًا متوازنًا ثم تُعكس/تُحذف يدويًا في بيئة الاختبار فقط.

### 8.4 الرجوع (Rollback)

1. أوقف السيرفر.
2. استعد النسخة الاحتياطية إلى قاعدة جديدة `van_sales_restore_<timestamp>` للفحص.
3. إذا لزم الرجوع الكامل: أعد توجيه `DB_NAME` إلى القاعدة المستعادة بعد التحقق، أو استخدم نسخة MySQL الفيزيائية إن توفرت.
4. لا تحذف أعمدة/جداول أضافها الترحيل يدويًا على الإنتاج؛ الترحيلات إضافية وآمنة، والرجوع المنطقي يكفي.

---

## 9. ضوابط الأمان

- لا تُرفع `.env` أو النسخ الاحتياطية إلى Git.
- لا تُشغّل سكربتات الكتابة على `van_sales_system` بدون `DB_NAME` صريح — الخطأ في متغير واحد يعني كتابة على الإنتاج.
- أي سكربت جديد لازم يطبع اسم القاعدة قبل التنفيذ، ويرفض العمل إذا كانت `van_sales_system` إلا بعلم `--confirm-production`.
- كلمات مرور staging موحدة ومعلومة؛ لا تنشر رابط staging على الإنترنت.
- سجّل كل ترحيل: التاريخ، المنفّذ، رقم النسخة الاحتياطية، نتيجة `schema-drift`، والموافقة.
