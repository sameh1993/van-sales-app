---
name: MVC Architecture (Van Sales)
description: Organize, refactor, and extend this project's MVC layers (routes → services → models → views) without breaking behavior. Use when adding a new module, moving SQL or business logic between layers, restructuring folders, reviewing a module for layering violations, or when the user asks to "رتّب المشروع" or clean up the architecture.
---

# MVC Architecture — Van Sales

هذا الـ skill بيحكم **ترتيب المشروع** نفسه: مين مسؤول عن إيه، وإزاي تضيف أو تنقل كود
من غير ما تغيّر السلوك. القواعد المحاسبية موجودة في skill تاني (`accounting`)،
والـ stack الثابت (Express 4 + MySQL + EJS) موجود في `AGENTS.md`.

## When to use

- إضافة موديول جديد (شاشة + منطق + جدول).
- نقل SQL أو منطق من `routes/` لـ `services/` أو `models/`.
- إعادة ترتيب موديول موجود (refactor) من غير تغيير سلوك.
- مراجعة موديول والاشتباه في كسر الطبقات.
- المستخدم بيقول: "رتّب المشروع"، "افصل الطبقات"، "المشروع بقى ملخبط".

## القاعدة الذهبية

```text
routes  →  services  →  models  →  database
   ↘__________↗ (قراءة بسيطة فقط)
views   ←  routes (render فقط)
```

الاتجاه **دايم نازل**. ممنوع `models/` يستدعي `services/` أو `routes/`،
وممنوع `services/` يعمل `require('../routes/...')`.

## خريطة الطبقات

| المجلد | مسؤول عن | مسموح | ممنوع |
|---|---|---|---|
| `routes/` | HTTP فقط | `req`/`res`، validation شكلي، flash، redirect، render، استدعاء service أو model | SQL، `pool.getConnection`، `require('../config/db')`، حسابات فلوس، multi-step writes |
| `services/` | منطق العمل + `transactions` | `pool.getConnection`، `beginTransaction/commit/rollback`، `services/money.js`، استدعاء models | SQL خام، `res`/`req`، `render` |
| `models/` | تمثيل الـ entities + كل SQL: CRUD، JOINs، بحث وفلترة | `db(conn).query(sql, params)`، parameterized queries | منطق عمل، حسابات، `req`/`res`، استدعاء service |
| `views/` | العرض (EJS) | include header/footer، loops، تنسيق أرقام للعرض | استعلامات، قرارات صلاحيات، حسابات مالية مؤثرة |
| `middleware/` | auth فقط | `requireLogin`، `requireRole(...roles)` | منطق أعمال |
| `config/` | إعدادات | `db.js` (pool واحد) | استعلامات أعمال |
| `scripts/` | فحص وترحيل | smoke tests، `check-architecture`، reset DB | كود بيشتغل في production |

## الـ Models = تمثيل الـ entities

`models/` هي الطبقة اللي **بتمثّل كل entity (جدول) موجود في الداتابيز**. يعني:

- كل جدول في `database/schema.sql` لازم يكون له model مسؤول عنه.
- الـ model هو المكان **الوحيد** اللي يعرف اسم الجدول وأعمدته واستعلاماته.
- جدول جديد = model جديد **في نفس التغيير**، مش في commit لاحق.
- ممنوع SQL على جدول من غير model، حتى لو استعلام واحد صغير في route.
- model واحد ممكن يخدم entity أساسية + جدول تفاصيلها (`invoices` + `invoice_items`)
  لأنهما مستند واحد — بشرط إن مفيش جدول يتيم من غير مالك.
- `reportModel` استثناء مقصود: قراءة تقارير (views/reports) مش entity.

### مسؤوليات طبقة الـ Models (Database Layer)

الطبقة مسؤولة عن التعامل مع **MySQL** بس. اللي جواها:

| مسؤولية | في المشروع |
|---|---|
| كتابة كل SQL queries | `db(conn).query(sql, params)` من `models/base.js` |
| CRUD كامل (قراءة/إضافة/تعديل/حذف منطقي) | `list*`, `findById`, `findForUpdate`, `insert`, `insertItem`, `updateStatus` |
| التعامل مع العلاقات بين الجداول | `JOIN` لجلب المستند + بنوده + أسماء المستخدمين/المخازن |
| البحث والفلترة والترتيب | `WHERE` / `LIKE` / `BETWEEN` / `ORDER BY` ببارامترات، مش بدمج strings |
| إرجاع البيانات للطالب | `services/` أو `routes/` مباشرة في القراءة البسيطة |

