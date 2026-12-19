# Quickstart: Rep Transfer and Settlement Management

**Purpose**: Runnable validation scenarios that prove the feature works end-to-end. Use links to contracts and data model rather than duplicating them. Do not include full implementation code, model bodies, controller bodies, migrations, or complete test suites.

## Prerequisites

1. **Project running**: `npm start` — server on `http://localhost:3000`
2. **Database**: `van_sales_system` MySQL database with tables migrated (refer to `database/migrations/2026-12-09_rbac.js` and any new migrations for this feature)
3. **Users created**: At least one warehouse master user and one rep user in the system
4. **Permissions**: Users must have `can('warehouse.manage')` or `can('rep_daily_followup.view')` etc. as per RBAC

## Setup Commands

```bash
# 1. Start the server
npm start

# 2. Build the Vue/Quasar sales app (if testing /app screens)
npm run app:build

# 3. Verify database migrations
node scripts/check-architecture.js  # confirms SQL-free architecture
```

## Validation Scenarios

### Scenario 1: Create Transfer Order (Warehouse Master → Rep)

**Goal**: Verify warehouse master can create a transfer order with code generation.

**Steps**:
1. Login as warehouse master
2. Navigate to "تحويلات المخازن" → "تحويل جديد"
3. Select rep from dropdown
4. Enter items with quantities (≤ sender's balance)
5. Click "إنشاء أمر تحويل"
6. Verify:
   - Transfer order created with status `pending`
   - 6-digit code generated and displayed
   - Notification shown: "كود سري: XXXXXX" 
   - Header counter increments
   - Quantities reserved on sender's warehouse
   - Transfer appears in rep's "تحويلات واردة" screen

**Expected Outcome**: Transfer order in `pending` status, code generated, inventory reserved, rep notified.

---

### Scenario 2: Rep Verifies Code and Completes Transfer

**Goal**: Verify rep can enter the code and complete the transfer.

**Steps**:
1. Login as rep
2. Navigate to "التحويلات الواردة"
3. See the pending transfer with code
4. Enter the 6-digit code in the entry field
5. Click "تحقق"
6. Verify:
   - Transfer status changes to `completed`
   - Inventory moved from sender to receiver
   - Code fields cleared
   - Notification: "تم إتمام التحويل"
   - Header counter reflects completion
   - Audit log entry created

**Expected Outcome**: Transfer completed, inventory moved, code cleared, both parties notified.

---

### Scenario 3: Five Failed Code Attempts

**Goal**: Verify that after 5 failed code entries, input stops for 10 minutes without cancelling the transfer.

**Steps**:
1. Login as rep
2. Have a pending transfer with code `123456`
3. Enter wrong code 5 times in a row
4. Verify:
   - Attempt counter reaches 5
   - Input field disabled/blocked
   - Message: "تم حظر المدخلات مؤقتاً، سيعود الإدخال خلال 10 دقائق"
   - Transfer remains in `pending` status (not cancelled)
   - After ~10 minutes, input re-enables
   - Code `123456` still works after unblock

**Expected Outcome**: 5 failed attempts → 10-min block → transfer remains pending, not cancelled.

---

### Scenario 4: Record Settlement (Goods Difference)

**Goal**: Verify warehouse master can record a goods settlement for a rep.

**Steps**:
1. Login as warehouse master
2. Navigate to "تسويات المندوبين"
3. Select a rep
4. Choose type: "بضاعة" (goods)
5. Enter the difference amount (e.g., -500 for shortage of 500 value)
6. Enter reason (e.g., "فائض في الجرد" or "نقص في الجرد")
7. Click "تسجيل التسوية"
8. Verify:
   - Settlement recorded with status `recorded`
   - Rep sees the difference in his view (read-only)
   - Audit log entry created
   - If shortage: rep's debt in "Reps' Debts" account increases
   - If surplus: rep's warehouse stock increases without cash collection
   - Notification: "تم تسجيل تسوية جديدة للمندوب XX"

**Expected Outcome**: Settlement recorded, rep sees difference, audit logged, appropriate accounting treatment.

---

### Scenario 5: Record Cash Difference (Not Revenue)

**Goal**: Verify cash difference is recorded as "cash difference" (not revenue).

**Steps**:
1. Login as warehouse master
2. Navigate to "تسويات المندوبين"
3. Select a rep
4. Choose type: "نقدية" (cash)
5. Enter the difference amount (e.g., 200 for cash added, -150 for cash missing)
6. Enter reason (e.g., "فرق نقدية مصححة")
7. Click "تسجيل التسوية"
8. Verify:
   - Settlement recorded
   - Marked as cash difference (not revenue)
   - Notification: "تم تسجيل فرق نقدية"
   - Audit log entry created
   - Does NOT create revenue entry or affect income statement

**Expected Outcome**: Cash difference recorded separately, not as revenue, audit logged.

---

### Scenario 6: Day Close for Rep

**Goal**: Verify rep can see day close summary and that lock prevents further modifications.

**Steps**:
1. Login as rep
2. Ensure today has some activities (visits, invoices, etc.)
3. Navigate to "إقفال اليوم"
4. Click "إقفال اليوم"
5. Verify:
   - Summary shown: visits, invoices (cash/credit), returns, collections, cash due, goods due
   - Day marked as `locked`
   - Notification: "لا يمكن إنشاء زيارات جديدة أو تعديل حركات اليوم"
6. Try to create a new visit
7. Verify:
   - System blocks the action
   - Error message: "لا يمكن إنشاء زيارات جديدة بعد إقفال اليوم"
   - Error does not crash the page

**Expected Outcome**: Day closed, summary shown, further modifications blocked with user-friendly message.

---

### Scenario 7: Day Close Prevents Modifications

**Goal**: Verify that after day close, existing today's movements cannot be modified.

**Steps**:
1. Login as rep
2. Day has been closed (from Scenario 6)
3. Try to edit or modify any today's movement (visit, invoice, etc.)
4. Verify:
   - System shows error: "لا يمكن تعديل movements بعد إقفال اليوم"
   - The data remains unchanged
   - Page does not refresh incorrectly

**Expected Outcome**: Modifications blocked, data preserved, user-friendly error message.

---

## Post-Validation Checklist

- [ ] All 7 scenarios pass with expected outcomes
- [ ] Arabic RTL UI consistent across all screens (no LTR elements)
- [ ] No 500 errors in server output
- [ ] Audit log entries created for all state-changing operations
- [ ] DECIMAL(18,4) used for all monetary fields (no FLOAT/DOUBLE)
- [ ] Transaction boundaries respected (commit/rollback together)
- [ ] RBAC permission checks working (not hardcoded role names)
- [ ] Day close lock prevents today's modifications (100% block)
- [ ] 5 failed code attempts → 10-min block, no cancel
- [ ] Cash difference recorded as "cash difference" (not revenue)
- [ ] Shortage → rep debt at selling price in "Reps' Debts" account
- [ ] Surplus → enters rep's warehouse without collection

## Notes

- These scenarios are designed to be run manually or via automated testing without modifying production data.
- Use a test database; do not use the production database and server for these validations.
- If any scenario fails, review the relevant section in `data-model.md`, `api-contract.md`, and the implementation in `models/`, `controllers/`, and `routes/`.
- For RTL verification, view each screen on a wide monitor and confirm layout is right-to-left with Arabic labels.