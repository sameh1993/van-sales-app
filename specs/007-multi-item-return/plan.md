# Implementation Plan: مرتجع العميل بأكتر من صنف

**Branch**: `007-multi-item-return` | **Date**: 2026-12-17 | **Spec**: [spec.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/spec.md)

**Input**: Feature specification from `specs/007-multi-item-return/spec.md`

## Summary

تنفيذ متطلبات ميزة "مرتجع العميل بأكتر من صنف" (قسم 1.13.1 من PROJECT_CONTEXT.md): السماح للمندوب بتسجيل مرتجع عميل يحتوي على عدة أصناف من نفس الفاتورة الأصلية في إشعار مرتجع واحد، مع التحقق من الكمية المتاحة، السعر من snapshot الفاتورة، منع تكرار السطر، ومعاملة ذرية واحدة مع rolling back كامل عند الفشل.

---

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS) للخادم، EJS + Bootstrap 5 RTL للواجهة الإدارية SSR، Vue 3 + Quasar 2 لتطبيق المبيعات `/app`

**Primary Dependencies**: Express 4، `mysql2/promise`، `express-session`، `connect-flash`، `method-override`، `bcryptjs`، `express-validator` (مستخدم في مسارات API القائمة)

**Storage**: MySQL/MariaDB عبر pool في `config/db.js`؛ المبالغ `DECIMAL(18,4)` تُعامل كنصوص عبر `lib/money.js`؛ كل عمليات الكتابة متعددة الجداول داخل معاملة صريحة (`pool.getConnection` + `beginTransaction/commit/rollback`)

**Storage**: جداول `invoice_returns` و `invoice_return_items` موجودة أصلاً في `database/schema.sql` ولا تحتاج تغييرات schema. لا يحتاج ترحيل بيانات.

**Testing**: سكربتات Node/SQL القائمة: `npm test` / `node scripts/check-architecture.js`، `node scripts/check-pages.js`، `node scripts/reset-test-db.js`، وفحوص HTTP/سيناريوهات القبول على قاعدة اختبار مستقلة (`van_sales_test_multi_item_return`) ومنفذ بديل (`3100`) — بدون إضافة إطار اختبار

**Target Platform**: تطبيق ويب خادم Node.js + واجهة مكتبية SSR على المتصفح (متجاوبة مع الموبايل) + تطبيق ميداني `/app` يستهلك JSON API بنفس الجلسة

**Project Type**: تطبيق ويب من طبقتين: SSR EJS لواجهات المكتب (Finance/Warehouses/Administration) + Vue/Quasar لتطبيق المبيعات فقط

**Performance Goals**: استعلامات القوائم مقيدة بالنطاق ومحدودة الحجم؛ صفر استعلامات N+1؛ استخدام الفهارس القائمة؛ المعاملات قصيرة ومحصورة في الكتابات متعددة الجداول

**Constraints**: كل SQL في `models/` فقط؛ لا `repositories/`؛ لا تغيير على منطق البيع/المخزون/التسعير خارج ربط المرتجع بالفاتورة الأصلية؛ عدم حذف/تعديل المستندات المُرحَّلة؛ واجهة عربية RTL إلزامية؛ عدم لمس قاعدة الإنتاج `van_sales_system` في الاختبار

**Scale/Scope**: تعديل على `models/invoiceReturnModel.js`، `controllers/invoiceReturnsController.js`، `routes/invoiceReturns.js`، `routes/api/invoiceReturns.js`، `views/invoice_returns/`، `frontend/src/pages/` (إذا وجد)

---

## Constitution Check

**GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.**