- **مفيش `controllers/` في المشروع.** الـ `routes/` هي الـ Controller: بتقرأ `req`،
  تنادي model (قراءة بسيطة) أو service (منطق/كتابة)، وترجّع `res`.
- الموديل بيرجّع **بيانات خام**: `rows` للقوائم، `rows[0] || null` للمفرد، `insertId` للإضافة.
- الموديل **مش** مسؤول عن: منطق العمل، حسابات الفلوس، `transactions`، التحقق من الصلاحيات،
  رسائل النجاح/الخطأ، `req`/`res`، `render`.
- الفلترة حسب صلاحية المستخدم (مثل `repId`) بتوصل للموديل **كبارامتر** من الـ route/service،
  والموديل بينفّذها في الـ `WHERE` — مش بيقرأ الجلسة.
- الحذف المالي **منطقي** (`status = 'cancelled'`) مش `DELETE FROM`.

### خريطة التغطية الحالية (34 جدول ← 22 model)

| Entities (جداول) | Model |
|---|---|
| `users` | `userModel` |
| `reps` + أصولها (`warehouse`, `treasury`) | `repAssetModel` |
| `warehouses` | `warehouseModel` |
| `treasuries` + `treasury_transactions` + `treasury_daily_closings` | `treasuryModel` |
| `items` | `itemModel` |
| `suppliers` | `supplierModel` |
| `customers` | `customerModel` |
| `price_lists` + `item_prices` + `promotions` | `pricingModel` |
| `visits` | `visitModel` |
| `forecasts` + `forecast_items` | `forecastModel` |
| `invoices` + `invoice_items` | `invoiceModel` |
| `invoice_returns` + `invoice_return_items` | `invoiceReturnModel` |
| `issue_vouchers` + `issue_voucher_items` | `issueVoucherModel` |
| `receipt_vouchers` + `receipt_voucher_items` | `receiptVoucherModel` |
| `return_vouchers` + `return_voucher_items` | `returnVoucherModel` |
| `transfer_vouchers` + `transfer_voucher_items` | `transferVoucherModel` |
| `settlements` + `settlement_items` | `settlementModel` |
| `cash_remittances` | `cashRemittanceModel` |
| `warehouse_current_stock` + `warehouse_transactions` | `stockModel` |
| `document_sequences` | `documentSequenceModel` |
| قوائم منسدلة (dropdowns) | `lookupModel` |
| تقارير read-only | `reportModel` |

> **الاستثناء المعروف:** `warehouse_balance_snapshots` لسه بدون model، لأن مفيش أي كود
> بيكتب فيه حاليًا (مفيش Cron Job). أول ما يتضاف كود بيقرأ/يكتب فيه، لازم يتعمل
> `warehouseSnapshotModel` في نفس التغيير. متعملش model فاضي من غير مستهلك.

**فحص التغطية:**

```powershell
# الجداول اللي مالهاش model (لازم تطلع فاضية)
$tables = Select-String -Path database/schema.sql -Pattern '^CREATE TABLE\s+(\w+)' |
  ForEach-Object { $_.Matches[0].Groups[1].Value }
$used = Select-String -Path models/*.js -Pattern '(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)' -AllMatches |
  ForEach-Object { $_.Matches | ForEach-Object { $_.Groups[1].Value } } | Sort-Object -Unique
$tables | Where-Object { $used -notcontains $_ }
```

## القواعد الإلزامية

1. **`routes/` بلا SQL.** صفر `.query(`، صفر `getConnection(`، صفر `require('../config/db')`.
   الفحص: `npm test` (`scripts/check-architecture.js`).
2. **`services/` بلا SQL خام.** أي `SELECT/INSERT/UPDATE/DELETE` يتكتب في `models/`.
3. **`models/` بلا منطق.** لو الدالة فيها `if` على حالة مستند أو حساب خصم/ضريبة،
   دي service مش model.
4. **`conn` آخر باراميتر اختياري في كل model**، والوصول للاتصال بـ `db(conn)` من `models/base.js`:
   `const { db } = require('./base')` ثم `db(conn).query(...)`.
5. **أي كتابة متعددة الجداول = transaction واحدة** جوه service، والـ `conn` بيتبعت لكل model.
6. **`conn.release()` في `finally` دايم.** ممنوع تسريب اتصال من الـ pool.
7. **`routes/` ممكن تقرأ من `models/` مباشرة** للقراءة البسيطة (`listToday`، `findById`).
   أول ما القراءة يبقى فيها منطق (صلاحيات، تجميع، حسابات) → تنقل لـ service.
