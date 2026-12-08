# Project Document Cycle

Use this as a business-process map, not as proof that every flow has double-entry accounting. Confirm current behavior in `PROJECT_CONTEXT.md`, `database/schema.sql`, and the relevant routes/services before describing an implemented flow. Section 1.5 and the latest design sections take priority over historical descriptions.

## Main van-sales flows

| Event | Document chain | Operational effect | Financial/reporting interpretation |
|---|---|---|---|
| Forecast and supply | Rep proposes forecast → manager approves/adjusts → issue voucher draft → warehouse keeper approves/issues | Stock transfers from main warehouse to that rep's warehouse; warehouse ledger records both sides | Company inventory changes location only. No revenue, COGS, or VAT at issue. Lost-sales reporting compares approved quantity with quantity actually supplied and carries forward the shortfall as defined by project policy. |
| Customer sale | Visit → invoice (or visit is opened/reused automatically) → invoice items | Rep warehouse stock decreases; cash sale increases rep treasury; credit sale increases the customer's operational balance | Revenue and VAT arise at the sale when accounting is implemented; COGS follows inventory cost. The rep's cash is company cash. Resolve prices from the customer's price list server-side; discounts reduce revenue and tax base; bonus units have zero revenue/VAT but real stock cost. |
| Customer return | Original invoice → invoice return linked to invoice and visit → return items | Returned goods go back to the rep warehouse; cash refund comes from rep treasury or credit return reduces customer balance | Reverse the original sale/VAT and restore inventory at the original sale cost when known. Do not edit the original invoice. Confirm remaining returnable quantity and refund type. |
| Cash remittance | Rep requests/submits remittance → accountant confirms receipt | Transfer value from rep treasury to main treasury; record confirmation and daily closing totals | Internal cash transfer only; not revenue or supplier/customer settlement. Distinguish pending from confirmed cash. |
| Settlement | Rep stock/cash count → settlement and settlement items → any goods return transfer and cash remittance/variance | Compare physical stock and cash with system balances; explicitly record return transfers and variances | A return to main warehouse is an internal inventory transfer. Shortage treatment depends on whether the rep is liable or the business absorbs the loss; do not guess. Reconcile opening cash + collections − remittances ± approved adjustments = closing cash. |
| Purchase and supplier return | Verify whether purchase documents exist in the current build before mapping; receipt voucher alone may represent a stock receipt, not the full supplier invoice/payment cycle | Stock receipt/return may affect inventory and supplier subledger only if implemented | A complete purchase cycle needs supplier invoice/credit note, receipt/return evidence, payable recognition, payment, and VAT treatment. Clearly mark missing steps as gaps; do not invent a purchase journal or supplier balance behavior. |

## Following a transaction into statements

For any example, trace these layers separately:

1. **Source evidence:** document number, date, owner, linked source documents, and lifecycle status.
2. **Operational ledgers:** `warehouse_transactions` / `warehouse_current_stock`, `treasury_transactions` / treasury balance, and customer or supplier subledger effects.
3. **Accounting ledger:** only if present, identify the posted journal entry by source type and source ID; verify debits equal credits and the accounting period is open.
4. **Statements:** trial balance account movement; income statement revenue/contra-revenue/COGS/expenses; balance sheet assets/liabilities/equity; cash flow cash movements.
5. **Reconciliation:** stock at cost to inventory control, rep and main cash to treasury control, customer/supplier subledgers to AR/AP controls, and total assets to liabilities plus equity.

If the accounting ledger is absent, explain the expected accounting treatment as a design requirement and clearly distinguish it from the behavior currently implemented. Do not claim an income statement or balance sheet can be produced reliably from invoice totals or balance columns alone.

## Questions to resolve only when material

- Who creates, approves, fulfills, receives, and reviews each document?
- At which event does ownership, stock location, cash custody, customer debt, or supplier debt change?
- Is a variance recoverable from the rep/supplier or absorbed as a business loss?
- Is the source event cancelled before posting or corrected after posting? Posted entries require a reversal.
- Which date basis and accounting period govern the report?