- **I. MVC Layering & Single Source of Truth**: PASS — كل استعلامات SQL في `models/`؛ `routes/` و `controllers/` يعلنان/ينسقان فقط بلا SQL؛ العمليات متعددة الجداول تستخدم `pool.getConnection()` مع معاملة صريحة؛ لا طبقة `repositories/`.
- **II. Two-Tier UI (SSR Back-Office + Vue/Quasar Sales App)**: PASS — إدارة المرتجعات شاشة مكتبية في `views/invoice_returns/` بـ EJS + Bootstrap 5 RTL؛ شاشة `/app` في `frontend/` additive تستهلك نفس JSON API؛ لا تكرار واجهة.
- **III. Security by Default**: PASS — كل عملية محمية بـ `requireLogin` + كود صلاحية (`invoice_return.create` / `invoice_return.view` / `invoice_return.update`)، لا فحص أسماء أدوار؛ النطاق (`own` للمندوب، `all` / `team` للإدارة والمشرف) يُفرض داخل استعلامات الموديل؛ المدخلات تُفحص على الخادم؛ الاستعلامات معاملات والمخرجات مُهرَّبة افتراضيًا في EJS؛ CSRF مطبق على الطلبات المعدِّلة.
- **IV. Server-Side Validation on Every Form**: PASS — التحقق من صحة كل نموذج (فاتورة أصلية، أصناف، كميات، أسعار، حالات) يتم على الخادم داخل الكنترولر/الموديل قبل أي كتابة ويعيد رسائل عربية واضحة مع القيم القديمة؛ قيود HTML في الواجهة للراحة فقط.
- **V. File & Dependency Discipline**: PASS — لا حزم جديدة ولا تغييرات تقنية؛ إعادة استخدام الملفات القائمة؛ لا ملفات مؤقتة داخل المشروع.
- **VI. Performance & Data-Access Baselines**: PASS — لا N+1 (استعلامات JOIN/تجميع، و`Promise.all` للاستعلامات المستقلة)، فهارس للمفاتيح الأجنبية وعناصر التصفية/الترتيب، قوائم محدودة/قابلة للترقيم، معاملات قصيرة، وتحديد أعمدة مطلوبة دون `SELECT *` حيث ينطبق.
- **VII. Verification Before Completion**: PASS — التحقق على قاعدة اختبار منفصلة ومنفذ بديل عبر `npm test` و`check-pages.js` وفحوص SQL/HTTP للسيناريوهات المحاسبية (توازن القيود، عدم التكرار، ثبات `invoice_id`)؛ لا يُستخدم سيرفر المالك أو قاعدة الإنتاج؛ لا إطار اختبار جديد.
- **VIII. RTL-First Mobile UI**: PASS — جميع شاشات `views/invoice_returns/*` الجديدة/المعدلة عربية RTL ومتجاوبة للموبايل، وكل الأزرار والرسائل والأخطاء عربية، وتُفحص عبر `scripts/check-pages.js` ومراجعة يدوية على عرض الموبايل.

**إعادة التقييم بعد تصميم Phase 1**: لا تغييرات جديدة تكسر أي مبدأ؛ التصميم يحافظ على الفصل بين الطبقتين، وكل قواعد العمل والاستعلامات في `models/`، والتحقق من المتطلبات في `spec.md` مغطى في `data-model.md` و`contracts/` و`quickstart.md`.

---

## Project Structure

### Documentation (this feature)

```text
specs/007-multi-item-return/
├── spec.md              # المواصفات الوظيفية (موجودة)
├── plan.md              # هذا الملف (/speckit.plan)
├── research.md          # Phase 0: القرارات الفنية والبدائل (يُنCreate أدناه)
├── data-model.md        # Phase 1: الجداول والعلاقات وقواعد التحقق
├── quickstart.md        # Phase 1: دليل التجهيز والتحقق والسيناريوهات
└── contracts/           # Phase 1: عقود مسارات EJS و JSON API (إذا وجد)
```

### Source Code (repository root)

```text
models/
├── invoiceReturnModel.js   # تعديل: دعم متعدد الأصناف، معاملة ذرية، rolling back، حالات الدورة الحياتية
controllers/
├── invoiceReturnsController.js  # تعديل: دعم متعدد الأصناف، حالات الدورة الحياتية
routes/
├── invoiceReturns.js       # تعديل: مسارات EJS للدعم متعدد الأصناف
├── api/invoiceReturns.js   # تعديل: مسارات API للدعم متعدد الأصناف
views/
├── invoice_returns/        # تعديل: شاشات EJS عربية RTL للدعم متعدد الأصناف
frontend/
├── src/pages/              # (إذا وجد) شاشات Vue/Quasar للدعم متعدد الأصناف
```

