# Research: مسار الزيارة وتعديل السجلات وتصنيفات الفاتورة

**Feature**: `005-visit-flow-edit-categories` | **Date**: 2026-12-16

## 1. Existing Implementation Audit (Avoid Rebuilding)

### 1.1 Draft Invoice Edit & Cancel in `/app`
- **Decision**: Reuse the already-implemented draft invoice endpoints and UI (`models/invoiceModel.js`: `findDraftForEdit`, `updateDraft`, `cancelDraft`; `routes/api/invoices.js`: `GET/PUT /api/invoices/:id`, `POST /api/invoices/:id/cancel`; `frontend/src/pages/InvoiceForm.vue` edit mode; `frontend/src/pages/VisitDetail.vue` edit/delete buttons).
- **Remaining Gap**: `InvoiceForm.vue` in create mode still redirects to `{ name: 'invoices' }` instead of `{ name: 'visit-detail', params: { id: state.visit_id } }`. Must be updated to redirect to `visit-detail`.

### 1.2 Single Open Visit Rule (`1.12.1`)
- **Decision**: `models/visitModel.js` already implements `findOpenByRep(repId, conn)` inside `ensureOpenVisit`. Do NOT duplicate this check.
- **Remaining Gaps**:
  1. Corrupted Arabic error strings in `models/visitModel.js` lines 251 & 255 (`???? ????? ...`) must be restored to clean Arabic UTF-8.
  2. `startScheduled` in `models/visitModel.js` must also call `findOpenByRep(repId, conn, visit.id)` before transitioning a `scheduled` visit to `open`.
  3. `frontend/src/pages/Visits.vue` should surface a «العودة للزيارة المفتوحة» action when the server returns `VISIT_ALREADY_OPEN` (409).

### 1.3 Post-Save Redirect in EJS & `/app`
- **Decision**:
  - In `controllers/invoicesController.js` (`create`) and `controllers/invoiceReturnsController.js` (`create`): when `visit_id` is present, redirect to `/visits/${visitId}` with `req.flash('success', ...)` instead of `/invoices` or `/invoice-returns`. On validation/business error, stay on the form (`req.flash('error', ...)`).
  - In `views/invoices/new.ejs` and `views/invoice_returns/new.ejs` (and collection form if applicable): add an «إلغاء» link/button pointing to `/visits/<%= visit_id %>` when opened from a visit.
  - In `/app` (`InvoiceForm.vue`): redirect to `{ name: 'visit-detail', params: { id: state.visit_id } }` after create and edit. (`VisitDetail.vue` already handles collection & return dialogs inline and reloads the visit detail).

### 1.4 Editing Posted vs Draft Records (`1.12.3` & `1.12.12`)
- **Decision**:
  - **Draft records** (`status = 'draft'` in an `open` visit): update in place inside a DB transaction, recalculate totals/allocations, and log to `audit_log`.
  - **Posted records** (`status = 'active'` in an `open` visit — e.g., if a record was posted early or pre-visit-posting): inside a single `pool.getConnection()` transaction, reverse the old operational & accounting effects (stock, treasury, customer balance, `journal_entries` via `accountingModel.reverseEntry`), mark/update or supersede cleanly without `DELETE` on ledger rows, apply the new operational & accounting effects, and record in `audit_log`.
  - **Closed visits** (`status IN ('completed', 'cancelled')`): hide edit buttons in UI and reject on server (`400`/`403` Arabic error).
  - **Editable fields**: Operational fields only (items/qty/payment_type for invoices; amount/allocations/notes for collections; items/qty/notes for returns). Customer, visit, and document number remain locked.

### 1.5 Item Categories (`1.12.12`)
- **Decision**:
  - Add `item_categories` table (`id`, `name`, `sort_order`, `is_active`, `created_at`) and nullable `items.category_id` FK (`ON DELETE SET NULL`).
  - Admin CRUD via `routes/simpleModules.js` (`genericCrud`) for `/item-categories` (using `warehouse.manage` permission) and add `category_id` select field to `items` `genericCrud` via `models/lookupModel.js`.
  - Idempotent migration script `database/migrations/2026-12-16_item_categories.js` + `database/schema.sql` + `database/seed.sql`.
  - `/api/invoices/meta` returns `categories` (active, ordered by `sort_order, name`) and `category_id` on each custody item.
  - `InvoiceForm.vue` renders an RTL horizontally-scrollable button/chip row (`overflow-x: auto; flex-wrap: nowrap`) above the items list with «الكل» first, active categories, and optional «غير مصنّف» when uncategorized items exist. Display-only filter; never clears `qty` state or affects `/api/invoices/preview`.
