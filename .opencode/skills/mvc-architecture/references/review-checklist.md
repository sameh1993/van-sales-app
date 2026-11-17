# مراجعة الطبقات وإعادة الترتيب

## 1. الفحص الآلي (ابدأ هنا)

```powershell
# حارس المعمارية: بيفشل لو routes فيها SQL أو services فيها SQL خام
npm test

# إحصاء سريع للمخالفات
Select-String -Path routes/*.js -Pattern "\.query\(|getConnection|config/db" |
  ForEach-Object { "$($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }

Select-String -Path services/*.js -Pattern "\.query\(|SELECT .* FROM|INSERT INTO|UPDATE .* SET|DELETE FROM" |
  ForEach-Object { "$($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }

# تغطية الـ entities: الجداول اللي مالهاش model (لازم تطلع فاضية)
$tables = Select-String -Path database/schema.sql -Pattern '^CREATE TABLE\s+(\w+)' |
  ForEach-Object { $_.Matches[0].Groups[1].Value }
$used = Select-String -Path models/*.js -Pattern '(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)' -AllMatches |
  ForEach-Object { $_.Matches | ForEach-Object { $_.Groups[1].Value } } | Sort-Object -Unique
$tables | Where-Object { $used -notcontains $_ }
```

لو `npm test` فشل: **ماتكملش**. صلّح المخالفة الأول.

## 2. أسئلة المراجعة لكل موديول

### `routes/<module>.js`

- [ ] كل راوت عليه `requireLogin` و`requireRole(...)`؟
- [ ] مفيش `.query(` ولا `getConnection(` ولا `require('../config/db')`؟
- [ ] مفيش حساب مبالغ (`+`/`-`/`*` على أرقام فلوس)؟
- [ ] كل POST/PUT/DELETE بينادي service؟
- [ ] الـ `catch` بيعمل `flash('error', err.message)` + redirect (مش 500)؟
- [ ] المندوب بيتقيد بـ `req.session.user.repId` / `treasuryId`؟
- [ ] `res.render` بيبعت `pageTitle` و`active`؟
- [ ] لو الراوت بيعرض بيانات فيها منطق (تجميع/فلترة صلاحيات) → المفروض تبقى في service؟

### `services/<module>Service.js`

- [ ] مفيش SQL خام (`SELECT`/`INSERT`/`UPDATE`/`DELETE`)؟
- [ ] مفيش `req`/`res`/`render`؟
- [ ] كل كتابة متعددة الجداول جوه `beginTransaction` / `commit` / `rollback`؟
- [ ] `conn.release()` جوه `finally`؟
- [ ] المبالغ بتمر على `services/money.js` (مفيش `parseFloat`)؟
- [ ] الحركات المخزنية/النقدية بتمر على `stockService` / `treasuryService`؟
- [ ] أرقام المستندات من `services/numbering.js`؟
- [ ] التحقق من الملكية (مندوب/عميل/مستند) هنا مش في الـ view؟
- [ ] رسائل الخطأ عربية ومفهومة للمستخدم؟
- [ ] العملية idempotent لو بتتكرر تلقائياً؟

### `models/<module>Model.js`

- [ ] الجدول/الجداول اللي بيخدمها موجودة في `schema.sql` وليها model (مفيش entity يتيمة)؟
- [ ] هو المكان الوحيد اللي بيعرف اسم الجدول وأعمدته (مفيش SQL عليه في route/service)؟
- [ ] SQL فقط (مفيش `if` على حالة مستند أو حساب)؟
- [ ] CRUD كامل موجود كدوال واضحة (`list*`/`findById`/`insert`/`update*`) مش SQL مبعثر؟
- [ ] العلاقات بين الجداول (JOINs) هنا مش في service/route؟
- [ ] البحث والفلترة والترتيب (`WHERE`/`LIKE`/`ORDER BY`) ببارامترات هنا، والـ route بيبعت القيم بس؟
- [ ] الفلترة بالصلاحية (`repId`/`treasuryId`) بتوصل كبارامتر، مش بقراءة `req.session`؟
- [ ] بيرجّع شكل ثابت: `rows` للقوائم، `rows[0] || null` للمفرد، `insertId` للإضافة؟
- [ ] كل دالة بتاخد `conn` آخر باراميتر اختياري؟
- [ ] بتستخدم `db(conn).query(...)` من `./base`؟
- [ ] كل الاستعلامات parameterized (`?`) — مفيش دمج strings من المستخدم؟
- [ ] أسماء الأعمدة الديناميكية محمية بـ whitelist (زي `genericRepository`)؟
- [ ] `FOR UPDATE` موجود بس في الدوال اللي بتتنادى جوه transaction؟
- [ ] مفيش `SELECT *` في استعلام بيتعرض للمستخدم لو الأعمدة كتير/حساسة؟ (مستحسن تحديد الأعمدة)
- [ ] المبالغ راجعة كـ strings (`dateStrings`/DECIMAL) ومش متحولة لأرقام هنا؟

### `views/<module>/*.ejs`

- [ ] بتبدأ بـ `include('../layout/header')` وتنتهي بـ `footer`؟
- [ ] `active` مطابق لاسم اللينك في `views/layout/header.ejs`؟
- [ ] مفيش استعلام أو قرار صلاحية جوه الـ view؟
- [ ] الأرقام للعرض بس (`toLocaleString`)، مش بتتحسب وتترسل للسيرفر؟
- [ ] الحقول اللي السيرفر بيعتمد عليها (`price`, `total`, `rep_id`) مش مقروءة من الفورم؟
- [ ] RTL + Bootstrap 5 + كلاسات المشروع (`card-x`, `table-x`, `num`, `badge-status`)؟