8. **أي كتابة تمر على service.** route مايكتبش في الداتابيز ولا حتى `UPDATE` بسيط.
9. **الفلوس strings / `money.js`.** ممنوع `parseFloat` أو `Number()` على مبالغ الـ Ledger.
   `Number()` مسموح للعرض في EJS أو للكميات (`qty`) فقط.
10. **الصلاحيات على مستوى الراوت.** `requireLogin` + `requireRole(...)`،
    والمندوب يتقيد بـ `req.session.user.repId` (ملكية المستند تتحقق في السيرفر).
11. **رسائل الخطأ بالعربي من الـ service.** الـ service بترمي `Error('رسالة عربية')`،
    والـ route بتمسكها وتعمل `flash('error', ...)` + redirect. ممنوع stack trace للعميل.
12. **الـ views عربية RTL.** تبدأ بـ `include('../layout/header')` وتنتهي بـ `footer`،
    وتبعث `pageTitle` و`active` (لمنيو الـ sidebar) و`currentUser` جاي من `requireLogin`.
13. **كل entity لها model.** أي جدول جديد في `database/schema.sql` ياخد model في `models/`
    في نفس التغيير، وأي SQL على جدول يتكتب جوه الـ model بتاعه — مش في route ولا service.
    الجدول الكامل والاستثناء المعروف: قسم «الـ Models = تمثيل الـ entities».

## نمط الكتابة الموحد

### Model

```js
const { db } = require('./base');

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, balance FROM customers WHERE id = ?', [id]
  );
  return rows[0] || null;
}

async function listActive(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name FROM customers WHERE is_active = 1 ORDER BY name'
  );
  return rows;
}

module.exports = { findById, listActive };
```

- أسماء متعارف عليها: `list`, `listToday`, `findById`, `findForUpdate`, `findActive*`, `insert`, `insertItem`, `update*`.
- `FOR UPDATE` يتكتب جوه الـ model اللي بيتنادى من transaction فقط.

### Service

```js
const pool = require('../config/db');
const money = require('./money');
const xModel = require('../models/xModel');

async function create({ userId, customerId, amount, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const customer = await xModel.findActiveById(customerId, conn);
    if (!customer) throw new Error('العميل غير موجود');

    const total = money.round(amount, 4);
    if (!money.gt(total, 0)) throw new Error('المبلغ لازم يكون أكبر من صفر');

    const id = await xModel.insert({ customerId, total, notes, userId }, conn);

    await conn.commit();
    return { id, total };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { create };
```

- المدخلات object واحد مفكوك (`{ repId, userId, ... }`).
- دوال مساعدة بتتنادى جوه transaction بتاخد `(conn, {...})` زي `stockService.applyMove`.
- أي عملية مالية/مخزنية تمر على `services/money.js`، `services/stockService.js`،
  `services/treasuryService.js` — ماتكتبهاش من جديد.

### Route

```js
const express = require('express');
const router = express.Router();
const xModel = require('../models/xModel');
const xService = require('../services/xService');
const { requireLogin, requireRole } = require('../middleware/auth');

router.get('/x', requireLogin, requireRole('admin', 'accountant'), async (req, res) => {
  const rows = await xModel.list();
  res.render('x/list', { pageTitle: 'القائمة', active: 'x', rows });
});

router.get('/x/new', requireLogin, requireRole('rep'), async (req, res) => {
  res.render('x/new', { pageTitle: 'جديد', active: 'x' });
});

router.post('/x', requireLogin, requireRole('rep'), async (req, res) => {
  try {
    await xService.create({
      userId: req.session.user.id,
      customerId: req.body.customer_id,
      amount: req.body.amount,
    });
    req.flash('success', 'تم الحفظ');
    res.redirect('/x');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/x/new');
  }
});

module.exports = router;
```

### View

```ejs
<%- include('../layout/header') %>
<div class="card-x">
  <div class="table-responsive">
    <table class="table table-x mb-0">
      <thead><tr><th>#</th><th>الاسم</th><th>المبلغ</th></tr></thead>
      <tbody>
        <% if (rows.length === 0) { %>
          <tr><td colspan="3" class="text-center text-muted py-4">لا توجد بيانات</td></tr>
        <% } %>
        <% rows.forEach(r => { %>
        <tr>
          <td class="num"><%= r.id %></td>
          <td><%= r.name %></td>
          <td class="num"><%= Number(r.amount).toLocaleString('en-US', { maximumFractionDigits: 2 }) %></td>
        </tr>
        <% }) %>
      </tbody>
    </table>
  </div>
</div>
<%- include('../layout/footer') %>
```

