# Quickstart: Validation Scenarios for Rep Transfer and Settlement Management

**Feature**: 011-rep-transfer-settlement

**Purpose**: Runnable end-to-end validation scenarios proving the feature works correctly. Use as a checklist before declaring any change complete.

## Prerequisites

- Node.js 18+ installed
- MySQL/MariaDB running with `van_sales` database (or separate test database)
- `npm install` completed (project dependencies)
- `npm run db:reset` has been run to apply schema.sql + seed.sql (idempotent migration)
- Server running on alternate port (e.g., `npm start -- --port 3001` — never use production DB)
- Test user accounts exist (see seed data below)

**Important**: Do NOT use the owner's running server or production database for testing. Use a separate port and test database.

## Test Accounts (seed data)

| Role | Username | Password | Permissions |
|------|----------|----------|-------------|
| Warehouse Master | `warehouse.master` | `123456` | `warehouse.manage`, can create transfers, settle reps |
| Rep (ID 1) | `sayed.rep` | `123456` | `rep_daily_followup.view`, can view inbound transfers, enter codes |
| Rep (ID 2) | `mahmoud.rep` | `123456` | `rep_daily_followup.view`, can view inbound transfers, enter codes |
| Admin | `admin` | `123456` | All permissions |

**Default test data created by seed.sql**:
- 2 reps (sayed.rep, mahmoud.rep) with associated warehouses
- 1 warehouse master user
- Sample items with purchase costs
- Permission codes including `issue_voucher.create` and `issue_voucher.receive` (as constants, not yet enforced in RBAC model)

## Validation Scenarios

### Scenario 1: Create Transfer Order (Warehouse → Rep)

**Goal**: Verify warehouse master can create a transfer order with code generation.

**Steps**:
1. Login as `warehouse.master`
2. GET `/api/transfer-orders` or POST to create transfer
3. POST body:
   ```json
   {
     "sender_type": "warehouse_master",
     "sender_id": 1,          // warehouse master user id
     "receiver_type": "rep",
     "receiver_id": 1,        // sayed.rep id
     "items": [
       {"product_id": 1, "product_name": "بندول خرز", "qty": 10}
     ]
   }
   ```
4. Verify response: `status: pending`, `code: 6-digit string generated`, `reserved_qty: 10`
5. Verify notification sent to rep with title "تحويل جديد", message includes items and quantities (NO code in message)
6. Check DB: `transfer_orders` table has new row with `status='pending'`, `code_attempts=0`, `code_blocked_until=null`

**Expected Outcome**: Transfer created in `pending` status, inventory not moved, 6-digit code shown to rep page, quantities reserved on sender.

**AGENTS.md Rules Verified**:
- ✅ Single transaction for all writes
- ✅ DECIMAL(18,4) for qty and monetary fields
- ✅ Balance rechecked at creation moment

---

### Scenario 2: Verify Code and Complete Transfer (Rep enters code)

**Goal**: Verify rep can enter the 6-digit code and transfer is completed, inventory moved atomically.

**Steps**:
1. Login as `sayed.rep` (the receiver)
2. GET `/api/transfer-orders/in-transit` to see pending incoming transfers
3. Note the `code` and `id` of the transfer
4. POST `/api/transfer-orders/:id/verify-code` with body `{"code": "123456"}` (the actual code from step 2)
5. Verify response: `success: true`, `transfer_order.status: completed`, `completed_at` timestamp set
6. Verify inventory moved: sender's balance decreased, receiver's balance increased
7. Verify audit log entry created with actor, action='complete', before/after quantities
8. Verify notifications sent to both parties (completion notification, no code in message)
9. Check `code_attempts` remains 0, `code_blocked_until` is null

**Expected Outcome**: Transfer status changed to `completed`, inventory moved (out/in) in one database transaction, both parties notified, audit logged.

**AGENTS.md Rules Verified**:
- ✅ Inventory moves only at code verification, on creation it's pending
- ✅ Movement (out/in) in one database transaction
- ✅ Sender's available balance rechecked at confirmation moment
- ✅ DECIMAL(18,4) for all amount/quantity calculations
- ✅ Code verification: after 5 failed attempts, input blocked 10 min without cancel

---

### Scenario 3: Failed Code Entries Block (5 attempts → 10 min block)

**Goal**: Verify that after 5 failed code entries, input is blocked for 10 minutes without canceling transfer or releasing reservation.

**Steps**:
1. Login as `sayed.rep`
2. Have transfer with code `123456` already created (from Scenario 1)
3. POST `/api/transfer-orders/:id/verify-code` with wrong code 5 times in a row
4. After 5th attempt, verify:
   - `code_attempts` = 5
   - `code_blocked_until` is set to current time + 10 minutes
   - Transfer still in `pending` status
   - Reserved quantities still on sender
   - Transfer NOT canceled, reservations NOT released
5. Wait for 10 minutes (or simulate by setting `code_blocked_until` to past time)
6. Try entering correct code again
7. Verify transfer completes successfully

**Expected Outcome**: After 5 failures, input blocked 10 min without cancel; after block expires, correct code completes transfer.

**AGENTS.md Rules Verified**:
- ✅ After 5 failed code entries, input stops for 10 minutes without canceling the pending transfer
- ✅ Quantities reserved on sender during pending status and correctly released/counted on completion or cancellation
- ✅ No partial acceptance, no edit of pending transfer

---

### Scenario 4: Creator Cancel Transfer (Before Code Entry)

**Goal**: Verify creator can cancel a pending transfer, releasing reservations and making no inventory movement.