### `database/`

- [ ] الجدول في `schema.sql` في القسم المنطقي الصح؟
- [ ] فيه migration idempotent في `database/migrations/`؟
- [ ] المبالغ `DECIMAL(18,4)`؟
- [ ] فيه `status` بدل الحذف؟
- [ ] الفهارس والـ FKs موجودة؟
- [ ] `seed.sql` متوافق مع أي عمود جديد (`NOT NULL` من غير default = مشكلة)؟

## 3. بروتوكول إعادة الترتيب (Refactor)

**القاعدة:** خطوة واحدة في المرة، وفحص بعد كل خطوة.

### المرحلة 0 — Baseline

```powershell
node scripts/reset-test-db.js
$env:DB_NAME='van_sales_refactor'; $env:PORT='3101'; node server.js
# في تيرمنال تاني
$env:BASE_URL='http://127.0.0.1:3101'
node scripts/check-pages.js
node scripts/smoke-test-15.js
node scripts/smoke-test-16.js
node scripts/smoke-test-visits.js
```

سجّل الأرقام. دي مرجعك.

### المرحلة 1 — نقل حرفي

- انقل الـ SQL من الـ route لـ model **بنفس النص والترتيب والبارامترات**.
- ماتغيّرش أسماء متغيرات ولا رسائل ولا ترتيب `ORDER BY`.
- ممنوع "تحسين" في نفس الخطوة.

### المرحلة 2 — فحص

نفس الأرقام بالحرف. أي فرق = رجوع.

### المرحلة 3 — نقل المنطق

- الحسابات والتحقق والـ transaction → service.
- الـ route يبقى: قراءة `req` → استدعاء → flash → redirect/render.

### المرحلة 4 — فحص تاني

نفس الأرقام.

### المرحلة 5 — تنظيف

- أسماء واضحة، تعليقات عربية، إزالة كود ميت، توحيد النمط.
- `npm test` + الفحوصات.

### المرحلة 6 — توثيق

- `docs/baseline-smoke-*.md`: الأرقام الجديدة.
- `PROJECT_CONTEXT.md`: لو التصميم اتغيّر.

## 4. أخطاء شائعة وإزاي تكتشفها

| العرض | السبب | التصحيح |
|---|---|---|
| `Cannot read properties of undefined` بعد النقل | model بيرجع `rows` بدل `rows[0]` | وحّد الـ return (`rows` للقوائم، `rows[0] || null` للمفرد) |
| `ER_LOCK_WAIT_TIMEOUT` / deadlock | `FOR UPDATE` على جدولين بترتيب مختلف | رتّب الأقفال بنفس الترتيب في كل الخدمات (زي: مستند → خزنة → مخزون) |
| بيانات اتكتبت مرتين | retry بدون idempotency | مفتاح فريد (`source_type/source_id`) أو فحص وجود قبل الإدراج |
| رصيد مخزن/خزنة مش متسق | كتابة الرصيد من غير الـ Ledger أو العكس | استخدم `stockService.applyMove` / `treasury.applyTransaction` بس |
| `Connection is already released` | `release()` جوه `try` أو مرتين | `release()` مرة واحدة في `finally` |
| الفاتورة بتقبل سعر من الفورم | السعر متقرأ من `req.body` | السعر من `pricing.resolvePrices` + snapshot في الـ DB |
| مندوب بيشوف بيانات غيره | فلترة `repId` ناقصة | فلترة في الـ model/service باستخدام `req.session.user.repId` |
| صفحة 500 بعد إضافة عمود | `seed.sql` مش متوافق / view بيقرأ عمود مش موجود | شغّل `reset-test-db` وحدّث الـ seed والـ view |
| أرقام الفحص اتغيرت | تغيير سلوك أثناء الترتيب | ارجع للخطوة اللي قبلها |

## 5. جدول "الرائحة → المكان الصح"

| لو شفت كده | مكانه الصح |
|---|---|
| `router.post` فيه `beginTransaction` | `services/` |
| `services/` فيه `` `SELECT ...` `` | `models/` |
| `models/` فيه `if (status === 'active')` | `services/` |
| `views/` فيه `Math.round` على مبلغ | `services/money.js` |
| `routes/` فيه `for` بيجمع مبالغ | `services/` |
| `services/` فيه `res.render` | `routes/` |
| `models/` فيه `require('../services/...')` | ممنوع — اعكس الاتجاه |
| `routes/` فيه `require('../config/db')` | `services/` أو `models/base.js` |
| رقم مستند متولّد يدوي (`MAX(id)+1`) | `services/numbering.js` |
| SQL ديناميكي بأسماء أعمدة من المستخدم | whitelist في `models/genericRepository.js` |

## 6. تعريف "خلصت"

- `npm test` = PASS.
- `check-pages` + كل الـ smoke tests = نفس أرقام الـ baseline أو أعلى.
- مفيش 500 في `stderr` غير الأخطاء السلبية المتوقعة.
- كل طبقة بتحتوي بس اللي من حقها.
- فحص تغطية الـ entities فاضي (ماعدا `warehouse_balance_snapshots` المعروف).
- التوثيق محدّث.