- `active` لازم يطابق اسم اللينك في `views/layout/header.ejs`.
- عناصر التصميم الجاهزة: `card-x`, `table-x`, `btn-brand`, `btn-brand-outline`,
  `badge-status badge-{draft|proposed|approved|active|rejected}`, `num`, `stat-card`.

## إضافة موديول جديد — الترتيب الإلزامي

1. `database/schema.sql` — الجدول + الفهارس + الـ FKs، وبعده migration في
   `database/migrations/YYYY-MM-DD_<name>.js` (idempotent) لو فيه داتابيز شغالة.
2. `models/xModel.js` — SQL فقط.
3. `services/xService.js` — المنطق + transactions (لو فيه كتابة).
4. `routes/x.js` — HTTP فقط.
5. `views/x/list.ejs` + `form/new.ejs` + `view.ejs` حسب الحاجة.
6. `server.js` — `app.use(require('./routes/x'))`.
7. `views/layout/header.ejs` — لينك المنيو حسب الدور.
8. `scripts/check-pages.js` — ضيف الصفحات.
9. شغّل التحقق (تحت) وضيف فحص smoke لو التدفق مالي/مخزني.

التفاصيل الكاملة والقوالب الجاهزة: `references/new-module.md`.

## إعادة ترتيب موديول موجود (Refactor)

**ممنوع تغيير السلوك في نفس الخطوة اللي بتنقل فيها الكود.** الترتيب:

1. خد baseline: `node scripts/reset-test-db.js` + السيرفر على 3101 + كل الـ smoke tests.
2. انقل الـ SQL **حرفياً** من الـ route لـ model (نفس الاستعلام، نفس الترتيب).
3. شغّل الفحوصات — لازم نفس الأرقام بالحرف.
4. انقل التنسيق/الحسابات لـ service، وشغّل الفحوصات تاني.
5. نضّف: أسماء، تعليقات عربية، إزالة الكود الميت.
6. `npm test` لازم يعدّي.

قائمة المراجعة الكاملة: `references/review-checklist.md`.

## التحقق الإلزامي

```powershell
# 1. حارس الطبقات
npm test

# 2. داتابيز اختبار معزولة (لا تلمس van_sales_system)
node scripts/reset-test-db.js

# 3. سيرفر اختبار على 3101 (سيرفر المستخدم على 3000 مايتلمسش)
$env:DB_NAME='van_sales_refactor'; $env:PORT='3101'; node server.js

# 4. الفحوصات (في تيرمنال تاني)
$env:BASE_URL='http://127.0.0.1:3101'
node scripts/check-pages.js
node scripts/smoke-test-15.js
node scripts/smoke-test-16.js
node scripts/smoke-test-visits.js
```

- السكربتات بتفترض داتابيز **فاضية**: اعمل reset قبل كل سكربت.
- خطأ `الرصيد غير كافٍ` في stderr وقت الاختبارات **متوقع** (اختبار سلبي).
- أي 500 أو FAIL جديد = رجوع فوري للخطوة اللي قبلها.

## ممنوعات سريعة (لو شفتها، صلّحها)

- `pool.query` أو `conn.query` جوه `routes/`.
- `SELECT ... FROM` أو `INSERT INTO` جوه `services/`.
- `parseFloat` / `Number()` على مبالغ محاسبية.
- `res.render` أو `req.body` جوه `services/` أو `models/`.
- كتابة مستند + حركة مخزون + حركة خزنة برا transaction واحدة.
- `conn.release()` ناقص أو جوه `try` بدل `finally`.
- identifier متغير من غير whitelist (`models/genericRepository.js` بيعمل كده صح).
- `requireRole` ناقص على راوت إداري، أو فلترة `repId` ناقصة على بيانات المندوب.
- `active` مش مطابق لاسم اللينك في الـ header.
- تغيير سلوك أثناء "إعادة الترتيب" بدون فحص.

## مراجع المشروع

| الملف | الغرض |
|---|---|
| `AGENTS.md` | القواعد العامة والـ stack |
| `PROJECT_CONTEXT.md` | التصميم الملزم (قسم 1.5) والتسعير (1.6) والزيارات (1.7) |
| `scripts/check-architecture.js` | حارس الطبقات (`npm test`) |
| `models/base.js` | `db(conn)` والـ pool الوحيد |
| `services/money.js` | حسابات الفلوس الآمنة |
| `services/stockService.js` / `services/treasuryService.js` | الحركات المخزنية/النقدية |
| `services/numbering.js` | أرقام المستندات `PREFIX-YYYY-NNNNNN` |
| `docs/baseline-smoke-2026-11-13.md` | أرقام الفحص المرجعية |
