# Inventory Costing

## 1. Scope

This applies to warehouse stock, rep warehouse stock, transfers, sales, returns, and stock adjustments. Inventory is a balance-sheet asset until it is sold, lost, damaged, or returned to the supplier.

## 2. Choose one costing method

| Method | When to use | Notes |
|---|---|---|
| Moving weighted average | Default for most distribution businesses | Simple, auditable, works well with continuous purchases |
| FIFO | When the business or auditor requires it | More complex; needs cost layers per item/location |
| Standard cost | Only with a formal variance policy | Requires variance accounts and regular updates |

Rules:

- Use one method consistently for a class of inventory.
- Do not switch methods without written approval and restated comparatives.
- Store the method per item category or company policy.
- Moving average is the recommended default for this project unless an accountant requires FIFO.

## 3. Data model

```text
stock_moves
  id, item_id, warehouse_id, direction, qty, unit_cost,
  source_type, source_id, move_date, created_by

item_costs
  item_id, warehouse_id, qty_on_hand, avg_unit_cost, total_value,
  updated_at

cost_layers          -- FIFO only
  id, item_id, warehouse_id, qty_remaining, unit_cost,
  received_at, source_type, source_id
```

Key rules:

- `qty` and `unit_cost` use decimal types.
- `qty` is stored in the item's base unit.
- `unit_cost` uses at least 6 decimal places.
- Extended value is rounded to the ledger's monetary precision.
- Every movement updates both quantity and value.

## 4. Moving weighted average

On receipt:

```text
new_total_value = old_total_value + (received_qty * received_unit_cost)
new_qty         = old_qty + received_qty
new_avg_cost    = new_total_value / new_qty
```

On issue/sale:

```text
issue_cost = issue_qty * current_avg_cost
new_qty    = old_qty - issue_qty
new_total  = old_total - issue_cost
```

The average cost does **not** change on issue.

Example:

| Step | Qty | Unit cost | Total value | Avg cost |
|---|---:|---:|---:|---:|
| Opening | 100 | 10.00 | 1,000.00 | 10.00 |
| Purchase | 50 | 13.00 | 1,650.00 | 11.00 |
| Sale 60 | 40 | 11.00 | 440.00 | 11.00 |
| Purchase | 60 | 14.00 | 1,280.00 | 12.80 |

The sale of 60 costs `60 * 11.00 = 660.00`.

## 5. FIFO

On receipt:

- Create a cost layer with the received quantity and unit cost.

On issue:

- Consume the oldest layers first.
- The issue cost is the sum of the consumed layer costs.
- Delete or reduce exhausted layers.
- The remaining inventory value is the sum of remaining layers.

Never use the latest purchase price for an issue when older layers still exist.

## 6. COGS and returns

- Recognize COGS when the sale is posted, under a perpetual inventory system.
- Use the cost at the time of sale, not the current average.
- On a sales return, restore inventory at the **original sale cost** when it is known.
- If the original cost is unknown, use the current average and document the assumption.
- Do not restore returned damaged goods to sellable inventory; route them to a damage/loss account.

## 7. Transfers and rep warehouses

- Warehouse-to-warehouse transfer: move quantity and value; no P&L.
- Main-warehouse-to-rep-warehouse transfer: move quantity and value from `1104` to `1105`.
- Rep-warehouse-to-main-warehouse return: move from `1105` to `1104`.
- A rep warehouse is still company inventory. The rep is not an independent buyer unless the contract says so.
- Do not recognize revenue or COGS when goods are transferred to a rep warehouse.

## 8. Stock adjustments

Physical count variance:

```text
variance_qty = counted_qty - system_qty
```

- Shortage: debit inventory loss/damage, credit inventory.
- Surplus: debit inventory, credit inventory adjustment income or the appropriate account.
- Damage/expiry: debit loss, credit inventory.
- Theft attributable to a rep: debit receivable from rep, credit rep warehouse inventory.
- Every adjustment needs a reason, approver, and source document.

## 9. Negative stock

Default policy: **reject** any movement that would make `qty_on_hand < 0`.

Implementation:

```sql
SELECT qty_on_hand
FROM item_costs
WHERE item_id = ? AND warehouse_id = ?
FOR UPDATE;

-- if qty_on_hand < requested_qty, roll back and return an error
```

- Use row locks inside the transaction.
- Never silently clamp to zero.
- If the business allows temporary negative stock, make it an explicit configuration with an alert and a reconciliation task. Do not make it the default.

## 10. Landed cost

Purchase cost may include:

- Supplier price
- Freight
- Customs and clearance
- Insurance
- Handling

Allocate landed costs to items using a documented basis (quantity or value), then update the average cost or FIFO layers. Keep the allocation document for audit.

## 11. Units of measure

- Store quantities in a base unit (for example, piece or kilogram).
- Store the purchase unit and conversion factor separately.
- Convert at receipt; never mix units in the same quantity column.
- Example: buy a carton of 12 pieces, store 12 pieces and a conversion factor of 12.

## 12. Food-distribution specifics

- Track batch/expiry where required.
- Expired or near-expiry goods must be valued separately and written down.
- Free samples and promotional goods need a documented expense treatment.
- Returns of damaged goods must not re-enter sellable stock automatically.
- Consignment stock is not owned inventory; keep it in a separate location and do not include it in the balance sheet unless the contract transfers control.

## 13. Valuation report and reconciliation

```sql
SELECT
  sm.item_id,
  i.name,
  SUM(CASE WHEN sm.direction = 'in' THEN sm.qty ELSE -sm.qty END) AS qty_on_hand,
  SUM(CASE WHEN sm.direction = 'in' THEN sm.qty * sm.unit_cost ELSE -(sm.qty * sm.unit_cost) END) AS value_on_hand
FROM stock_moves sm
JOIN items i ON i.id = sm.item_id
GROUP BY sm.item_id, i.name
ORDER BY i.name;
```

Checks:

- Valuation total equals the balance of `1104 + 1105`.
- Quantity per item equals the physical count or the last approved count.
- No movement has zero quantity unless it is an explicit revaluation.
- No orphan movements without a source document.
- COGS total for the period equals the cost of goods sold account.

## 14. Review checklist

- [ ] Costing method is documented and consistent.
- [ ] Every receipt updates quantity and value.
- [ ] Every issue uses the correct cost.
- [ ] Sales recognize COGS at the right time.
- [ ] Returns use the original cost.
- [ ] Rep warehouse stock is not treated as a sale.
- [ ] Negative stock is blocked or explicitly configured.
- [ ] Adjustments have a reason and approval.
- [ ] Landed costs are allocated.
- [ ] Inventory control reconciles to the valuation report.
- [ ] Expiry/damage is written down.