---

## Phase 0: Outline & Research

### NEEDS CLARIFICATION unresolved

All user clarifications were resolved in spec.md (Session 2026-12-17):
- Q1: من يمكنه إنشاء وعرض وتعديل مرتجع العملاء؟ → مقتصر على المندوب الذي أنشأ الفاتورة (نطاق own)، الأدمن والمشرف عرض فقط
- Q2: حالات الدورة الحياتية للإشعار → ثلاث حالات: مسودة، نشط، ملغي. التعديل والإلغاء في "مسودة" فقط

No remaining NEEDS CLARIFICATION markers.

### Research Decisions (research.md)

The following decisions are documented in `research.md`:

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| استخدام جدول `invoice_return_items` الموجود أصلاً دون تغيير schema | الجدول يدعم تعدد السطور وقيد فريد على `invoice_item_id` | تغيير schema غير مطلوب |
| السعر من snapshot الفاتورة (`line_total ÷ qty`) | conform مع القسم 1.7 الذي يمنع السعر من النموذج | قبول سعر من النموذج (مرفوض - مخاطرة أمنية) |
| معاملة ذرية واحدة مع rolling back كامل | conform مع قواعد المحاسبة في AGENTS.md وقسم 1.7 | حفظ جزئي (مرفوض - يخالف عدم القابلية للتجزئة) |
| ثلاث حالات: مسودة، نشط، ملغي | conform مع Section 1.12.12 و1.7 | حالتان فقط (نشط/ملغي) - أقل مرونة |
| نطاق الصلاحية `own` للمندوب، `all`/`team` للإدارة والمشرف | conform مع constitution Principle III وSection 1.11 | نطاق `all` للجميع (مرفوض - مخاطرة أمنية) |

---

## Phase 1: Design & Contracts

### data-model.md

```markdown
# Data Model: مرتجع العميل بأكتر من صنف

**Feature**: `007-multi-item-return` | **Date**: 2026-12-17

## 1. Existing Tables (No Schema Changes Required)

### 1.1 `invoice_returns`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `return_no` | VARCHAR(30) | NOT NULL UNIQUE | رقم المرتجع (RET-YYYY-NNNNNN) |
| `invoice_id` | INT UNSIGNED | NOT NULL, FK → invoices(id) | الفاتورة الأصلية |
| `visit_id` | INT UNSIGNED | NULL, FK → visits(id) | الزيارة |
| `rep_id` | INT UNSIGNED | NOT NULL, FK → reps(id) | المندوب المنشئ |
| `customer_id` | INT UNSIGNED | NOT NULL, FK → customers(id) | العميل |
| `return_date` | DATE | NOT NULL | تاريخ المرتجع |
| `refund_type` | ENUM('cash','credit') | NOT NULL | كاش أو آجل conforme لنوع دفع الفاتورة |
| `treasury_id` | INT UNSIGNED | NULL, FK → treasuries(id) | خزنة المندوب (للكاش فقط) |
| `grand_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي المرتجع (مجموع السطور) |
| `tax_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي الضريبة |
| `status` | ENUM('draft','active','cancelled') | NOT NULL DEFAULT 'draft' | حالة الدورة الحياتية |
| `client_uuid` | CHAR(36) | NULL UNIQUE | معرف منع التكرار |
| `notes` | VARCHAR(255) | NULL | ملاحظات |
| `created_by` | INT UNSIGNED | NULL, FK → users(id) | منشئ المرتجع |
| `created_at` | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | |

**Business Rules:**
- `status` يبدأ بـ 'draft' عند الإنشاء، يتحول إلى 'active' بعد الترحيل، يمكن أن يكون 'cancelled' للإلغاء المنطقي.
- يمكن تعديل المرتجع فقط عندما `status = 'draft'` (حسب 1.12.12).
- بعد الترحيل إلى 'active'، لا يمكن تعديل أو إلغاء إلا بحركة عكسية.

### 1.2 `invoice_return_items`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `invoice_return_id` | INT UNSIGNED | NOT NULL, FK → invoice_returns(id) ON DELETE CASCADE | إشعار المرتجع |
| `invoice_item_id` | INT UNSIGNED | NULL, FK → invoice_items(id) | سطر الفاتورة الأصلية |
| `item_id` | INT UNSIGNED | NOT NULL, FK → items(id) | الصنف |
| `qty` | DECIMAL(12,2) | NOT NULL | الكمية المرتجعة |
| `unit_price` | DECIMAL(18,4) | NOT NULL | سعر الوحدة من snapshot الفاتورة (line_total ÷ qty) |
| `stock_qty` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | الكمية المرتجعة للمخزون بوحدة الأساس |
| `line_total` | DECIMAL(18,4) | NOT NULL | المجموع الصافي للسطر |
| `tax_rate` | DECIMAL(9,4) | NOT NULL DEFAULT 0 | معدل الضريبة |
| `tax_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي الضريبة للسطر |

