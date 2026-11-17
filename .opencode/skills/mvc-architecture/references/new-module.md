# إضافة موديول جديد — دليل تفصيلي

مثال كامل لموديول **المصروفات** (`expenses`): مصروف نقدي بيخرج من خزنة (مندوب أو رئيسية).
المثال بيوضح كل الطبقات + transaction + الصلاحيات + التحقق.

## 0. قبل ما تبدأ

- اقرأ `AGENTS.md` (stack + قواعد المحاسبة).
- لو الموديول فيه فلوس أو مخزون، اقرأ `.opencode/skills/accounting/SKILL.md`.
- خد baseline: `node scripts/reset-test-db.js` وشغّل الـ smoke tests الحالية.
- سمّي الملفات بنفس نمط المشروع:
  - `routes/camelCase.js` — `expenseRoutes` مش مستخدم، الاسم `expenses.js` أو `expenseVouchers.js`.
  - `services/camelCase.js` — `expenseService.js`.
  - `models/camelCase.js` — `expenseModel.js`.
  - `views/snake_case/` — `views/expenses/`.
  - الدوال: `list`, `findById`, `findForUpdate`, `insert`, `formData`, `create`, `detail`.

## 1. قاعدة البيانات

### `database/schema.sql`

حط الجدول في القسم المناسب بالترتيب المنطقي (بعد الجداول اللي بيعتمد عليها):

```sql
-- ============================================================
-- 11. المصروفات (خروج نقدي من خزنة)
-- ============================================================

CREATE TABLE expenses (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    expense_no      VARCHAR(30) NOT NULL UNIQUE,
    treasury_id     INT UNSIGNED NOT NULL,
    category        VARCHAR(100) NOT NULL,
    amount          DECIMAL(18,4) NOT NULL,
    expense_date    DATE NOT NULL,
    notes           VARCHAR(255),
    status          ENUM('active','cancelled') NOT NULL DEFAULT 'active',
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_expense_date (expense_date)
) ENGINE=InnoDB;
```

قواعد:

- كل مبلغ `DECIMAL(18,4)` — ممنوع `FLOAT`/`DOUBLE`/`DECIMAL(14,2)`.
- `status` بدل الحذف (`active`/`cancelled`) — ممنوع hard delete.
- `created_by` + `created_at` لكل مستند.
- الأرقام المتسلسلة من `document_sequences` (`EXP-YYYY-NNNNNN`).
- كل جدول جديد = `models/<entity>Model.js` في نفس التغيير (الخطوة 2). ممنوع جدول من غير model.

### `database/migrations/YYYY-MM-DD_expenses.js`

مهم للداتابيز الشغالة. استخدم نفس نمط الترحيلات الموجودة (idempotent):

```js
require('dotenv').config();
const pool = require('../../config/db');

async function tableExists(name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`, [name]);
  return Number(row.c) > 0;
}

async function main() {
  if (await tableExists('expenses')) {
    console.log('expenses: موجود بالفعل');
    return;
  }
  await pool.query(`CREATE TABLE expenses ( ... ) ENGINE=InnoDB`);
  console.log('تم إنشاء expenses');
}

main()
  .then(() => pool.end())
  .catch(async (err) => { console.error(err); await pool.end(); process.exit(1); });
```

> الترحيل بيشتغل مرتين من غير مشاكل، وبيكمّل البيانات القديمة لو فيه أعمدة جديدة.

## 2. الـ Model — SQL فقط

`models/expenseModel.js`

```js
/**
 * مصروفات نقدية: قراءة وكتابة SQL فقط.
 * أي حساب أو تحقق من الرصيد بيتعمل في services/expenseService.js
 */
const { db } = require('./base');

const LIST_SQL = `SELECT e.*, t.name AS treasury_name, u.name AS created_by_name
  FROM expenses e
  JOIN treasuries t ON t.id = e.treasury_id
  LEFT JOIN users u ON u.id = e.created_by`;

async function list({ treasuryId = null } = {}, conn) {
  if (treasuryId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE e.treasury_id = ? ORDER BY e.id DESC`, [treasuryId]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY e.id DESC`);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE e.id = ?`, [id]);
  return rows[0] || null;
}

/** الخزنة مع قفل الصف — بيتنادى جوه transaction فقط */
async function findTreasuryForUpdate(treasuryId, conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, balance FROM treasuries WHERE id = ? FOR UPDATE', [treasuryId]
  );
  return rows[0] || null;
}

async function insert({ expenseNo, treasuryId, category, amount, notes, userId }, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO expenses (expense_no, treasury_id, category, amount, expense_date, notes, created_by)
     VALUES (?,?,?,?,CURDATE(),?,?)`,
    [expenseNo, treasuryId, category, amount, notes || null, userId || null]
  );
  return result.insertId;
}

