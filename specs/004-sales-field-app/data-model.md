# Data Model: تطبيق المبيعات الميداني

هذه وثيقة تصميم للمطلوب. الحقول الموجودة مذكورة كـ«حالي»، والحقول المقترحة لا تعد منفذة قبل migration ومراجعة توافقها.

## Entities

### Rep and Supervisor

- **Current**: `reps.id`, `user_id`, `warehouse_id`, `region`; `users` session identity and authorization grants.
- **Required relationship**: each rep has one assigned supervisor through `reps.supervisor_id` (per `PROJECT_CONTEXT.md` 1.9); supervisor reads are restricted to team IDs inside Model queries.
- **Invariant**: `rep_id`, `warehouse_id`, `treasury_id`, and team scope come from trusted session/authorization data, never request body values.

### Customer

- **Current**: `customers.id`, `default_rep_id`, `price_list_id`, `balance`, `credit_limit`, active flag.
- **Invariant**: a rep can only use active customers assigned to that rep; supervisor scope follows the team rule and shared-customer exception in 1.9.

### Visit

- **Current fields** (`database/schema.sql` after migration): `id`, `visit_no`, `rep_id`, `customer_id`, `visit_date`, `visit_type` (`scheduled/unscheduled`), `scheduled_for`, `status` (`scheduled/open/completed/cancelled`), `is_urgent`, `notes`, `created_by`, `closed_at`, `completed_by`, `created_at`, `client_uuid`.
- `scheduled_for` is the planned date/time and `visit_date` is populated when the assigned Rep starts the visit.
- Admin controls `visit_modes` (`both`, `scheduled_only`, `unscheduled_only`, `disabled`). Sales Manager has `visit.schedule` at `all`; Supervisor has it at `team`; execution remains assigned Rep only.
- **Relationships**: one rep and customer; zero or more invoices, returns and receipts; urgent task metadata remains on the visit or existing urgent-visit contract.
- **Constraints**: no weekly unique key or cap. Existing behavior reuses an open same-rep/same-customer visit for the same date. Every distinct visit has its own ID and transactions.
- **Authorization**: schedule writes check `visit.schedule` and are scoped in Model queries; execution checks `visit.create` and the Rep's own ID.

### Invoice and Invoice Items

- **Current**: `invoices` already stores `rep_id`, `customer_id`, `visit_id`, payment state, totals, `paid_amount`, `remaining_amount`, and status. `invoice_items` stores quantity, server-resolved price snapshot, discount, cost snapshot, and bonus state.
- **Reference**: detailed invariants and accounting are defined in `specs/002-sales-invoice/data-model.md` and `contracts/sales-invoices-api.md`.
- **Invariant**: posted invoice is immutable; server resolves prices; payment allocations cannot exceed the outstanding amount.

### Invoice Return

- **Current**: `invoice_returns` references original `invoice_id`, `visit_id`, rep, customer and return status; return items reference original invoice lines.
- **Invariant**: each active return quantity is at most the unreturned quantity; the return remains associated with its actual visit and original invoice.

### Customer Receipt and Allocation

- **Current**: `customer_receipts` has `visit_id`, rep, customer, treasury and amount; `receipt_allocations` joins a receipt to invoices.
- **Required rules**:
  - A receipt may occur in a visit without a new invoice, but every amount must be allocated to outstanding invoice(s).
  - Allocation total equals receipt amount; allocation per invoice cannot exceed its remaining amount.
  - Partial receipts update each invoice's paid/remaining state atomically with treasury and customer ledger effects.

### Settlement and Cash Remittance

- **Current**: `settlements`/`settlement_items` record daily rep stock/cash count with `system_cash` (رصيد النظام), `counted_cash` (النقدية الفعلية) and the generated `cash_variance`; `settlement_items` stores expected/actual quantity and the generated `variance_qty`. `cash_remittances` stores `expected_amount` (المبلغ المطلوب في الإذن), `remitted_amount` (المستلم فعليًا), the generated `variance`, and status.
- **Posting**: a settlement with any variance posts one balanced entry inside the same transaction: stock shortage `5110` debit / `1105` credit at purchase cost, cash shortage `5110` debit / `1109` credit, cash excess reversed; a fully matched settlement posts no entry. A remittance moves cash and posts `1101` debit / `1109` credit only when an accountant confirms, using the amount actually received.
- **Idempotency**: both tables carry a unique `client_uuid`; a replayed request returns the stored result with `duplicated: true` instead of posting again. A repeated confirmation is rejected with `409 ALREADY_CONFIRMED`.
- **Invariant**: rep may request a remittance but may not confirm receipt; treasury balance persists across days and supports partial remittance; a variance cannot be posted without a written reason; party for `1109` is `rep_treasury` with the treasury id.
- **Dependency**: only settled, synchronized source operations can be included in final close.

### Rep Target

- **Current**: `rep_targets` identifies rep, target month, `value` or `quantity`, optional item, target value and creator.
- **Invariant**: one target per rep/month/type/item; achieved value or quantity is net of active returns within the measurement period.

### Offline Operation (proposed)

- **Identity**: client-generated immutable `client_uuid` per queued business operation.
- **State**: pending, syncing, synced, needs-review/failed; exact enum belongs to migration design.
- **Payload**: customer, visit, item and quantity identifiers only; no trusted unit price or discount.
- **Invariant**: server stores the original result for a repeated idempotency key; failed operations remain visible and are not silently discarded.
- **Price dependency**: preserve the online quote/price revision safely; design must be approved before financial sync can be enabled.

## Relationships

```text
Supervisor 1 ── * Reps
Rep 1 ── * Visits * ── 1 Customer
Visit 1 ── * Invoices
Visit 1 ── * Invoice Returns ── * 1 Original Invoice
Visit 1 ── * Customer Receipts ── * Receipt Allocations * ── 1 Invoice
Rep 1 ── * Settlements
Rep 1 ── * Cash Remittances
Rep 1 ── * Monthly Targets
```

## State and Transaction Boundaries

- Visit schedule/execution lifecycle remains distinct from document posting lifecycle.
- Visit close is the single posting boundary for associated sales, return, collection, stock, treasury, subledger, and journal effects.
- Any rejected close, duplicate idempotency key, closed accounting period, or unbalanced journal leaves no partial effects.
- Corrections after posting use cancellation/reversal flows permitted by accounting rules; no hard delete.
