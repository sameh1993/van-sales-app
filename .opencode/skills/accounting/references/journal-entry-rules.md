# Journal Entry Rules

## Entry format

Every entry has a header and at least two lines:

```json
{
  "entry_no": "JE-2026-000001",
  "entry_date": "2026-11-12",
  "description": "Sale invoice INV-2026-000001",
  "source_type": "invoice",
  "source_id": 1,
  "lines": [
    { "account": "1103", "debit": "114.00", "credit": "0.00" },
    { "account": "4101", "debit": "0.00", "credit": "100.00" },
    { "account": "2102", "debit": "0.00", "credit": "14.00" }
  ]
}
```

Rules:

- `SUM(debit) = SUM(credit)` exactly, within the stored decimal precision.
- Each line uses either debit or credit, never both.
- Amounts are non-negative.
- `source_type` + `source_id` are mandatory for automatic entries.
- Entry date must fall inside an open accounting period.
- One source document produces one accounting event per economic substance. Do not duplicate entries on retry; use an idempotency key or a unique `(source_type, source_id, event_type)`.

## Amount handling

- Store money as `DECIMAL(18,4)`.
- In JavaScript, keep MySQL `DECIMAL` values as strings, or convert to integer minor units (piasters) for arithmetic.
- Never use `parseFloat` for ledger totals.
- Round only once, at the invoice/line level, using a documented policy (half-up).
- Keep unit costs at higher precision (6 decimals) and round the extended amount.

## VAT formulas

```text
tax = net * rate
gross = net + tax

net = gross / (1 + rate)
tax = gross - net
```

Example with 14% VAT:

```text
net = 100.00
tax = 14.00
gross = 114.00
```

## Standard entries

### 1. Opening balances

| Account | Debit | Credit |
|---|---:|---:|
| Assets (cash, bank, AR, inventory, fixed assets) | 500,000 | |
| Liabilities (AP, loans) | | 150,000 |
| Capital | | 350,000 |

Opening entries must be posted once per fiscal year and locked afterward.

### 2. Credit purchase with VAT

| Account | Debit | Credit |
|---|---:|---:|
| 1104 Inventory | 100.00 | |
| 1106 VAT input | 14.00 | |
| 2101 Accounts payable | | 114.00 |

### 3. Cash purchase with VAT

| Account | Debit | Credit |
|---|---:|---:|
| 1104 Inventory | 100.00 | |
| 1106 VAT input | 14.00 | |
| 1101/1102 Cash/Bank | | 114.00 |

### 4. Purchase return

| Account | Debit | Credit |
|---|---:|---:|
| 2101 Accounts payable | 114.00 | |
| 1104 Inventory | | 100.00 |
| 1106 VAT input | | 14.00 |

If the supplier refunds cash instead of reducing AP, debit cash/bank instead of AP.

### 5. Credit sale with VAT

| Account | Debit | Credit |
|---|---:|---:|
| 1103 Accounts receivable | 114.00 | |
| 4101 Sales revenue | | 100.00 |
| 2102 VAT output | | 14.00 |

### 6. Cash sale with VAT (direct)

| Account | Debit | Credit |
|---|---:|---:|
| 1101/1102 Cash/Bank | 114.00 | |
| 4101 Sales revenue | | 100.00 |
| 2102 VAT output | | 14.00 |

### 7. Rep cash sale (van sales)

| Account | Debit | Credit |
|---|---:|---:|
| 1109 Cash - rep treasuries | 114.00 | |
| 4101 Sales revenue | | 100.00 |
| 2102 VAT output | | 14.00 |

The rep holds company cash in his treasury until remittance. Do not debit the main treasury at sale time.

### 8. Rep credit sale

| Account | Debit | Credit |
|---|---:|---:|
| 1103 Accounts receivable | 114.00 | |
| 4101 Sales revenue | | 100.00 |
| 2102 VAT output | | 14.00 |

When the rep collects from the customer:

| Account | Debit | Credit |
|---|---:|---:|
| 1109 Cash - rep treasuries | 114.00 | |
| 1103 Accounts receivable | | 114.00 |

### 9. Cost of goods sold at sale

| Account | Debit | Credit |
|---|---:|---:|
| 5101 Cost of goods sold | 60.00 | |
| 1104/1105 Inventory | | 60.00 |

Use the inventory location that actually held the goods. If the goods were in the rep warehouse, credit 1105.

### 10. Sales return

Reverse revenue and VAT:

| Account | Debit | Credit |
|---|---:|---:|
| 4102 Sales returns | 100.00 | |
| 2102 VAT output | 14.00 | |
| 1103 AR or 1109 Rep treasury | | 114.00 |

Reverse cost:

| Account | Debit | Credit |
|---|---:|---:|
| 1104/1105 Inventory | 60.00 | |
| 5101 Cost of goods sold | | 60.00 |

Use the original sale cost, not the current average cost, when it is known.

### 11. Customer collection

| Account | Debit | Credit |
|---|---:|---:|
| 1101/1102/1109 Cash/Bank/rep treasury | 114.00 | |
| 1103 Accounts receivable | | 114.00 |

Use 1109 when the rep collects the cash.

### 12. Supplier payment

| Account | Debit | Credit |
|---|---:|---:|
| 2101 Accounts payable | 114.00 | |
| 1101/1102 Cash/Bank | | 114.00 |

### 13. Goods transferred to a rep warehouse (internal transfer)

| Account | Debit | Credit |
|---|---:|---:|
| 1105 Inventory - rep warehouses | 60.00 | |
| 1104 Inventory - main warehouse | | 60.00 |

This is **not** a sale. No revenue, no COGS, no VAT. The goods remain company inventory.

### 14. Settlement: goods returned from rep warehouse to main warehouse

