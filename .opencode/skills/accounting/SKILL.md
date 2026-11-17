---
name: Accounting System Rules
description: Build, review, and extend double-entry accounting systems with chart of accounts, journal entries, posting lifecycle, VAT, inventory costing, trial balance, income statement, balance sheet, and cash flow. Use for any accounting, ledger, posting, tax, or financial reporting task.
---

# Accounting System Rules

## When to use

Use this skill whenever the task involves any of the following:

- Chart of accounts or account mapping
- Journal entries, posting, reversing, or period close
- Sales, purchases, returns, collections, payments, or expenses
- Inventory valuation, COGS, stock adjustments, or rep warehouse stock
- VAT, e-invoicing, or tax reporting
- Trial balance, income statement, balance sheet, or cash flow
- Reviewing an existing system for accounting correctness

## Non-negotiable rules

1. **Double entry only.** Every journal entry must satisfy `SUM(debit) = SUM(credit)`.
2. **No floating point for money.** Use `DECIMAL(18,4)` in MySQL and decimal-safe handling in JavaScript. Never use `FLOAT` or `DOUBLE` for amounts.
3. **Posted entries are immutable.** Correct a posted entry with a reversing entry, never with `UPDATE` or `DELETE`.
4. **One transaction per posting.** The source document update, journal entry, journal lines, and stock movement must commit or roll back together.
5. **Post to leaf accounts only.** Parent/group accounts are for reporting, not posting.
6. **No hard deletes.** Financial documents are cancelled or reversed; keep the audit trail.
7. **Traceability.** Every journal entry must reference its source: `source_type`, `source_id`, and a human-readable description.
8. **Period control.** Do not post into a closed fiscal period. Reopen only through an authorized action.
9. **Tax is separate.** Keep VAT input and VAT output in separate accounts. Do not net them inside journal lines.
10. **Inventory quantity and value must reconcile.** Every stock movement needs a cost impact; physical quantity must never go negative without an explicit adjustment.
11. **Prices come from the server.** The invoice line price is resolved from the customer's price list and snapshotted on the invoice line. Never trust a price submitted by the client.
12. **Discounts are contra-revenue.** A sales discount is a debit to a sales-discount account, not an expense. VAT is computed on the net amount after discount.
13. **Free goods carry cost, not revenue.** Bonus quantities are zero-price lines that still reduce stock and increase COGS.

## Minimum data model

```text
accounts
  id, code, name, type, normal_balance, parent_id, is_leaf, is_active

fiscal_years
  id, name, start_date, end_date, status

accounting_periods
  id, fiscal_year_id, name, start_date, end_date, status

journal_entries
  id, entry_no, entry_date, period_id, description,
  source_type, source_id, status, created_by, posted_by, posted_at,
  reversed_entry_id

journal_lines
  id, entry_id, account_id, debit, credit, cost_center_id, description

stock_moves
  id, item_id, warehouse_id, direction, qty, unit_cost,
  source_type, source_id, move_date
```

Required constraints and indexes:

- `journal_lines.debit >= 0`, `journal_lines.credit >= 0`
- `journal_lines` must not have both debit and credit greater than zero on the same line
- Unique index on `journal_entries.entry_no`
- Index on `(account_id, entry_id)` and on `(source_type, source_id)`
- Foreign keys on `entry_id` and `account_id`
- Application-level check: entry balance before insert/commit

## Posting lifecycle

```text
draft -> approved -> posted -> reversed
```

- `draft`: editable, no ledger impact.
- `approved`: reviewed, still no ledger impact.
- `posted`: ledger impact is final; no edits or deletes.
- `reversed`: original remains, a mirror entry is posted and linked.

Never allow a direct jump from `draft` to `posted` without a balance check and authorization.

## Implementation workflow

1. Read the relevant reference files before writing code.
2. Identify the business document and its accounting event.
3. Map the event to accounts using `references/chart-of-accounts.md`.
4. Build the balanced entry using `references/journal-entry-rules.md`.
5. Use the reporting rules in `references/financial-statements.md`.
6. Apply tax rules from `references/tax-rules.md`.
7. Apply inventory rules from `references/inventory-costing.md`.
8. Validate the entry with `scripts/validate-journal.js` or equivalent code.
9. Post inside a single database transaction.
10. Add a test that proves the entry balances and the reports still reconcile.

## Document-to-entry map

| Business document | Debit | Credit |
|---|---|---|
| Purchase (credit) | Inventory + VAT input | Accounts payable |
| Purchase (cash) | Inventory + VAT input | Cash/Bank |
| Purchase return | Accounts payable | Inventory + VAT input reversal |
| Sale (cash) | Cash/Bank | Sales + VAT output |
| Sale (credit) | Accounts receivable | Sales + VAT output |
| COGS at sale | Cost of goods sold | Inventory |
| Sales return | Sales + VAT output | Cash/Bank or AR |
| Sales return cost reversal | Inventory | Cost of goods sold |
| Customer collection | Cash/Bank | Accounts receivable |
| Supplier payment | Accounts payable | Cash/Bank |
| Goods transferred to rep warehouse | Inventory - rep warehouses | Inventory - main warehouse |
| Settlement goods returned | Inventory - main warehouse | Inventory - rep warehouses |
| Settlement shortage/loss | Inventory loss expense or receivable from rep | Inventory - rep warehouses |
| Cash remittance from rep | Cash/Bank - main treasury | Cash - rep treasuries |
| Expense | Expense + VAT input | Cash/Bank or AP |
| Depreciation | Depreciation expense | Accumulated depreciation |
| Closing revenue | Revenue | Retained earnings |
| Closing expense | Retained earnings | Expense |

