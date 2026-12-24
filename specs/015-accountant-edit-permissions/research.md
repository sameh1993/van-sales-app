# Phase 0 Research: accountant edit permissions for invoices, returns, collections

**Feature**: `015-accountant-edit-permissions` | **Date**: 2026-12-24

## Unknowns Resolved

### 1. Permission codes — separate from existing `invoice_return.update`

**Decision**: Use three new, separate permission codes: `invoice.edit`, `invoice_return.edit`, `collection.edit`

**Rationale**: The existing `invoice_return.update` permission code is referenced by `routes/invoiceReturns.js` and `controllers/invoiceReturnsController.js` for draft-editing within open visits. The new accountant edit permissions must be independent so that:
- Rep draft editing inside open visits remains unchanged (still uses `invoice_return.update`)
- Accountants get new posted-document edit flow using the new codes
- No role automatically receives the new permissions; admin grants them through role management

**Alternatives considered**:
- Reusing `invoice_return.update` — rejected: would alter rep draft editing behavior and conflate two different edit flows (draft-in-visit vs posted-document)
- Adding suffixes like `invoice_return.update.posted` — rejected: unnecessarily complex; separate codes are cleaner and consistent with existing pattern (e.g., `invoice.create`, `invoice.view` are separate)

### 2. No default grants to any role

**Decision**: Zero default grants. The admin must explicitly grant each permission to desired roles through the roles form.

**Rationale**: Per the spec clarifications and constitution Principle III ("Permissions come from roles only: a user's effective permissions are the union of the permissions of the roles assigned to them. Per-user extra permissions are forbidden"). The seed.sql admin grant uses `CROSS JOIN permissions`, so new permissions must NOT be seeded before that block or they'd auto-grant admin.

**Alternatives considered**:
- Auto-grant to "proposed accountant role" — rejected: violates spec clarification "without default grant to any role"; also violates constitution Principle III
- Seed with `is_active=0` — rejected: would require application-level activation; simpler to not seed and let admin grant via UI

### 3. Posted-document edit flow separate from visit-scoped draft edit

**Decision**: New model methods `updatePosted` on `invoiceModel`, `invoiceReturnModel`, and `collectionModel` — separate from existing `updateDraft`/`updateInVisit` methods.

**Rationale**: 
- `updateDraft`/`updateInVisit` are scoped to draft documents within open visits; they have existing guards (day open check, no returns/receipts restrictions)
- Posted-document edit must: reject closed day, reject closed period, reverse/repost in one transaction, server-reprice/tax, check negative stock/treasury balance, record audit reason
- Keeping them separate prevents logic leakage and maintains backward compatibility

**Alternatives considered**:
- Extending `updateInVisit` with a flag — rejected: would mix two different semantic flows; better to have separate methods for clarity and testing
- Single generic "edit" method with mode parameter — rejected: reduces clarity; the two edit flows (draft-in-visit vs posted-document) have different validation and reversal logic

### 4. Reversal/repost in one transaction with idempotency

**Decision**: Use existing transaction pattern (`pool.getConnection()`, `beginTransaction`, operations, `commit`/`rollback`). Idempotency checked via:
- `audit_log` before_data/after_data snapshots
- `journal_entries.UQ KEY uq_journal_source (source_type, source_id, event_type)` — duplicate detection in `accountingModel.postEntry`
- Before re-posting, check if a reversal for this source already exists with the same data

**Rationale**: The project already uses transactions for all multi-table writes (invoice cancel, return cancel, collection update). The idempotency check in `postEntry` prevents double-journaling. For the edit flow, we'll record the reversal and new posting within one transaction.

**Alternatives considered**:
- Separate transactions for reverse and post — rejected: if second fails, data is inconsistent; one transaction ensures all-or-nothing
- No idempotency check — rejected: retries from network issues or button double-click could duplicate entries

### 5. Closed-day and closed-period rejection

**Decision**: 
- Closed-day: call `dayCloseModel.assertDayOpen({ repId, date, conn })` at start of every edit posted method — rejects if day is closed
- Closed-period: call `accountingModel.getOpenPeriod(conn, date)` at start — rejects if accounting period is closed

**Rationale**: Per spec FR-007 and FR-008: "system must reject any modification if the day is closed" and "must reject if the accounting period is closed". The existing `dayCloseModel.assertDayOpen` and `accountingModel.getOpenPeriod` are already implemented and used in other flows (invoice cancel, return cancel, invoice creation).

**Alternatives considered**:
- Check only day closed, not period — rejected: spec FR-008 explicitly requires period check
- Check only period, not day — rejected: spec FR-007 explicitly requires day check

### 6. Audit reasons and before/after snapshots