| Account | Debit | Credit |
|---|---:|---:|
| 1104 Inventory - main warehouse | 60.00 | |
| 1105 Inventory - rep warehouses | | 60.00 |

### 15. Settlement: shortage or damage

If the rep is liable:

| Account | Debit | Credit |
|---|---:|---:|
| 1103 Accounts receivable - rep | 60.00 | |
| 1105 Inventory - rep warehouses | | 60.00 |

If the company absorbs the loss:

| Account | Debit | Credit |
|---|---:|---:|
| 5110 Inventory loss and damage | 60.00 | |
| 1105 Inventory - rep warehouses | | 60.00 |

### 16. Cash remittance from rep

| Account | Debit | Credit |
|---|---:|---:|
| 1101 Cash - main treasury | 114.00 | |
| 1109 Cash - rep treasuries | | 114.00 |

This is an internal cash transfer, not revenue and not a payable settlement.

If actual cash is less than expected and the rep is liable:

| Account | Debit | Credit |
|---|---:|---:|
| 1101 Cash - main treasury | 100.00 | |
| 1103 AR - rep | 14.00 | |
| 1109 Cash - rep treasuries | | 114.00 |

### 17. Expense with VAT

| Account | Debit | Credit |
|---|---:|---:|
| 5106 Rent (or other expense) | 1,000.00 | |
| 1106 VAT input | 140.00 | |
| 1101/1102/1109 Cash/Bank/rep treasury or 2101 AP | | 1,140.00 |

Only recoverable VAT goes to 1106. Non-recoverable VAT is part of the expense.

### 18. Depreciation

| Account | Debit | Credit |
|---|---:|---:|
| 5109 Depreciation expense | 10,000.00 | |
| 1203/1204 Accumulated depreciation | | 10,000.00 |

### 19. VAT payment

| Account | Debit | Credit |
|---|---:|---:|
| 2102 VAT output | 14,000.00 | |
| 1106 VAT input | | 9,000.00 |
| 1101/1102 Cash/Bank | | 5,000.00 |

The cash/bank line is the net payable. If input exceeds output, the difference is a carry-forward asset, not a negative payable.

### 20. Closing entries

Close revenue accounts:

| Account | Debit | Credit |
|---|---:|---:|
| 4101 Sales revenue | 100,000.00 | |
| 4104 Other income | 5,000.00 | |
| 3103 Current year profit | | 105,000.00 |

Close expense accounts:

| Account | Debit | Credit |
|---|---:|---:|
| 3103 Current year profit | 80,000.00 | |
| 5101 COGS | | 60,000.00 |
| 5105 Salaries | | 20,000.00 |

Transfer profit to retained earnings:

| Account | Debit | Credit |
|---|---:|---:|
| 3103 Current year profit | 25,000.00 | |
| 3102 Retained earnings | | 25,000.00 |

Close drawings:

| Account | Debit | Credit |
|---|---:|---:|
| 3102 Retained earnings | 5,000.00 | |
| 3104 Owner drawings | | 5,000.00 |

If the result is a loss, reverse the debit/credit direction.

### 21. Reversal entry

For every posted entry that must be corrected:

- Create a new entry with the same accounts and amounts, with debit and credit swapped.
- Set `reversed_entry_id` to the original entry ID.
- Never edit or delete the original.
- Post the reversal in an open period.

### 22. Cash sale with a percentage discount (price list + promotion)

Example: list price 100.00, 10% promotion discount, VAT 14%, cost 60.00.

| Account | Debit | Credit |
|---|---:|---:|
| 1109 Cash - rep treasuries | 102.60 | |
| 4110 Sales discounts | 10.00 | |
| 4101 Sales revenue | | 100.00 |
| 2102 VAT output | | 12.60 |

- VAT is computed on the net 90.00, not on 100.00.
- The discount is contra-revenue, never an expense.
- If the promotion discount is at invoice level, allocate it across lines proportionally before computing line VAT, so the sum of line VAT equals the entry VAT.

Cost entry for the same invoice:

| Account | Debit | Credit |
|---|---:|---:|
| 5101 Cost of goods sold | 60.00 | |
| 1105 Inventory - rep warehouses | | 60.00 |

### 23. Quantity promotion with free (bonus) goods

Example: buy 10 units, get 1 free. The free unit has zero revenue and zero VAT, but a real cost of 6.00.

Revenue side — the paid 10 units only:

| Account | Debit | Credit |
|---|---:|---:|
| 1109 Cash - rep treasuries | 1,140.00 | |
| 4101 Sales revenue | | 1,000.00 |
| 2102 VAT output | | 140.00 |

Cost side — 11 units leave the rep warehouse:

| Account | Debit | Credit |
|---|---:|---:|
| 5101 Cost of goods sold | 66.00 | |
| 1105 Inventory - rep warehouses | | 66.00 |

- The bonus line is stored with `is_bonus = 1`, `unit_price = 0`, and `promotion_id` set.
- Do not post revenue or VAT for the bonus quantity.
- The bonus quantity **must** reduce stock and cost, otherwise inventory control will not reconcile.
- A bonus line must never create a negative stock; if the rep warehouse cannot cover the paid plus bonus quantity, reject the invoice.

## Common mistakes

- Recording a sale without COGS (perpetual inventory).
- Recording revenue when goods are transferred to a rep warehouse.
- Debiting the main treasury for a rep cash sale before remittance.
- Treating a rep treasury remittance as revenue or as a payable settlement.
- Netting VAT input against VAT output in one line.
- Using the current average cost to reverse a return when the original cost is known.
- Posting to a parent account.
- Rounding each line and then forcing the entry to balance with a plug line.
- Reusing a document number after a cancellation.
