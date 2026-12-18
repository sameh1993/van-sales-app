# Quickstart & Validation Guide: مرتجع العميل بأكتر من صنف

**Feature**: `007-multi-item-return` | **Date**: 2026-12-17

## 1. Prerequisites

- Node.js 18+ و MySQL/MariaDB مع بيانات الاتصال في `.env` (بدون مشاركة أي أسرار).
- **ممنوع** استخدام قاعدة الإنتاج `van_sales_system` للاختبار أو الترحيل التجريبي. استخدم قاعدة اختبار مستقلة مثل `van_sales_test_multi_item_return` وبيانات اعتماد اختبار فقط.
- المنفذ الافتراضي للتطوير/الاختبار البديل: `3100` (لا تستخدم سيرفر المالك أو منفذه).
- جميع فحوص الصلاحيات والنطاق تُختبر بحسابات مختلفة (مندوب، أدمن، مشرف) وليس بحساب الأدمن فقط.
- لا توجد ترحيلات schema مطلوبة لهذا الميزة (جميع الجداول موجودة أصلاً).

## 2. Test Database Setup and Server Run

```powershell
$env:DB_NAME = 'van_sales_test_multi_item_return'
$env:PORT = '3100'
node scripts/reset-test-db.js
```

In a second terminal:

```powershell
$env:DB_NAME = 'van_sales_test_multi_item_return'
$env:PORT = '3100'
npm start
```

In a third terminal:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3100'
node scripts/check-pages.js
```

**Expected:**
- Login as `admin` succeeds (seed data: `admin` / `123456`).
- Pages `/invoice-returns`, `/invoice-returns/new` work without `500` errors.
- Every page HTML contains `dir="rtl"` and `lang="ar"` and no raw English text visible to users.
- No `500` errors in server output.

## 3. Acceptance Test Scenarios

Run these scenarios manually in the browser or via HTTP requests with a session and CSRF token.

### SC-001: Create a multi-item return (3 items from same invoice)

1. Login as a rep user (e.g., `sayed.rep` / `123456`).
2. Open `/invoice-returns/new`.
3. Select an original invoice (`INV-...`) that has multiple items and `payment_type = 'cash'` or `'credit'`.
4. Add 3 items with valid quantities (each ≤ available qty).
5. Save.
6. **Expected**: One `invoice_returns` record is created with `return_no` like `RET-YYYY-NNNNNN`, linked to the original `invoice_id`. Three `invoice_return_items` records are created, each linked to the same `invoice_return_id` and different `invoice_item_id`. `grand_total` equals sum of line totals.

### SC-002: Reject quantity exceeding available

1. On the return form, try to return a quantity greater than (`invoice_items.qty` − `already_returned`) for any invoice item line.
2. **Expected**: System rejects the line with an Arabic error message (e.g., "الكمية تتجاوز المتاح"). No part of the return is saved — no `invoice_returns`, no `invoice_return_items`, no `warehouse_transactions`, no `treasury_transactions`.

### SC-003: Reject duplicate invoice item line

1. Add the same `invoice_item_id` twice in the same return form.
2. **Expected**: System rejects the duplicate line with an Arabic error message. The return is not saved.

### SC-004: Transaction atomicity on failure

1. Create a return with one valid line and one invalid line (excess quantity).
2. Submit.
3. **Expected**: Entire return is rolled back. Database shows no new `invoice_returns`, no new `invoice_return_items`, no new `warehouse_transactions`, no new `treasury_transactions`. Error message is displayed in Arabic.

### SC-005: Multi-item return updates stock and treasury correctly

1. Create a return with 3 items from a cash invoice.
2. **Expected**:
   - `warehouse_current_stock` for the rep's warehouse increases by the returned quantities for each item.
   - `treasury_transactions` records a `sale_return_cash` movement out of the rep's treasury for the total refund amount.
   - `invoices.grand_total` for the original invoice is unchanged (returns are separate from invoices per section 1.7).
   - If `payment_type = 'credit'`, `customers.balance` decreases by the total refund amount instead of treasury movement.

### SC-006: Excess quantity line rejects entire return

1. Submit a return where one line has quantity exceeding available qty.
2. **Expected**: Entire return rejected. No stock movement, no treasury movement, no `invoice_returns` record. Arabic error message displayed.

### SC-007: Scope enforcement — rep cannot modify another rep's return

1. Rep A creates a return (draft status).
2. Login as Rep B (different user).
3. Try to access `/invoice-returns/:id/edit` for Rep A's return.
4. **Expected**: System rejects with Arabic error message (403 FORBIDDEN). Rep B can only see and modify their own returns.

### SC-008: Admin/supervisor view all returns (read-only)

1. Login as admin or supervisor.
2. Open `/invoice-returns` list page.
3. **Expected**: All returns from all reps are visible. Admin/supervisor cannot edit or delete returns created by other reps (edit forms return 403 or are hidden).

### SC-009: Return lifecycle states

1. Create a return — status is `draft`.
2. Edit the draft return — allowed.
3. Post the return — status becomes `active`.
4. Try to edit the active return — rejected (Arabic error).
5. Cancel a draft return — status becomes `cancelled`, no financial movements.
6. Try to cancel an active return — rejected (must use reverse entry instead).

## 4. Architecture Verification

```powershell
npm test
node scripts/check-architecture.js
```

**Expected:** Architecture guard passes — zero SQL outside `models/`.

## 5. RTL / Mobile Verification

Open `/invoice-returns/new` on a mobile viewport (≤390px):
- RTL layout with `dir="rtl"` and `lang="ar"`.
- All labels, buttons, messages, errors in Arabic.
- Table scrolls horizontally on small screens.
- Form fields are touch-friendly.

## 6. Final Checklist

- [ ] `npm test` passes (architecture guard).
- [ ] `scripts/check-pages.js` passes on `/invoice-returns` pages.
- [ ] Multi-item return creates one `invoice_returns` with multiple `invoice_return_items`.
- [ ] Quantity validation rejects excess qty.
- [ ] Duplicate line prevention works.
- [ ] Transaction rollback on failure — no partial saves.
- [ ] Stock and treasury/customer balance updated correctly.
- [ ] Scope enforcement: rep sees own returns only; admin/supervisor view all (read-only).
- [ ] Return lifecycle: draft → active → (reverse entry only).
- [ ] All UI text Arabic, RTL, mobile-friendly.