**Decision**: 
- Mandatory `reason` field in edit request; if missing, reject entirely
- Record in `audit_log`: `action` = e.g. `invoice_edited`, `invoice_return_edited`, `collection_edited`; `before_data` = snapshot of document state before edit; `after_data` = snapshot after recomputation
- Use existing `auditModel.record(conn, { actorUserId, action, entityType, entityId, before, after })`

**Rationale**: Spec FR-005 requires: "requires a mandatory reason for the edit, and records in audit: executor, time, reason, before/after values, reverse/new journal reference". The `audit_log` table already has `before_data` and `after_data` JSON columns used by existing flows (invoice cancel, return cancel, role save/copy).

**Alternatives considered**:
- Store reason only in application layer, not in audit_log — rejected: spec requires audit trail; existing pattern stores it in `audit_log`
- Optional reason — rejected: spec FR-005 makes it mandatory; also helps prevent accidental edits without documentation

### 7. Server-side repricing/tax/promotions/COGS

**Decision**: All prices, taxes, promotions, and COGS recomputed server-side from:
- Customer's price list (`customers.price_list_id` → `item_prices`)
- Active promotion with effective dates (`pricingModel.resolvePromotion`)
- Tax rates from config with effective dates (`taxModel.getItemRate`)
- Purchase cost method, not selling price (spec FR-010, rule 18)

**Rationale**: Spec FR-010 explicitly: "Do not trust any amounts or prices sent from the UI. Prices taken from customer price lists, tax from settings with effective dates, discount as contra-revenue, COGS from purchase cost method." The existing `invoiceModel.prepareInvoice` and `invoiceReturnModel.updateInVisit` already server-reprice; the new `updatePosted` methods will reuse the same pattern.

**Alternatives considered**:
- Trust `unit_price` from request body — rejected: violates spec FR-010 rule 15 and rule 18 (cost from purchase method, not selling price)
- Client-side price validation only — rejected: spec mandates server-side; client is convenience only

### 8. Stock and treasury balance checks

**Decision**: Before accepting the edit:
- Check negative stock: for each invoice item, `warehouse_current_stock.qty` must remain >= 0 after reversal/repost
- Check negative treasury balance: for cash invoices, treasury balance must remain >= 0 after reversal/repost
- These checks use the same `stockModel.applyMove` and `treasureModel.applyTransaction` functions already used in posting flows

**Rationale**: Spec FR-009 and FR-010: "must reject if stock or treasury would become negative". The existing `invoiceModel.cancel` and `invoiceReturnModel.cancel` already have similar checks via `stockModel.applyMove` and `treasuryModel.applyTransaction`; the new methods will reuse the same pattern.

**Alternatives considered**:
- Skip checks for "small" edits — rejected: spec requires checking; a small edit could still cause negative balance
- Deferred checks — rejected: must be within the same transaction for atomicity

### 9. Arabic RTL UI for edit screens

**Decision**: Edit screens (views) use existing Bootstrap 5 RTL patterns consistent with existing views. The roles form already renders all active permission catalog rows automatically. Any new fields (reason, before/after notices) are Arabic RTL.

**Rationale**: Per constitution Principle VIII and II: new/modified screens must be fully Arabic RTL. The existing `views/invoice_returns/edit.ejs` already uses RTL Arabic Bootstrap. Any additions follow the same pattern.

**Alternatives considered**:
- Add English labels with Arabic translation later — rejected: constitution requires Arabic from the start
- Use separate Arabic locale files — rejected: existing views use inline Arabic; consistent to follow same pattern

### 10. Seed/migration — new permission codes without auto-granting admin

**Decision**: 
- Migration script adds three new permission rows to `permissions` table: (`invoice.edit`, `sales`), (`invoice_return.edit`, `sales`), (`collection.edit`, `sales`) with descriptions
- Seed.sql: insert permission codes **before** the `CROSS JOIN` admin block, or exclude them from seed entirely and let admin grant via UI
- The `role_permissions` table for these new codes is only populated when admin grants them via the roles form

**Rationale**: The seed.sql has this pattern (lines 42-87):
```sql
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p  -- admin gets ALL permissions
```
If we insert new permissions before this block, admin would auto-get them. Solution: either:
(a) Insert permissions after the admin CROSS JOIN block, or
(b) Insert them but do NOT grant to any role in seed; admin grants later via UI

**Alternatives considered**:
- Insert permissions and also grant to admin in seed — rejected: violates "no default grant to any role" clarification
- Use a separate seed file for accountant permissions — rejected: project doesn't use separate seed files; better to handle in migration + UI

## Research Summary

All NEEDS CLARIFICATION items resolved. No unresolved unknowns. All decisions derived from:
- `PROJECT_CONTEXT.md` sections 1.9, 1.10, 1.11, 1.13.9
- Feature specs 007, 013
- Constitution `.specify/memory/constitution.md` (Principles I-VIII)
- Existing code analysis of models/, routes/, controllers/, database/seed.sql