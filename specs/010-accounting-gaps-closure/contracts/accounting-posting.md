# Contracts: Accounting Posting

## General invariants (must hold for every posting)
- `SUM(debit) == SUM(credit)` (enforced by `accountingModel.postEntry`).
- All amounts DECIMAL(18,4), passed as strings in JS (`lib/money`).
- One DB transaction: document + treasury_transactions/stock + journal_entry + journal_lines + balance updates commit/rollback together.
- Period must be open (`assertPeriodOpen`).
- Idempotency: `source_type + source_id + event_type` unique; retries return existing entry.
- Posted entries immutable; corrections via `reverseEntry` only.
- Leaf, active, postable accounts only.

## Posting map

### OB-OPENING (opening balance batch post)
- Source: `opening_balance`, source_id=batch.id, event=`opening`
- Lines: as entered (each line hits leaf account; party lines carry party_type/id per PARTY_RULES)
- Preconditions: no posted/reversed journal_entries exist at all; batch totals balanced; each account leaf/postable.

### CR-COLLECT (customer collection)
- Dr `1101` (or mapped treasury cash account) = amount
- Cr `1103` party customer = amount

### CR-ADVANCE (customer advance)
- Dr `1101` = amount
- Cr `2104` party customer = amount

### CR-OTHER (other income)
- Dr `1101` = amount
- Cr `4202` = amount

### EXP-PAY (cash expense / general payment)
- Dr `5104` = net_amount
- Dr `2202` = vat_amount (only when vat_amount > 0 and effective rate exists)
- Cr `1101` = net_amount + vat_amount
- Forbidden target: account `2101` (supplier payable) for this document type.

### SPR-EXEC (supplier payment execution)
- Dr `2101` party supplier = amount
- Cr `1101` = amount
- Also updates `suppliers.balance -= amount` and treasury operational balance.

### TRT-CONFIRM (treasury transfer)
- Default (same GL cash nature): **no GL journal entry**; only treasury_transactions + treasury balances.
- Cross-GL case (future/rare): Dr destination cash account / Cr source cash account. (Not used by default; guarded.)

### MJV-MANUAL (manual journal)
- User-supplied balanced lines.
- Rejected accounts (manual-block list): `1101,1103,1104,1105,1109,2101,2104,2201,2202,4101,4102,4110,5101` and any non-leaf/non-postable.
- Allowed party accounts (customer/supplier/rep) only via explicit party selector; model updates subledger balance consistently.

### TDC-VAR (treasury daily closing variance, main treasury only)
- Source: `treasury_daily_closing`, source_id=closing.id, event=`closing_variance`
- If shortage (actual < expected): Dr `5111` / Cr `1101` = abs(variance)
- If excess (actual > expected): Dr `1101` / Cr `5112` = abs(variance)
- Rep treasury: NO variance journal here; variance comes from settlement only.

## Reversal map
- Any posted document cancellation creates `reverseEntry(originalEntryId, {reason,...})` with source `journal_entry_reversal` as existing model does.
- Document status becomes `cancelled`; operational balances/stock effects are compensated in same transaction.

## Idempotency keys
- `opening_balance_batches`: one posted batch total; unique business guard.
- vouchers/requests/transfers/manual docs: `client_uuid` UNIQUE NULL + DB unique doc_no.
- posting: `source_type,source_id,event_type`.