**Constraints:**
- `UNIQUE (invoice_return_id, invoice_item_id)` — منع تكرار نفس سطر الفاتورة داخل المرتجع الواحد.
- `qty` يجب أن يكون ≤ (invoice_items.qty − already_returned) لسطر الفاتورة الأصلي.

### 1.3 Related Tables (Read-Only References)

- **`invoices`**: `rep_id` (لقطة المندوب البائع)، `payment_type` (كاش/آجل)، `status`، `grand_total`.
- **`invoice_items`**: `invoice_id`، `item_id`، `qty`، `line_total`، `unit_price`، `stock_qty`.
- **`warehouse_transactions`**: Ledger لكل حركة مخزون (esay `sale_return` للمرتجع).
- **`warehouse_current_stock`**: رصيد لحظي لكل مخزن (يُحدث عند المرتجع).
- **`treasury_transactions`**: Ledger لكل حركة خزنة (esay `sale_return_cash` للكاش).
- **`treasuries`**: `balance` رصيد لحظي للخزنة.
- **`customers`**: `balance` رصيد العميل (يُخصم للآجل).

## 2. Validation Rules

| Field | Rule |
|-------|------|
| `invoice_id` | يجب أن تكون الفاتورة أصلية (`status = 'active'`)، تابعة للمندوب المنشئ (`invoices.rep_id = repId`)، وتحتوي على أصناف قابلة للإرجاع. |
| `invoice_item_id` | يجب أن يشير إلى سطر موجود في نفس الفاتورة الأصلية، وغير مكرر داخل المرتجع. |
| `qty` | يجب أن يكون > 0 و ≤ (invoice_items.qty − already_returned) لسطر الفاتورة. |
| `unit_price` | يجب أن يساوي `line_total ÷ qty` من سطر الفاتورة الأصلية (snapshot)، لا يُقبل سعر من النموذج. |
| `refund_type` | يجب أن يساوي `invoices.payment_type` (كاش/آجل). |
| `status` | 'draft' = يمكن التعديل/الإلغاء؛ 'active' = نهائي، لا يمكن التعديل إلا بالعكس؛ 'cancelled' = إلغاء منطقي. |

## 3. State Transitions

```text
draft ──(save/add lines)──▶ draft
draft ──(post/commit)─────▶ active
active ──(reverse entry)──▶ cancelled (logical, with reverse movements)
draft ──(cancel)──────────▶ cancelled (logical, no financial movements)
```

---

## Contracts (SSR + JSON API)

No external contracts required. The feature uses internal EJS views and JSON API under `/api/invoice-returns` following existing project patterns (see `routes/invoiceReturns.js` and `routes/api/invoiceReturns.js` as reference).

---

## Quickstart Validation Guide

**Feature**: `007-multi-item-return` | **Date**: 2026-12-17

### Prerequisites

