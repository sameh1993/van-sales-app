# Research: مرتجع العميل بأكتر من صنف

**Feature**: `007-multi-item-return` | **Date**: 2026-12-17

## 1. Review of Existing Components and Decision to Build On Them

- **Decision**: Build on existing `models/invoiceReturnModel.js`, `controllers/invoiceReturnsController.js`, `routes/invoiceReturns.js`, `routes/api/invoiceReturns.js`, and `views/invoice_returns/` already implementing single-item returns per `PROJECT_CONTEXT.md` 1.7.
- **Reason**: These components already implement the core return logic (snapshot price, quantity check, stock/treasury movement, single transaction). Extending them to multi-item avoids duplicating the source of truth and keeps `scripts/check-architecture.js` clean.
- **Rejected alternatives**: Rewriting the module from scratch, or creating a parallel `repositories/` layer (constitutionally forbidden).

## 2. Multi-Item Return Line Design

- **Decision**: Use existing `invoice_return_items` table which already supports multiple rows per `invoice_return_id`. No schema change required.
- **Reason**: The table already has `invoice_item_id` FK, `qty`, `unit_price`, `line_total`, `tax_rate`, `tax_total`, `stock_qty`. Adding a UNIQUE constraint `(invoice_return_id, invoice_item_id)` prevents duplicate lines within the same return (already implied by table design but should be enforced in model validation).
- **Rejected alternatives**: Creating a new table `invoice_return_multi_items` (unnecessary duplication), or storing multiple items as JSON in a single row (violates normalization and makes stock movement per item difficult).

## 3. Price from Snapshot

- **Decision**: Return line `unit_price` = `invoice_items.line_total ÷ invoice_items.qty` from the original invoice (snapshot). Price from the form is ignored by the server.
- **Reason**: Section 1.7 explicitly states: "السعر: صافي سعر الوحدة = invoice_items.line_total / qty (Snapshot وقت البيع)، مش من الفورم." This prevents price manipulation by the client.
- **Rejected alternatives**: Accepting price from the form (security risk, violates section 1.7), or computing price from current `item_prices` (would not match the original sale price).

## 4. Atomic Transaction with Full Rollback

- **Decision**: All return steps (invoice_return header, return items, warehouse stock movement, treasury/customer balance update) execute inside one `beginTransaction` / `commit` / `rollback`. If any line fails (e.g., excess quantity), the entire return is rolled back.
- **Reason**: Accounting rules (AGENTS.md rule 3) require multi-table writes in one transaction. Section 1.7 states "كل الخطوات في transaction واحدة." Partial saves would corrupt stock and financial ledger consistency.
- **Rejected alternatives**: Saving valid lines and rejecting invalid ones (violates atomicity, corrupts ledger), or saving first and reversing later (violates immutability of posted entries).

## 5. Return Lifecycle States

- **Decision**: Three states: `draft` (editable/cancellable), `active` (posted, final), `cancelled` (logical cancellation with reverse movements).
- **Reason**: Conforms to section 1.12.12 (edit/delete allowed only when `open`) and section 1.7 (posted entries immutable, corrected by reversing entry). `draft` allows the rep to build the return line-by-line before committing.
- **Rejected alternatives**: Two states only (`active`/`cancelled`) — less flexible for building multi-item returns incrementally. One state only (`active`) — no opportunity to review before posting.

## 6. Authorization and Scope

- **Decision**: `own` scope for the rep (create/view/update their own returns only). `all`/`team` for admin and supervisor (view all returns, read-only). No create/update for returns made by another rep.
- **Reason**: Constitution Principle III (permission code + scope enforced in model query, not UI hiding). Section 1.12.4 states the rep sees only their own invoices/returns for collection; the same logic applies to returns.
- **Rejected alternatives**: `all` scope for everyone (security risk — reps could modify other reps' returns).

## 7. Offline Mode Consideration

- **Decision**: Multi-item returns are not queued for offline in this phase. The offline design (section 1.8) focuses on invoices. Returns require server-side stock and price validation, so they remain online-only.
- **Reason**: Stock validation (`qty ≤ available`) and price snapshot verification require live database access. Offline returns would risk selling/returning stock that no longer exists.
- **Rejected alternatives**: Offline queue for returns (deferred to a later phase per roadmap).

## 8. RTL and Mobile UI

- **Decision**: All EJS views under `views/invoice_returns/` are Arabic RTL, mobile-friendly, consistent with existing screens. No English text visible to users.
- **Reason**: Constitution Principle VIII and Section 1.12.2.
- **Rejected alternatives**: English labels mixed with Arabic (violates section 1.12.2), or separate non-RTL layout (violates Principle VIII).

---

## Decisions Summary

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| Use existing `invoice_return_items` table without schema change | Table already supports multiple rows; no migration needed | New table or JSON storage (rejected) |
| Price from snapshot (`line_total ÷ qty`) | Section 1.7 requirement; prevents client price manipulation | Form price or current price list (rejected) |
| Atomic transaction with full rollback | AGENTS.md rule 3; section 1.7 requirement | Partial save or reverse-later (rejected) |
| Three states: draft/active/cancelled | Section 1.12.12 and 1.7 immutability rules | Two states or one state (rejected) |
| `own` scope for rep, `all`/`team` for admin/supervisor | Constitution Principle III; section 1.12.4 | `all` for everyone (rejected) |
| Online-only returns (no offline queue) | Stock and price validation require live DB | Offline queue (deferred to later phase) |
| Arabic RTL EJS views | Constitution Principle VIII; section 1.12.2 | English labels or non-RTL layout (rejected) |
