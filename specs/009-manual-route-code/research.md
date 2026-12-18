# Research: كود خط sier يدوي وإسقاط كود خط التوزيع

**Feature**: `009-manual-route-code` | **Date**: 2026-12-17

## 1. Review of Existing Components and Decision to Build On Them

- **Decision**: Build on existing `models/routeModel.js`, `controllers/routesController.js`, `routes/routesAdmin.js`, `views/routes/` already implementing route management per `PROJECT_CONTEXT.md` 1.12.9.
- **Reason**: These components already implement route list, create, edit, and code generation. Extending them to manual code entry and code locking avoids duplicating the source of truth and keeps `scripts/check-architecture.js` clean.
- **Rejected alternatives**: Rewriting the module from scratch, or creating a parallel `repositories/` layer (constitutionally forbidden).

## 2. Manual Route Code Entry

- **Decision**: Admin/Sales Manager enters route code manually when creating a route. If field is empty, auto-generate as default suggestion. Code must match `warehouses.code` and `treasuries.code` of the assigned rep (unified code), saved in all three tables in one transaction.
- **Reason**: Section 1.13.4 explicitly requires manual code entry with auto-generation as fallback, and unified code across routes/warehouses/treasuries.
- **Rejected alternatives**: Auto-generation only (old 1.12.9 behavior, rejected because it doesn't allow meaningful codes), or independent codes per entity (violates 1.12.9/1.13.4).

## 3. Code Format Validation

- **Decision**: Code must contain only English letters, digits, `-` and `_`, no spaces, max length 20 chars (to match `warehouses.code` VARCHAR(20) and `treasuries.code` VARCHAR(20)). Invalid format rejected with Arabic message.
- **Reason**: Section 1.13.4 requires allowed format (English letters, digits, `-`, `_`, no spaces, max length).
- **Rejected alternatives**: Any characters allowed (rejected because it could cause conflicts with existing code length limits), or strict pattern only (too restrictive).

## 4. Code Uniqueness Across Three Tables

- **Decision**: Code must be UNIQUE across `routes`, `warehouses`, and `treasuries` together. Server-side check inside transaction + DB UNIQUE constraints. Duplicate rejected with Arabic message.
- **Reason**: Section 1.13.4 requires unique code on three tables together.
- **Rejected alternatives**: Unique only within `routes` (rejected because it could conflict with existing warehouse/treasury codes).

## 5. Code Locking After Movement

- **Decision**: Code cannot be modified after any movement on warehouse/treasury (invoice, stock movement, treasury movement). Before any movement, correction allowed and updated in all three tables together, logged in `audit_log`.
- **Reason**: Section 1.13.4 explicitly requires code immutability after movement to preserve code stability and link movements correctly.
- **Rejected alternatives**: Always editable (rejected because it breaks code stability and links old movements to new code), or never editable (rejected because it prevents correcting entry errors before production starts).

## 6. Dropping Distribution Route Code

- **Decision**: Drop `code` column from `distribution_routes` table and from screens, reports, API, `schema.sql`, `seed.sql`. Distribution route identified by name + weekday + route_id only. Independent from route code.
- **Reason**: Section 1.13.5 explicitly requires dropping distribution route code.
- **Rejected alternatives**: Keeping distribution route code (rejected because it's unnecessary and adds complexity).

## 7. Idempotent Migration

- **Decision**: Migration script drops `code` from `distribution_routes` idempotently (checks `information_schema` before altering). Does not touch existing route codes.
- **Reason**: Section 1.13.4 requires idempotent migration that doesn't touch existing route codes.
- **Rejected alternatives**: Dropping and recreating tables (not allowed), or renaming moving assets (may break existing data).

## 8. RTL and Mobile UI

- **Decision**: All EJS views Arabic RTL, mobile-friendly, consistent with existing screens. No English text visible.
- **Reason**: Constitution Principle VIII and Section 1.12.2.

---

## Decisions Summary

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| Manual route code with auto-generation fallback | Section 1.13.4 requirement | Auto-generation only (rejected) |
| Unified code across routes/warehouses/treasuries | Section 1.13.4 requirement | Independent codes (rejected) |
| Code format: letters, digits, `-`, `_`, no spaces, max 20 | Section 1.13.4 requirement | Any characters (rejected), strict pattern (rejected) |
| Unique code across three tables | Section 1.13.4 requirement | Unique only within routes (rejected) |
| Code locked after movement, editable before | Section 1.13.4 requirement | Always editable (rejected), never editable (rejected) |
| Drop `code` from distribution_routes | Section 1.13.5 requirement | Keep code (rejected) |
| Idempotent migration, don't touch existing route codes | Section 1.13.4 requirement | Drop/recreate tables (not allowed) |
