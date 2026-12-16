# Quickstart & Validation Guide: مسار الزيارة وتعديل السجلات وتصنيفات الفاتورة

**Feature**: `005-visit-flow-edit-categories` | **Date**: 2026-12-16

## Prerequisites

1. Run the idempotent migration on the target database:
   ```bash
   node database/migrations/2026-12-16_item_categories.js
   ```
   *(For production, set `ALLOW_PRODUCTION_MIGRATION=1` after backup).*
2. Build the Vue/Quasar sales app:
   ```bash
   npm run app:build
   ```

## Automated Verification Commands

1. **Architecture check** (ensures zero SQL outside `models/`):
   ```bash
   npm run check:architecture
   ```
2. **Schema drift check** (verifies `schema.sql` matches migrations):
   ```bash
   node scripts/schema-drift.js
   ```
3. **Pages RTL & Arabic check** (`1.12.2` + `1.12.12`):
   ```bash
   node scripts/check-pages.js
   ```
4. **Visits end-to-end smoke test** (covers acceptance criteria أ–د from `1.12.12`):
   ```bash
   node scripts/smoke-test-visits.js
   ```

## Manual Acceptance Scenarios (1.12.12 أ–د)

- **(أ) Post-save redirect**: Create/edit an invoice, collection, or return from an open visit in `/app` (and EJS); verify automatic redirect to `/visits/:id` with Arabic success message, and staying on the form on validation failure.
- **(ب) Edit button & lock**: Verify «تعديل» appears on invoices, collections, and returns while the visit is `open`, pre-fills the form, logs to `audit_log`, disappears after visit close, and server rejects `PUT` requests on closed visits.
- **(ج) Item categories**: Create active/inactive categories in `/item-categories`, link items in `/items`, open `/app/invoices/new`, verify button count = active categories + «الكل» (+ «غير مصنّف» if applicable), verify filtering hides other categories' items without clearing entered quantities or altering server totals.
- **(د) Single open visit**: With an open visit for Customer A, attempt to open or start a visit for Customer B; verify server returns `409` with Arabic message and UI offers «العودة للزيارة المفتوحة».