- Node.js 18+ و MySQL/MariaDB مع بيانات الاتصال في `.env` (بدون مشاركة أي أسرار).
- **ممنوع** استخدام قاعدة الإنتاج `van_sales_system` للاختبار أو الترحيل التجريبي. استخدم قاعدة اختبار مستقلة مثل `van_sales_test_multi_item_return` وبيانات اعتماد اختبار فقط.
- المنفذ الافتراضي للتطوير/الاختبار البديل: `3100` (لا تستخدم سيرفر المالك أو منفذه).
- جميع فحوص الصلاحيات والنطاق تُختبر بحسابات مختلفة (مندوب، أدمن، مشرف) وليس بحساب الأدمن فقط.

### Test Database Setup

```powershell
$env:DB_NAME = 'van_sales_test_multi_item_return'
$env:PORT = '3100'
node scripts/reset-test-db.js
```

### Validation Scenarios

Run the server:

```powershell
$env:DB_NAME = 'van_sales_test_multi_item_return'
$env:PORT = '3100'
npm start
```

In a second terminal:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3100'
node scripts/check-pages.js
```

**Expected:**
- Login as `admin` succeeds (seed data: `admin` / `123456`).
- Pages `/invoice-returns`, `/invoice-returns/new` work without `500` errors.
- Every page HTML contains `dir="rtl"` and `lang="ar"` and no raw English text visible to users.
- No `500` errors in server output.

### Acceptance Test Scenarios

**SC-001**: Create a multi-item return (3 items from same invoice):
1. Login as a rep user.
2. Open `/invoice-returns/new`.
3. Select an original invoice with multiple items.
4. Add 3 items with valid quantities.
5. Save.
6. **Expected**: One `invoice_returns` record with 3 `invoice_return_items` linked to the same original invoice.

**SC-002**: Reject quantity exceeding available:
1. Try to return qty > (qty − already_returned) for any invoice item.
2. **Expected**: System rejects the line with an Arabic error message, no part of the return is saved.

**SC-003**: Reject duplicate invoice item line:
1. Add the same `invoice_item_id` twice in the same return.
2. **Expected**: System rejects the duplicate line.

**SC-004**: Transaction atomicity on failure:
1. Create a return with one valid line and one invalid line (excess quantity).
2. **Expected**: Entire return is rolled back, no `invoice_returns`, no `invoice_return_items`, no `warehouse_transactions`, no `treasury_transactions`.

**SC-005**: Multi-item return updates stock and treasury correctly:
1. Create a return with 3 items.
2. **Expected**: `warehouse_current_stock` increases by returned quantities; `treasury_transactions` records `sale_return_cash` (cash) or `customers.balance` decreases (credit); totals match sum of lines.

**SC-006**: Excess quantity line rejects entire return:
1. Submit a return with one line exceeding available qty.
2. **Expected**: Entire return rejected, no stock/treasury movements.

---

## Re-evaluated Constitution Check (post-design)

- **I. MVC Layering & Single Source of Truth**: PASS — All SQL in `models/invoiceReturnModel.js`; routes and controllers contain zero SQL.
- **II. Two-Tier UI**: PASS — EJS views in `views/invoice_returns/`, Vue/Quasar in `frontend/src/pages/` additive; shared models and business rules.
- **III. Security by Default**: PASS — Permission codes (`invoice_return.*`), scope enforcement in model queries, server-side validation, parameterized queries.
- **IV. Server-Side Validation**: PASS — `express-validator` rules in `scripts/validators/`, Arabic messages, server-authoritative.
- **V. File & Dependency Discipline**: PASS — No new packages, no new folders, no temporary files.
- **VI. Performance & Data-Access Baselines**: PASS — No N+1, indexes on FKs, short transactions, no `SELECT *`.
- **VII. Verification Before Completion**: PASS — Verify on test database on alternate port, no 500s, no production database.
- **VIII. RTL-First Mobile UI**: PASS — All views RTL, Arabic labels, mobile-friendly.

**All gates passed. Ready for implementation phase.**
