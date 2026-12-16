# Contracts: API & SSR Routes

**Feature**: `005-visit-flow-edit-categories` | **Date**: 2026-12-16

## 1. JSON API (`/api/*` for `/app` Vue/Quasar)

### 1.1 Invoices (`/api/invoices`)
- `GET /api/invoices/meta` *(extended)*:
  - Adds `categories`: `[{ id, name, sort_order }]` (only `is_active = 1`, ordered by `sort_order ASC, name ASC`).
  - Adds `category_id` (number or `null`) on each item in `custody`.
- `GET /api/invoices/:id` *(already implemented for draft)*: returns editable invoice data (`draft` or `active` inside an `open` visit).
- `PUT /api/invoices/:id` *(already implemented for draft; extend for `active` in `open` visit)*:
  - Body: `{ customer_id, visit_id, payment_type, items: [{ item_id, qty }] }`.
  - Rejects with `400`/`403` Arabic message if `visit.status !== 'open'`.
  - If `status === 'active'`: reverses old stock/treasury/customer-balance/journal entry and posts new entry in one DB transaction + writes `audit_log`.
- `POST /api/invoices/:id/cancel` *(already implemented for draft)*.

### 1.2 Visits, Collections & Returns (`/api/visits`)
- `POST /api/visits` & `POST /api/visits/:id/start`:
  - Enforce single open visit per rep (`409` `VISIT_ALREADY_OPEN` with clean Arabic message and `openVisitId` / `visit_no` so UI can offer «العودة للزيارة المفتوحة»).
- `PUT /api/visits/:id/collections/:collectionId` *(new)*:
  - Auth: `can('visit.create')`, rep owns visit, `visit.status === 'open'`.
  - Body: `{ amount, allocations: [{ invoice_id, amount }], notes }`.
  - Updates draft collection (or reverses + reposts active collection) in one DB transaction + writes `audit_log`.
- `PUT /api/visits/:id/returns/:returnId` *(new)*:
  - Auth: `can('visit.create')`, rep owns visit, `visit.status === 'open'`.
  - Body: `{ items: [{ invoice_item_id, qty }], notes }`.
  - Updates draft return (or reverses + reposts active return) in one DB transaction + writes `audit_log`.
- `GET /api/visits/:id` *(existing)*:
  - Ensures `receipts` include `allocations` lines and `returns` include `lines` so `VisitDetail.vue` can pre-fill edit dialogs without extra round-trips.

## 2. SSR Back-Office & Legacy Flows (EJS)

### 2.1 Post-Save & Cancel Redirects
- `POST /invoices` (`controllers/invoicesController.js`): if `visit_id` is provided, `res.redirect('/visits/' + visitId)` on success with `req.flash('success', ...)`; on error, `req.flash('error', ...)` and stay on `/invoices/new`.
- `POST /invoice-returns` (`controllers/invoiceReturnsController.js`): if `visit_id` is provided, `res.redirect('/visits/' + visitId)` on success with `req.flash('success', ...)`; on error, stay on `/invoice-returns/new`.
- `POST /visits/:id/collections` (`routes/collections.js`): redirect to `/visits/:id` on success; stay on form on error.
- Cancel buttons in EJS forms (`views/invoices/new.ejs`, `views/invoice_returns/new.ejs`): link to `/visits/<%= visit_id %>` when `visit_id` is present.

### 2.2 Item Categories Admin (EJS)
- `GET/POST /item-categories` (`routes/simpleModules.js` `genericCrud`, `permission: 'warehouse.manage'`):
  - Fields: `name` (text, required), `sort_order` (number, default 0), `is_active` (checkbox/select, default 1).
- `GET/POST /items` (`routes/simpleModules.js` `genericCrud`):
  - Adds `category_id` (`select`, `lookup: 'activeCategories'`, optional/nullable).