Important: a rep warehouse is still company inventory. Transferring goods from the main warehouse to a rep warehouse is **not a sale**. Do not recognize revenue or COGS at transfer time. The sale happens when the rep invoices the customer.

Cash held in a rep treasury is company cash, not a liability. A remittance from a rep treasury to the main treasury is an internal cash transfer, not revenue and not a payable settlement.

## Project-specific design (authoritative)

`PROJECT_CONTEXT.md` section 1.5 overrides older sections of that file and the current code where they conflict.

- **Warehouses:** one main warehouse (`warehouses.type = 'main'`) plus one warehouse per rep (`type = 'rep'`). The rep warehouse is created automatically when the rep is created.
- **Rep stock:** `warehouse_current_stock` for the rep warehouse. `rep_custody` is removed.
- **Treasuries:** one main treasury at the accountant plus one treasury per rep. `treasuries` stores the live balance and `treasury_transactions` is the ledger with source and target treasury.
- **Issue voucher:** transfer from the main warehouse to the rep warehouse. No revenue, no COGS.
- **Invoice:** deducts from the rep warehouse. Cash sale increases the rep treasury. Credit sale increases `customers.balance`.
- **Cash remittance:** transfer from the rep treasury to the main treasury. The accountant is the receiver.
- **Settlement:** physical count of the rep warehouse against the system balance, plus reconciliation of the rep treasury. Goods returned to the main warehouse are a transfer from the rep warehouse to the main warehouse.
- **Forecast:** approved quantity versus actually supplied quantity. The shortfall is the lost-sales report and is carried forward to the next forecast for the same rep and item.

Do not reintroduce `rep_custody` in new code. Use `warehouse_id` and the rep warehouse instead.

`PROJECT_CONTEXT.md` section 1.6 adds price lists and promotions:

- **Price lists:** wholesale, retail, supplies, hyper. Each item has a row in `item_prices` per price list. Each customer has `price_list_id`.
- **Price resolution is server-side.** The invoice line price comes from the customer's price list, never from the request body. The rep cannot type a price.
- **Price is snapshotted.** `invoice_items.unit_price` holds the price at sale time; changing a price list later must not alter posted invoices.
- **`items.sale_price` is only a fallback default.** Prefer `item_prices` for the customer's list.
- **Promotion types:** percentage on invoice total, and quantity offer (buy a quantity, get extra free quantity).
- **Promotions apply automatically** when the conditions match. The rep does not enter them manually.
- **No stacking by default.** If several promotions match, apply only the best one for the customer, unless a promotion is explicitly marked stackable.
- **Bonus quantity** is a separate invoice line with `is_bonus = 1` and a zero price. It still leaves the rep warehouse so the stock balance stays correct.
- **A discount reduces the tax base.** VAT is computed on the net amount after discount, not on the gross.

### Accounting treatment of discounts and bonus goods

- A percentage discount is a **contra-revenue** amount. Debit the discount/reduction-of-sales account (e.g. `4110 Sales discounts`) with the discount value, and do not reduce the sales line itself. The invoice total that the customer owes is the net amount.
- Never record a discount as an expense.
- The **bonus quantity has zero revenue and zero VAT**, but it has a **real cost**. At sale time, debit COGS and credit the rep warehouse inventory for the bonus units' cost too.
- The price list must never affect inventory valuation. Cost still comes from the item's purchase cost (moving average or FIFO), not from the sale price list.
- Reporting: gross sales, discounts, and net sales must stay separable so the income statement shows the discount line and the tax report uses the net tax base.

## Review checklist

Before finishing any accounting change, verify:

- [ ] Debits equal credits.
- [ ] Amounts use `DECIMAL`, not floats.
- [ ] The entry references a source document.
- [ ] The entry is inside a transaction.
- [ ] Posted entries cannot be edited or deleted.
- [ ] Reversal creates a new mirrored entry.
- [ ] VAT input/output are separated.
- [ ] Inventory quantity and value moved together.
- [ ] Negative stock is blocked or explicitly adjusted.
- [ ] Reports read only posted entries.
- [ ] Trial balance totals are equal.
- [ ] Balance sheet satisfies `Assets = Liabilities + Equity`.
- [ ] Period status is checked.
- [ ] Permissions restrict posting and closing.

## Anti-patterns

- Storing only a `balance` column on customers/suppliers without a ledger.
- Computing profit directly from invoices and calling it an income statement.
- Using `FLOAT` for money.
- Updating a posted entry to "fix" it.
- Deleting financial rows.
- Mixing VAT with revenue.
- Treating a rep warehouse transfer as sold inventory.
- Treating a rep treasury remittance as revenue or as a payable settlement.
- Posting to summary accounts.
- Building reports from source documents while ignoring journal adjustments.

## References

Read only the files needed for the current task:

- `references/chart-of-accounts.md`
- `references/journal-entry-rules.md`
- `references/financial-statements.md`
- `references/tax-rules.md`
- `references/inventory-costing.md`

Validation helper:

```bash
node scripts/validate-journal.js entry.json
```