**Steps**:
1. Login as `warehouse.master`
2. Create a transfer in `pending` status (Scenario 1)
3. POST to cancel (check if there's a cancel endpoint, or verify via transfer status)
   - Alternatively: Check that creator can cancel from their page
4. Verify transfer status changed to `cancelled`
5. Verify `cancelled_at` timestamp set
6. Verify reserved quantities released (sender's balance restored)
7. Verify no inventory movement occurred (sender and receiver balances unchanged from before transfer creation)
8. Verify audit log entry with action='cancel'

**Expected Outcome**: Transfer cancelled, reservations released, no inventory movement, audit logged.

**AGENTS.md Rules Verified**:
- ✅ Only creator can cancel/edit pending transfer
- ✅ Cancellation releases reserved quantities
- ✅ No inventory movement on cancellation
- ✅ Immutable posted entries; cancellation is allowed but records the action

---

### Scenario 5: Settlement Recording (Warehouse Master)

**Goal**: Verify warehouse master can record a settlement for a rep.

**Steps**:
1. Login as `warehouse.master`
2. POST `/api/settlements` with body:
   ```json
   {
     "rep_id": 1,
     "type": "goods",
     "amount": 500.0000,
     "reason": "جرد بضاعة - فرق بين المعدود والنظام"
   }
   ```
3. Verify response: `success: true`, `settlement.status: recorded`
4. Verify notification sent to rep about the settlement
5. Rep login: check settlement appears in his view (read-only)
6. Check audit log entry created

**Expected Outcome**: Settlement recorded, rep sees difference read-only, audit logged, cash difference account treated separately from revenue.

**AGENTS.md Rules Verified**:
- ✅ DECIMAL(18,4) for amount field
- ✅ Difference between selling price and cost recorded in separate "cash difference" account, NOT as revenue
- ✅ Surplus goods enter rep's warehouse without collection
- ✅ Shortage becomes rep debt at selling price

---

### Scenario 6: Day Close for Rep

**Goal**: Verify day close summary screen and lock mechanism.

**Steps**:
1. Login as `sayed.rep`
2. GET `/api/day-close/rep/:rep_id` to see day summary
3. Verify activities summary: visits, invoices (cash/credit), returns, collections, cash due, goods due
4. Verify `locked: false` initially
5. POST `/api/day-close/rep/:rep_id/close` to close the day
6. Verify response: `locked: true`, `locked_at` set, `locked_by` set
7. Try to create a new visit or modify today's movements
8. Verify system blocks the action with error "لا يمكن تعديل movements بعد إقفال اليوم"
9. Verify POST `/api/day-close/rep/:rep_id/re-open` is blocked for rep (only admin can re-open)

**Expected Outcome**: Day can be closed once; after lock, no further today's modifications possible; admin can re-open with justification.

**AGENTS.md Rules Verified**:
- ✅ Day close: single close per day per rep
- ✅ After closed: blocks new visits or today's movement edits
- ✅ Lock prevents modifications, not just hides UI
- ✅ Audit log records closing event

---

### Scenario 7: Idempotent Migration Verification

**Goal**: Verify that running the migration again is safe (idempotent).

**Steps**:
1. Confirm `npm run db:reset` applies schema.sql + seed.sql
2. Run `npm run db:reset` a second time
3. Verify no errors, no duplicate data, same row counts
4. Check that `schema.sql` uses `CREATE TABLE IF NOT EXISTS` patterns
5. Check that `seed.sql` uses `INSERT ... ON DUPLICATE KEY UPDATE` patterns

**Expected Outcome**: Migration runs successfully both times; data is identical; no primary key conflicts; seed data references existing tables' PKs.

**AGENTS.md Rules Verified**:
- ✅ Idempotent migration: retries do not duplicate entries
- ✅ schema.sql and seed.sql updated together in same migration commit
- ✅ No new libraries or files added without permission

---

### Scenario 8: RBAC Permission Codes (Constants)

**Goal**: Verify the new permission code constants are defined and recognized.

**Steps**:
1. Check that `issue_voucher.create` and `issue_voucher.receive` are defined as constants in the application code (see `config/permissions.js` or equivalent)
2. Verify that authorization middleware `hasPermission()` handles missing codes gracefully (returns false or passes through for future migration)
3. Verify that existing `can()` checks still work for existing permission codes
4. Check that the constants are documented in `specs/011-rep-transfer-settlement/contracts/api-contract.md`

**Expected Outcome**: Permission codes are defined as constants; system works without them enforced yet; migration path documented.

**AGENTS.md Rules Verified**:
- ✅ New permission codes defined as constants for future migration
- ✅ No hardcoded role names; permission-based RBAC
- ✅ Existing RBAC (`requireRole`) used where available; new codes added later

---

## Post-Validation Checklist

After running all scenarios above, verify:

- [ ] No 500 errors in server output
- [ ] All DECIMAL(18,4) values treated as strings in JavaScript; never `parseFloat`
- [ ] All journal entries balance (debit = credit) if applicable
- [ ] Trial balance: Assets = Liabilities + Equity
- [ ] Inventory control equals valuation report
- [ ] Changed flow cannot post twice (idempotency verified in Scenario 7)
- [ ] All UI text is Arabic with RTL layout (FR-016, SC-007)
- [ ] No new libraries or files added without permission
- [ ] RBAC permission codes `issue_voucher.create` and `issue_voucher.receive` defined as constants
- [ ] Migration is idempotent (schema.sql + seed.sql updated together)

**Run**: `npm start` → test login → run scenarios → check server output for 500 errors.

**Done When**: All 8 scenarios complete without errors, and all checklist items pass.