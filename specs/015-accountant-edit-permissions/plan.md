# Implementation Plan: [FEATURE]

**Branch**: `015-accountant-edit-permissions` | **Date**: 2026-12-24 | **Spec**: specs/015-accountant-edit-permissions/spec.md

**Input**: Feature specification from `/specs/015-accountant-edit-permissions/spec.md`

## Summary

This plan implements three independent role-based permissions for the accountant role:
1. **invoice.edit** — Edit posted sales invoices
2. **invoice_return.edit** — Edit posted customer returns
3. **collection.edit** — Edit posted collections

No role receives these permissions automatically (including admin). The admin grants/revokes them through the role management UI. Document correction uses reversal/repost within one transaction, preserving document number/date. Editing applies only to posted active documents; closed-day and closed-period rejection are enforced.

## Technical Context

- **Language/Version**: Node.js 18+, Express 4, MySQL/MariaDB via `mysql2`
- **Primary Dependencies**: `bcryptjs`, `express-session`, `connect-flash`, `method-override`, `mysql2`
- **Storage**: MySQL/MariaDB database with existing schema (`database/schema.sql`)
- **Testing**: `npm test` runs architecture guard (`scripts/check-architecture.js`); no test framework added
- **Target Platform**: Windows/Linux server, EJS back-office (Bootstrap 5 RTL), Vue 3 + Quasar for `/app` (mobile-first, PWA-capable)
- **Project Type**: Web application with two-tier UI split (Principle II of constitution): SSR back-office (finance, warehouses, administration, reports) + Vue/Quasar sales tier (`/app`)
- **Performance Goals**: Sub-second route responses; transactions complete within 2 seconds under normal load
- **Constraints**: 
  - No React, Angular, Svelte, TypeScript, or ORM
  - Bootstrap MUST NOT load inside `/app`; Quasar MUST NOT load inside EJS pages
  - Money stored as `DECIMAL(18,4)`; never `FLOAT`/`DOUBLE`
  - All SQL statements MUST live in `models/` only; `services/` MUST contain zero raw SQL (enforced by `scripts/check-architecture.js`)
  - Permission codes separate from existing `invoice_return.update` to preserve rep draft editing inside open visits
  - Closed-day rejection via `dayCloseModel.assertDayOpen`; closed-period rejection via `accountingModel.getOpenPeriod`
  - No hard-delete financial documents; use cancel/reverse status
  - Post only to leaf accounts; parent accounts for reporting
  - VAT input and output in separate accounts; never netted in one line
  - Promotion bonus quantity is zero-price line (`is_bonus = 1`) that still reduces stock and posts COGS
  - Server-side repricing/tax/promotions/COGS from price lists and config, never trusted from request body
  - Idempotency protection for automatic postings so retries do not duplicate entries
  - Invoice prices resolved from customer's price list (`customers.price_list_id` → `item_prices`), never trusted `unit_price` from request
  - Arabic RTL UI mandatory; consistent with existing views
- **Scale/Scope**: Van sales/warehouse/accounting system for Egyptian Arabic business; ~100 concurrent users, ~few thousand documents

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status | Justification |
|------|--------|---------------|
| MVC Layering: all SQL in models/, services/ SQL-free | PASS | Existing architecture; new model methods add SQL in models/ only |
| Two-Tier UI: Bootstrap only in EJS, Quasar only in /app | PASS | New permission UI in EJS back-office; /app unchanged |
| RBAC: permission codes, not hardcoded role names | PASS | New codes `invoice.edit`, `invoice_return.edit`, `collection.edit` checked via `can()` |
| No default grants to any role | PASS | Explicitly designed; admin grants via role form |
| Audit log records before/after snapshots | PASS | Uses existing `audit_log` table with `before_data`/`after_data` JSON |
| Idempotency for retrying postings | PASS | Check in `postEntry` via `UNIQUE KEY uq_journal_source` and duplicate detection |
| Closed-day enforcement | PASS | Via existing `dayCloseModel.assertDayOpen`; no day-close cancel in scope |
| Accounting period check | PASS | Via existing `accountingModel.getOpenPeriod` |
| Scope enforcement in model queries | PASS | Via existing `authorizationModel.scopePredicate` / `allowedRepIds` |

## Project Structure

### Documentation (this feature)