module.exports = { list, findDetail, findTreasuryForUpdate, insert };
```

ممنوع هنا: `req`, `res`, `res.render`, حساب رصيد، رسالة نجاح، `flash`.

## 3. الـ Service — منطق + transaction

`services/expenseService.js`

```js
/**
 * تسجيل مصروف: خروج نقدي من خزنة + مستند، في transaction واحدة.
 */
const pool = require('../config/db');
const money = require('./money');
const treasury = require('./treasuryService');
const { nextNumber } = require('./numbering');
const expenseModel = require('../models/expenseModel');
const treasuryModel = require('../models/treasuryModel');

async function create({ userId, treasuryId, category, amount, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const box = await expenseModel.findTreasuryForUpdate(treasuryId, conn);
    if (!box) throw new Error('الخزنة غير موجودة');

    const total = money.round(amount || '0', 4);
    if (!money.gt(total, 0)) throw new Error('المبلغ لازم يكون أكبر من صفر');

    const expenseNo = await nextNumber(conn, 'EXP');
    const expenseId = await expenseModel.insert(
      { expenseNo, treasuryId, category, amount: total, notes, userId },
      conn
    );

    // الخزنة والـ Ledger في نفس الـ transaction
    await treasury.applyTransaction(conn, {
      fromTreasuryId: treasuryId,
      amount: total,
      type: 'expense',
      refTable: 'expenses',
      refId: expenseId,
      description: `مصروف ${expenseNo}`,
      createdBy: userId,
    });

    await conn.commit();
    return { expenseNo, expenseId };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function formData(user) {
  const treasuries = user.role === 'rep'
    ? await treasuryModel.list({ repId: user.repId })
    : await treasuryModel.list();
  return { treasuries };
}

async function detail(id) {
  const doc = await expenseModel.findDetail(id);
  return doc ? { doc } : null;
}

module.exports = { create, formData, detail };
```

- `nextNumber(conn, 'EXP')` بيولّد `EXP-2026-000001`.
- `treasury.applyTransaction` بتتحقق من كفاية الرصيد وبتكتب الرصيد + الـ Ledger.
- لو أي خطوة رمت خطأ، الـ `catch` بيعمل rollback وكل حاجة بترجع.

## 4. الـ Route — HTTP فقط

`routes/expenses.js`

```js
const express = require('express');
const router = express.Router();
const expenseModel = require('../models/expenseModel');
const expenseService = require('../services/expenseService');
const { requireLogin, requireRole } = require('../middleware/auth');

const VIEW_ROLES = ['admin', 'accountant', 'sales_manager', 'rep'];

// القراءة البسيطة ممكن من الـ model مباشرة
router.get('/expenses', requireLogin, requireRole(...VIEW_ROLES), async (req, res) => {
  const user = req.session.user;
  const rows = await expenseModel.list({
    // المندوب يشوف خزنته بس (treasuryId جاي من الجلسة)
    treasuryId: user.role === 'rep' ? user.treasuryId : null,
  });
  res.render('expenses/list', { pageTitle: 'المصروفات', active: 'expenses', rows });
});

router.get('/expenses/new', requireLogin, requireRole(...VIEW_ROLES), async (req, res) => {
  const form = await expenseService.formData(req.session.user);
  res.render('expenses/new', { pageTitle: 'مصروف جديد', active: 'expenses', ...form });
});

router.post('/expenses', requireLogin, requireRole(...VIEW_ROLES), async (req, res) => {
  try {
    const { expenseNo } = await expenseService.create({
      userId: req.session.user.id,
      treasuryId: req.body.treasury_id,
      category: req.body.category,
      amount: req.body.amount,
      notes: req.body.notes,
    });
    req.flash('success', `تم تسجيل المصروف ${expenseNo}`);
    res.redirect('/expenses');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/expenses/new');
  }
});

router.get('/expenses/:id', requireLogin, requireRole(...VIEW_ROLES), async (req, res) => {
  const data = await expenseService.detail(req.params.id);
  if (!data) return res.redirect('/expenses');
  res.render('expenses/view', {
    pageTitle: 'مصروف ' + data.doc.expense_no,
    active: 'expenses',
    ...data,
  });
});

module.exports = router;
```

ملاحظات:

- مفيش SQL ولا `getConnection` هنا.
- `req.session.user` فيه `{ id, role, repId, name }`.
- أي فشل → `flash('error')` + redirect، مش 500.

## 5. الـ Views

`views/expenses/list.ejs` (نفس نمط `views/visits/list.ejs`):

```ejs
<%- include('../layout/header') %>
<div class="d-flex justify-content-end mb-3">
  <a href="/expenses/new" class="btn btn-brand px-3"><i class="fa-solid fa-plus ms-1"></i> مصروف جديد</a>
</div>
<div class="card-x">
  <div class="table-responsive">
  <table class="table table-x mb-0">
    <thead><tr><th>الرقم</th><th>الخزنة</th><th>النوع</th><th>المبلغ</th><th>التاريخ</th><th></th></tr></thead>
    <tbody>
      <% if (rows.length === 0) { %>
        <tr><td colspan="6" class="text-center text-muted py-4">لا توجد مصروفات</td></tr>
      <% } %>
      <% rows.forEach(e => { %>
      <tr>
        <td class="num"><%= e.expense_no %></td>
        <td><%= e.treasury_name %></td>
        <td><%= e.category %></td>
        <td class="num fw-bold"><%= Number(e.amount).toLocaleString('en-US', { maximumFractionDigits: 2 }) %> ج.م</td>
        <td class="num"><%= e.expense_date %></td>
        <td><a href="/expenses/<%= e.id %>" class="btn btn-sm btn-brand-outline">عرض</a></td>
      </tr>
      <% }) %>
    </tbody>
  </table>
  </div>
</div>
<%- include('../layout/footer') %>
```

`views/expenses/new.ejs`:

```ejs
<%- include('../layout/header') %>
<div class="card-x" style="max-width:640px;">
  <h5>مصروف جديد</h5>
  <form method="POST" action="/expenses">
    <div class="mb-3">
      <label class="form-label">الخزنة</label>
      <select name="treasury_id" class="form-select" required>
        <% treasuries.forEach(t => { %>
          <option value="<%= t.id %>"><%= t.name %> — <%= Number(t.balance).toLocaleString('en-US') %></option>
        <% }) %>
      </select>
    </div>
    <div class="mb-3">
      <label class="form-label">نوع المصروف</label>
      <input type="text" name="category" class="form-control" required maxlength="100">
    </div>
    <div class="mb-3">
      <label class="form-label">المبلغ</label>
      <input type="number" name="amount" class="form-control num" min="0.01" step="0.01" required>
    </div>
    <div class="mb-3">
      <label class="form-label">ملاحظات</label>
      <input type="text" name="notes" class="form-control" maxlength="255">
    </div>
    <button class="btn btn-brand px-4">حفظ</button>
    <a href="/expenses" class="btn btn-outline-secondary px-4">إلغاء</a>
  </form>
</div>
<%- include('../layout/footer') %>
```

## 6. الربط

`server.js` — قبل الـ 404 handler:

```js
app.use(require('./routes/expenses'));
```

`views/layout/header.ejs` — جوه منيو الدور المناسب:

```ejs
<a href="/expenses" class="<%= active==='expenses'?'active':'' %>"><i class="fa-solid fa-receipt"></i> المصروفات</a>
```

`scripts/check-pages.js`:

```js
'/expenses', '/expenses/new',
```

## 7. فحص التدفق المالي (اختياري لكن مستحسن)

لو الموديول بيلمس فلوس أو مخزون، ضيف `scripts/smoke-test-<name>.js` على نمط
`scripts/smoke-test-visits.js`:

```js
const mysql = require('mysql2/promise');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
// login → post → assert على الداتابيز (رصيد الخزنة + treasury_transactions)
```

وتأكد من:

- الرصيد قبل/بعد = المبلغ بالظبط.
- حركة `treasury_transactions` بالنوع الصح و`reference_table/reference_id`.
- المحاولة الفاشلة مابتسيبش أي أثر (rollback).
- نفس الطلب مرتين مابيعملش مستندين (idempotency لو مطلوب).

## 8. تشيك ليست النهاية

- [ ] `npm test` بيعدي.
- [ ] مفيش SQL في `routes/` ولا `services/`.
- [ ] كل كتابة جوه transaction و`release()` في `finally`.
- [ ] المبالغ `DECIMAL(18,4)` و`money.js`.
- [ ] `requireRole` على كل راوت + تحقق ملكية المندوب.
- [ ] `active` مطابق للينك في الـ header.
- [ ] `check-pages.js` فيه الصفحات الجديدة.
- [ ] migration idempotent + schema محدّث.
- [ ] smoke tests كلها PASS بنفس أرقام الـ baseline.
