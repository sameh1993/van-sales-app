# Financial Statements

All reports are built from **posted** `journal_lines` only. Source documents (invoices, vouchers) are operational records; they are not the ledger.

## 1. Trial balance

```sql
SELECT
  a.code,
  a.name,
  a.type,
  COALESCE(SUM(p.debit), 0)  AS total_debit,
  COALESCE(SUM(p.credit), 0) AS total_credit,
  COALESCE(SUM(p.debit), 0) - COALESCE(SUM(p.credit), 0) AS balance
FROM accounts a
LEFT JOIN (
  SELECT jl.account_id, jl.debit, jl.credit
  FROM journal_lines jl
  JOIN journal_entries je ON je.id = jl.entry_id
  WHERE je.status = 'posted'
    AND je.entry_date BETWEEN ? AND ?
) p ON p.account_id = a.id
WHERE a.is_leaf = 1
GROUP BY a.id, a.code, a.name, a.type
ORDER BY a.code;
```

Checks:

- `SUM(total_debit) = SUM(total_credit)`
- Every balance is explainable by its normal balance.
- No lines reference parent accounts.
- No lines belong to entries outside the selected period.

## 2. Income statement

```sql
SELECT
  a.code,
  a.name,
  a.type,
  COALESCE(SUM(jl.debit), 0)  AS debit,
  COALESCE(SUM(jl.credit), 0) AS credit
FROM journal_lines jl
JOIN journal_entries je ON je.id = jl.entry_id
JOIN accounts a ON a.id = jl.account_id
WHERE je.status = 'posted'
  AND je.entry_date BETWEEN ? AND ?
  AND a.type IN ('revenue', 'expense')
GROUP BY a.id, a.code, a.name, a.type
ORDER BY a.code;
```

Formulas:

```text
Net revenue        = revenue credits - revenue debits
                     (returns and discounts are debits, so they reduce revenue)

Cost of goods sold = COGS debits - COGS credits

Gross profit       = Net revenue - Cost of goods sold

Operating expenses = expense debits - expense credits
                     (excluding COGS and purchase accounts)

Operating profit   = Gross profit - Operating expenses

Profit before tax  = Operating profit + Other income - Other expenses - Finance costs

Tax expense        = current tax + deferred tax (if applicable)

Net profit         = Profit before tax - Tax expense
```

Layout:

```text
Sales revenue                         1,000,000
Less: sales returns                     (20,000)
Less: sales discounts                   (10,000)
Net revenue                             970,000

Cost of goods sold                      (600,000)

Gross profit                            370,000

Salaries                                 (80,000)
Rent                                     (30,000)
Utilities                                (10,000)
Transportation                           (25,000)
Depreciation                             (15,000)
Other expenses                           (10,000)
Total operating expenses                (170,000)

Operating profit                        200,000

Other income                              5,000
Finance costs                            (10,000)

Profit before tax                       195,000
Tax expense                             (44,000)

Net profit                              151,000
```

## 3. Balance sheet

```sql
SELECT
  a.code,
  a.name,
  a.type,
  COALESCE(SUM(jl.debit), 0)  AS debit,
  COALESCE(SUM(jl.credit), 0) AS credit
FROM journal_lines jl
JOIN journal_entries je ON je.id = jl.entry_id
JOIN accounts a ON a.id = jl.account_id
WHERE je.status = 'posted'
  AND je.entry_date <= ?
  AND a.type IN ('asset', 'liability', 'equity')
GROUP BY a.id, a.code, a.name, a.type
ORDER BY a.code;
```

Formulas:

```text
Asset balance     = asset debits - asset credits
                    (contra assets such as accumulated depreciation are credits)

Liability balance = liability credits - liability debits

Equity balance    = equity credits - equity debits

Current profit    = net profit from the income statement for the period

Total assets      = Total liabilities + Total equity + Current profit - Drawings
```

Layout:

```text
ASSETS
Cash - main treasury and bank           110,000
Cash - rep treasuries                    10,000
Accounts receivable                     250,000
Inventory                               300,000
VAT input                                15,000
Prepaid expenses                          5,000
Total current assets                    690,000

Vehicles                                 200,000
Equipment                                100,000
Accumulated depreciation                 (60,000)
Total non-current assets                 240,000

TOTAL ASSETS                             930,000

LIABILITIES
Accounts payable                         180,000
VAT output                                25,000
Accrued expenses                          20,000
Rep commissions/expenses payable          10,000
Total current liabilities                235,000

Long-term loans                          100,000
Total liabilities                        335,000

EQUITY
Capital                                  400,000
Retained earnings                        120,000
Current year profit                       80,000
Drawings                                  (5,000)
Total equity                             595,000

TOTAL LIABILITIES AND EQUITY             930,000
```

The identity is mandatory:

```text
Total assets = Total liabilities + Total equity
```

## 4. Cash flow statement (indirect method)

```text
Cash flow from operating activities
  Net profit
  + Depreciation
  + Inventory loss / provisions
  +/- Change in accounts receivable
  +/- Change in inventory
  +/- Change in accounts payable
  +/- Change in accrued expenses
  +/- Change in VAT payable/input
  ---------------------------------
  Net cash from operating activities

Cash flow from investing activities
  - Purchase of fixed assets
  + Sale of fixed assets
  ---------------------------------
  Net cash from investing activities

Cash flow from financing activities
  + Capital contributions
  + New loans
  - Loan repayments
  - Dividends / drawings
  ---------------------------------
  Net cash from financing activities

Net change in cash = operating + investing + financing
Opening cash + net change = Closing cash
```

Reconcile closing cash to balance sheet cash + bank. If it does not reconcile, do not publish the statement.

## 5. Subledger reconciliations

Run these checks before closing a period:

| Control account | Reconciliation |
|---|---|
| 1103 Accounts receivable | Sum of customer subledger balances |
| 2101 Accounts payable | Sum of supplier subledger balances |
| 1104 + 1105 Inventory | Stock valuation report at cost |
| 1106 VAT input | Purchase tax report |
| 2102 VAT output | Sales tax report |
| 1101 Cash - main treasury | Physical cash count |
| 1102 Cash at bank | Bank statement |
| 1109 Cash - rep treasuries | Sum of rep treasury balances and `treasury_transactions` |
| 2105 Due to reps | Sum of rep payable subledger |

A difference is an error to investigate, not a plug.

## 6. Period close checklist

- [ ] All source documents for the period are posted or explicitly excluded.
- [ ] No draft entries remain that belong to the period.
- [ ] Trial balance debits equal credits.
- [ ] Bank reconciliation is complete.
- [ ] Cash count is complete.
- [ ] AR and AP subledgers reconcile.
- [ ] Inventory valuation reconciles.
- [ ] VAT return reconciles to 1106/2102.
- [ ] Depreciation and accruals are posted.
- [ ] Financial statements are reviewed.
- [ ] Period status is set to `closed`.
- [ ] Closed period rejects new postings.

## 7. Reporting rules

- Never build a P&L directly from `invoices.grand_total`.
- Never treat customer `balance` columns as the ledger.
- Always exclude reversed original entries and include their reversals.
- Use the same date basis for comparative periods.
- Present debit-normal and credit-normal balances according to the account type, not raw signs.
- Keep statements reproducible: a report run for a closed period must not change later.
