# Project Instructions

## Project

Van Sales / warehouse / accounting system for an Arabic-speaking Egyptian business.

Read `PROJECT_CONTEXT.md` first. Sections 1.5–1.12 are the authoritative design (1.12 is the latest and supersedes earlier sections on conflict; 1.11 is the reference for roles and permissions), and `.specify/memory/constitution.md` governs layering, the UI split, and verification. They override any older section or current code that conflicts with them.

Preserve the existing stack and conventions:

- Node.js 18+
- Express 4
- MySQL/MariaDB via `mysql2`
- EJS templates + Bootstrap 5 RTL for the back-office (finance, warehouses, administration, reports)
- Vue 3 + Quasar for the sales tier only (`frontend/`, built to `public/app/`, served at `/app`)
- `bcryptjs`, `express-session`, `connect-flash`, `method-override`
- MVC-style folders: `routes/`, `routes/api/`, `controllers/`, `services/`, `models/`, `views/`, `middleware/`, `config/`
- Arabic RTL UI

Do not introduce React, Angular, Svelte, TypeScript, an ORM, or a second CSS framework. Bootstrap must not load inside `/app`, and Quasar must not load inside EJS pages. Vue is approved only for the sales tier.

## Accounting rules (mandatory)

These rules apply to every accounting, inventory, sales, purchase, and reporting change.

1. Use double entry only. Every journal entry must satisfy `SUM(debit) = SUM(credit)`.
2. Store money as `DECIMAL(18,4)`. Never use `FLOAT` or `DOUBLE` for amounts. In JavaScript, treat `DECIMAL` values as strings or integer minor units; never use `parseFloat` for ledger totals.
3. Post inside one database transaction. The source document, journal entry, journal lines, and stock movement commit or roll back together.
4. Posted entries are immutable. Correct them with a reversing entry, never with `UPDATE` or `DELETE`.
5. Do not hard-delete financial documents or ledger rows. Use cancel/reverse status.
6. Post only to leaf accounts. Parent accounts are for reporting.
7. Every journal entry must reference its source via `source_type`, `source_id`, and a description.
8. Check the accounting period before posting. A closed period rejects new entries.
9. Keep VAT input and VAT output in separate accounts; never net them in one line.
10. Do not recognize revenue or COGS when goods are transferred to a rep warehouse. A rep warehouse is still company inventory. Do not reintroduce `rep_custody`; the target design uses one warehouse per rep and one treasury per rep.
11. Block negative stock by default; require an explicit adjustment with a reason and approval.
12. Reports must read posted `journal_lines`, not `invoices.grand_total` or customer `balance` columns.
13. Tax rates come from configuration with effective dates, never hardcoded literals.
14. Add idempotency protection for automatic postings so retries do not duplicate entries.
15. Resolve invoice prices on the server from the customer's price list (`customers.price_list_id` → `item_prices`). Never trust `unit_price` from the request body. Snapshot the price on `invoice_items.unit_price`.
16. Treat sales discounts as contra-revenue (`4110 Sales discounts`), never as an expense. Compute VAT on the net amount after discount.
17. A promotion bonus quantity is a zero-price line (`is_bonus = 1`) that still reduces warehouse stock and posts COGS. It never creates revenue or VAT.
18. Do not let price lists or promotions change inventory cost. Cost always comes from the purchase cost method, not the selling price.

Before any accounting implementation, read:

```text
.opencode/skills/accounting/SKILL.md
```

Then read only the relevant reference file:

```text
.opencode/skills/accounting/references/chart-of-accounts.md
.opencode/skills/accounting/references/journal-entry-rules.md
.opencode/skills/accounting/references/financial-statements.md
.opencode/skills/accounting/references/tax-rules.md
.opencode/skills/accounting/references/inventory-costing.md
```

Validate an entry with:

```bash
node .opencode/skills/accounting/scripts/validate-journal.js entry.json
```

## Architecture

- Routes declare HTTP method, path, middleware, and controller. Controllers validate, authorize, and render/return JSON.
- Put multi-step posting/orchestration logic in `models/` or `services/` (never inside route handlers, and do not create a `repositories/` layer). All SQL statements MUST live in `models/` only; `services/` MUST contain zero raw SQL (enforced by `scripts/check-architecture.js`).
- Every protected operation checks a permission code (RBAC), not a hardcoded role name. Data scope (`all` / `team` / `own`) is enforced inside the model query, never by hiding UI.
- Use `pool.getConnection()` and explicit `beginTransaction` / `commit` / `rollback` for multi-table writes.
- Use parameterized queries only.
- Keep the existing `config/db.js` pool; do not create a second connection configuration.
- Keep Arabic labels and RTL layout consistent with existing views.

## Database changes

- Add new tables to `database/schema.sql` in the same style.
- Do not drop or rename existing tables or columns without approval.
- Provide a migration script for existing databases when changing structure.
- Keep seed data separate from schema changes.
- Never expose or commit credentials from `.env`.

## Verification

After a change:

1. Start the app with `npm start`.
2. Test login and the affected routes.
3. Check for 500 errors in the server output.
4. For accounting changes, verify:
   - each test entry balances;
   - trial balance debits equal credits;
   - `Assets = Liabilities + Equity`;
   - inventory control equals the valuation report;
   - the changed flow cannot post twice.
5. Do not add a test framework or dependency without asking first. Use Node scripts or SQL assertions when the project has no test setup.