```
specs/015-accountant-edit-permissions/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output ($speckit-tasks command)
```

### Source Code (repository real layout)

```
routes/
├── invoices.js          — needs posted-edit endpoint + can('invoice.edit') guard
├── invoiceReturns.js    — needs posted-edit endpoint + can('invoice_return.edit') guard
├── collections.js       — needs posted-edit endpoint + can('collection.edit') guard
├── roles.js             — role form already renders all active permission rows
├── api/app.js           — JSON API; may add /api/invoices/:id/edit, etc.
├── api/invoices.js      — existing API, may need price-snapshot enforcement
├── api/returns.js       — existing API
├── api/collections.js   — existing API (currently only visit-scoped collection.create)
models/
├── invoiceModel.js      — add `updatePosted` method (separate from `updateDraft`); reversal/repost in one transaction; period/day-close checks
├── invoiceReturnModel.js — add `updatePosted` method (separate from `updateInVisit`); reversal/repost in one transaction; period/day-close checks
├── collectionModel.js   — add `updatePosted` method (separate from `updateInVisit`); reversal/repost in one transaction; period/day-close checks
├── rolesModel.js        — already lists all active permissions; saveRole syncs role permissions
├── authorizationModel.js — already has `hasPermission`, `allowedRepIds`, `scopePredicate`
├── dayCloseModel.js     — already has `assertDayOpen`; no changes needed
├── invoicePostingModel.js — existing posting logic; reuse for reversal/repost
├── invoiceAccountingModel.js — existing accounting; reuse for building lines
├── auditModel.js        — existing `record`; used for before/after snapshots
routes/api/
└── app.js               — existing; may add new API routes
views/
├── invoice_returns/edit.ejs — already exists; may add reason field and posted-edit notice
├── roles/form.ejs       — already renders all active permission catalog rows automatically
├── layout/header.ejs    — already consistent RTL Arabic
database/
├── schema.sql           — no new tables needed; audit_log already has before_data/after_data
├── seed.sql             — new permission catalog rows inserted WITHOUT role_permissions grants;
                       must avoid auto-granting admin via CROSS JOIN (insert permissions before the CROSS JOIN block, or exclude them from seed)
└── migrations/          — migration script for adding permission codes to `permissions` table
contracts/
├── permissions.yaml     — permission code definitions and descriptions
├── invoice-edit.yaml    — invoice edit API contract
├── return-edit.yaml     — return edit API contract  
└── collection-edit.yaml — collection edit API contract
quickstart.md — Phase 1 validation guide

## Constitution Check (post-design)

| Gate | Status | Justification |
|------|--------|---------------|
| MVC Layering: all SQL in models/, services/ SQL-free | PASS | data-model.md confirms zero new tables; new `updatePosted` methods add SQL in models/ only; `scripts/check-architecture.js` still passes |
| Two-Tier UI: Bootstrap only in EJS, Quasar only in /app | PASS | contracts/ define API endpoints only; UI described in spec and quickstart as Arabic RTL EJS; no Bootstrap in /app, no Quasar in EJS |
| RBAC: permission codes, not hardcoded role names | PASS | Three new codes `invoice.edit`, `invoice_return.edit`, `collection.edit` checked via `can()` middleware; no hardcoded role checks |
| No default grants to any role | PASS | research.md documents explicit design decision; seed.sql CROSS JOIN admin grant unaffected (permissions inserted after or excluded from seed) |
| Audit log records before/after snapshots | PASS | audit_log table already has `before_data`/`after_data` JSON columns; `auditModel.record()` used consistently; research.md documents the pattern |
| Idempotency for retrying postings | PASS | `postEntry` duplicate check via `uq_journal_source`; quickstart documents idempotency verification; research.md explains the pattern |
| Closed-day enforcement | PASS | `dayCloseModel.assertDayOpen` used in all three `updatePosted` methods; no day-close cancel in scope (explicitly FR-007/FR-008) |
| Accounting period check | PASS | `accountingModel.getOpenPeriod` called in all three `updatePosted` methods; prevents edit in closed period |
| Scope enforcement in model queries | PASS | `authorizationModel.scopePredicate` / `allowedRepIds` used in model queries; data scope (`all`/`team`/`own`) enforced inside model queries per Principle III |

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [None anticipated] | — | — |