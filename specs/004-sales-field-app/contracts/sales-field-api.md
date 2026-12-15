# Contract: Sales Field API

All endpoints use the existing session cookie, same-origin Axios client, CSRF header, JSON payloads, and Arabic messages. The server derives actor, rep, warehouse, treasury, permission, and scope from the session. Money/decimal values are serialized as strings. A successful mutation returns the created/updated representation or a stable identifier; an error returns `{ "error": "...", "code": "..." }` and optional field errors.

## Existing API Surface (preserve)

| Method | Path | Current purpose |
|---|---|---|
| GET | `/api/csrf` | Issue the current session CSRF token |
| GET | `/api/me` | Current user and permissions |
| POST | `/api/logout` | Destroy the authenticated session |
| GET/POST/PUT | `/api/forecasts...` | Rep forecast and management flow |
| GET/POST | `/api/invoices...` | Invoice metadata, create and list flows per `specs/002-sales-invoice/contracts/sales-invoices-api.md`; list accepts a date and optional customer-name search |
| GET/POST | `/api/urgent-visits...` | Rep urgent visits and completion |
| GET | `/api/home` | Rep own | Read-only dashboard: rep stock quantity, ledger-backed treasury balance, today's posted net sales and invoice count |
| GET | `/api/customer-debts?search=&page=&pageSize=` | Rep own | Assigned or previously visited customers; positive AR from posted/reversed journal lines on account 1103 |
| GET | `/api/visits?from=&to=&status=&type=` | Rep own / supervisor team / sales manager all | Visit list; server applies permission scope and admin visit-mode setting |
| GET | `/api/visits/options` | Visit create/schedule permission | Active reps and customers allowed by the caller's scope, plus enabled visit modes |
| POST | `/api/visits` | Rep own (`visit.create`) | Create/open an unscheduled visit for an active assigned customer; optional `client_uuid` |
| POST | `/api/visits/schedule` | Supervisor team / sales manager all (`visit.schedule`) | Schedule an assigned rep/customer visit for `scheduled_for` |
| PUT | `/api/visits/:id/schedule` | Supervisor team / sales manager all | Reschedule a visit that has not started |
| GET | `/api/visits/:id` | Rep own / supervisor team / sales manager all | Visit, invoice/return/receipt summaries and available invoice allocations |
| POST | `/api/visits/:id/start` | Assigned rep (`visit.create`) | Start an assigned scheduled visit and set actual date |
| POST | `/api/visits/:id/close` | Assigned rep (`visit.create`) | Atomically post draft invoices, collections and returns, then close |
| POST | `/api/visits/:id/cancel` | Rep own / supervisor team / sales manager all | Cancel an unposted visit with no child documents |
| POST | `/api/visits/:id/returns` | Assigned rep (`visit.create`) | Save return draft against original invoice lines |
| POST | `/api/visits/:id/collections` | Assigned rep (`visit.create`) | Save receipt draft with full allocation across open credit invoices |
| GET/POST | `/api/settlements` | Rep own submit (`rep_stocktake.submit`) / review scope (`rep_stocktake.review`) | List settlements or submit today's stock/cash count atomically with `client_uuid` |
| GET | `/api/settlements/meta` | Rep with `rep_stocktake.submit` | Assigned warehouse stock, expected quantities and treasury opening/collected/remitted/closing balances |
| GET | `/api/settlements/:id` | Rep own / review scope | Settlement header and counted lines |
| GET/POST | `/api/cash-remittances` | Rep own (`cash_transfer.request`) / confirm scope (`cash_transfer.confirm`) | List remittances or request a partial/full cash transfer; `client_uuid` makes retries idempotent |
| POST | `/api/cash-remittances/:id/confirm` | `cash_transfer.confirm` (creator cannot confirm) | Record the received amount, move cash between treasuries and post `1101`/`1109` once |

## Planned Contract Surface

Final route names must be matched to the existing controller/model conventions during tasks; these are the intended resource contracts, not claims that endpoints already exist.

| Method | Proposed path | Access | Purpose |
|---|---|---|---|
| GET | `/api/home` | rep own | Today summary: stock quantity, treasury, posted net sales and invoice count; visits/target are deferred to later stages |
| GET | `/api/visits?from=&to=&status=&type=` | rep own / supervisor team | Calendar/list of scheduled, unscheduled, urgent and completed visits |
| GET | `/api/targets/me?month=` | rep own | View assigned target and net achievement |
| GET | `/api/teams/:repId/follow-up?date=` | supervisor team | Daily scoped follow-up for one assigned rep |
| GET | `/api/teams/summary?date=` | supervisor team | Team-level visits, sales, collections and stock value |
| GET | `/api/offline/bootstrap` | authenticated rep | Download allowed reference snapshot when offline mode enabled, including `price_list_id` and price/promotion fingerprint |
| POST | `/api/offline/sync` | authenticated rep | Idempotent sync; server verifies the submitted `price_list_id` and fingerprint against the captured price version; mismatch is held for review and client prices are never trusted |

## Settlement and Cash Remittance Payloads

- `POST /api/settlements` accepts `{ actual_cash, notes, client_uuid, items: [{ item_id, actual_qty }] }`. The server derives the rep, warehouse, treasury and `system_cash` from the session and ledger; a client `system_cash` is ignored. Any inventory or cash variance requires non-empty `notes` (`400 VALIDATION_ERROR` otherwise). A matched settlement posts no journal entry, and a replayed `client_uuid` returns `200 { duplicated: true, id }`.
- `GET /api/settlements/meta` returns `{ warehouse_name, items: [{ item_id, name, expected_qty }], cash: { openingBalance, collectedToday, remittedToday, closingBalance } }`, all amounts as decimal strings.
- `POST /api/cash-remittances` accepts `{ amount, notes, client_uuid }`. `amount` must be positive and cannot exceed the rep treasury balance. The request does not move cash; `expected_amount` stores the requested amount and the row stays `pending`. A replayed `client_uuid` returns `200 { duplicated: true, id }`.
- `POST /api/cash-remittances/:id/confirm` accepts `{ received_amount }`. Only a caller with `cash_transfer.confirm` who is not the creator may confirm. It moves `received_amount` from the rep treasury to the main treasury and posts one `1101` debit / `1109` credit entry; status becomes `matched`, `shortage` or `excess`. A second confirmation returns `409 ALREADY_CONFIRMED` with no further movement.

## Authorization and Error Contract

- `401 AUTH_REQUIRED`: no valid session; application returns to `/login`.
- `403 FORBIDDEN`: session is valid but permission or scope does not allow the operation.
- `404 NOT_FOUND`: requested customer/document/visit is absent or outside the caller's allowed scope where disclosure must be avoided.
- `400/422 VALIDATION_ERROR`: invalid amounts, quantities, dates, allocations or state transition; include Arabic field messages when available.
- `409 CONFLICT`: stale/closed visit, duplicate/non-replayable transition, or insufficient remaining allocation/stock.
- `500 INTERNAL_ERROR`: generic Arabic message; no stack trace or SQL details.
- Every mutation validates CSRF and uses an idempotency key where automatic/offline retries can repeat it.

## Compatibility

- Existing forecast, invoice and urgent-visit routes remain stable.
- New sales UI calls JSON endpoints only; it does not call models, SQL or EJS internals.
- Contracts must be reconciled with `routes/api/index.js` and Models during Phase 0 before task execution.
