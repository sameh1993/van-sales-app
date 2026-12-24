# Quickstart: Accountant Edit Permissions for Invoices, Returns, Collections

**Feature**: `015-accountant-edit-permissions` | **Purpose**: Validate the feature end-to-end on a test database

## Prerequisites

- Node.js 18+ installed
- MySQL/MariaDB running with the van-sales database
- `npm install` has been run (all dependencies including `mysql2`, `bcryptjs`, etc.)
- A test database separate from production (do not use production DB for validation)

## Setup

### 1. Start the server on an alternate port

```bash
# Copy config/env.example to .env if not exists, set DB credentials
cp config/env.example .env
# Set DATABASE_URL or DB_HOST/DB_USER/DB_PASS/DB_NAME in .env
npm start
# Server runs on http://localhost:5173 (or PORT env var)
```

### 2. Log in as admin

- Visit `/login`
- Default admin credentials (check `.env` or database):
  - Username: `admin`
  - Password: `123456` (or whatever is set)

### 3. Grant accountant permissions

1. Navigate to `/roles`
2. Find or create a role for the accountant (or edit an existing role)
3. In the permissions form, check the three new codes:
   - `invoice.edit` — Edit posted sales invoice
   - `invoice_return.edit` — Edit posted customer return
   - `collection.edit` — Edit posted collection
4. Save the role
5. Assign the role to a user (or use an existing user with role `محاسب العملاء` / `Accountant customers`)
6. Log out and log back in as that user

### 4. Verify permissions are active

- As the accountant user, visit `/invoices` — you should see the list
- Try accessing `/invoices/new` — you should NOT see "New invoice" button (since `invoice.create` may not be granted, or it may be; depends on role)
- The key test: the accountant should **not** have `invoice.edit` permission initially unless granted

## Validation Scenarios

### Scenario 1: Attempt edit without permission (expected rejection)

1. Ensure the accountant user does NOT have `invoice.edit` permission
2. Find an active (posted) invoice in the system
3. Try to access the edit flow (the UI may not show the edit button without permission)
4. **Via API**: `PUT /api/invoices/:id` with body — should return 403 Forbidden
5. **Expected**: System rejects with Arabic message "لا تملك صلاحية تعديل هذا المستند" — no data changes

### Scenario 2: Edit posted invoice with permission (success path)

1. Grant the accountant user `invoice.edit` permission (via roles form)
2. Log out and log back in
3. Find an active (posted) invoice
4. The UI should now show an "Edit" button for posted invoices (or via API)
5. **Via UI**: Click Edit on a posted invoice
   - Fill in `reason` (mandatory)
   - The interface may show fields but the server recalculates all values
   - Server reverses the original posting and re-posts with recalculated values
   - Arabic success message displayed
6. **Via API**: `PUT /api/invoices/:id` with `{ reason: "..." }`
   - Expected 200 with `{ success: true, invoice_no, action: "reversal_and_repost", audit_id }`
7. **Verify**:
   - Invoice number (invoice_no) and date (invoice_date) are unchanged
   - Journal entries: original entry marked `reversed`, new entry created (check `audit_log`)
   - Inventory: stock movements reversed and re-applied (check `warehouse_current_stock`)
   - Treasury/customer: balance reversed and re-applied (check `treasuries`, `customers` balance)
   - No duplicate journal entries (the `uq_journal_source` constraint prevents this)

### Scenario 3: Closed-day rejection

1. Have an admin close the day (via `/treasury-closings` or the day-close flow)
2. As the accountant, try to edit a posted invoice
3. **Expected**: Arabic message "لا يمكن تعديل الفاتورة؛ يوم المندوب مقفول"
4. No data changes should occur

### Scenario 4: Closed-period rejection

1. Have an admin close the accounting period (via the accounting periods management)
2. As the accountant, try to edit a posted invoice within that closed period
3. **Expected**: Arabic message "لا يمكن التعديل؛ الفترة المحاسبية مقفولة"
4. No data changes should occur

### Scenario 5: Edit posted customer return

1. Grant the accountant user `invoice_return.edit` permission
2. Find an active (posted) customer return
3. Attempt to edit quantities/notes with a valid `reason`
4. **Via UI/API**: The system reverses the original return (stock back to warehouse, treasury repayment or customer balance adjustment), then reapplies with new quantities
5. **Verify**:
   - Original journal entry marked `reversed` in `journal_entries`
   - New journal entry created for the corrected return
   - `audit_log` has `before_data` (state before) and `after_data` (state after)
   - Return number (return_no) and date (return_date) preserved
   - If original was cash: treasury repaid; if credit: customer balance adjusted

### Scenario 6: Edit posted collection

1. Grant the accountant user `collection.edit` permission
2. Find a posted customer receipt
3. Attempt to edit the amount/allocations with valid `reason`
4. **Expected**: System reverses the original collection posting (treasury repayment, customer balance restoration, receipt allocations removal), then reapplies with new amounts
5. **Verify**:
   - Original journal entry reversed
   - New journal entry created
   - `audit_log` records before/after
   - Receipt number (receipt_no) and date (receipt_date) preserved
   - Allocation records removed and recreated

### Scenario 7: Idempotency — retry same edit

1. Perform an edit posted invoice (Scenario 2)
2. Repeat the exact same request (same reason, same invoice)
3. **Expected**: No error from retry; the system detects the idempotency condition and applies only one reversal/repost cycle
4. Verify in `audit_log` that only one `invoice_edited` action exists for this invoice (not two)

### Scenario 8: Edit rejected when invoice has associated returns/receipts

1. Have an active invoice with an active (posted) return or posted collection
2. As accountant with edit permission, try to edit the invoice
3. **Expected**: Rejection Arabic message "لا يمكن التعديل؛ هذه الفاتورة لديها مرتجع/تحصيل قائم"
4. The UI/API should prevent the edit; no data changes

## Rollback / Reset

If you need to reset the test database:

```bash
# Using the project's db-restore drill (if you have a backup)
node scripts/db-restore-drill.js --source backup.sql --target test_db --confirm

# Or manually re-run seed (drops and recreates data)
node database/seed.sql  # only if you know what you're doing
```

**Important**: Do not use the production database for these validation steps. Always use a separate test database.

## Expected Outcomes

After successful validation:

- [ ] Accountant can edit posted invoices with `invoice.edit` permission
- [ ] Accountant can edit posted customer returns with `invoice_return.edit` permission
- [ ] Accountant can edit posted collections with `collection.edit` permission
- [ ] All three permissions are **not** granted by default to any role
- [ ] Admin grants/revokes permissions via roles form
- [ ] Closed-day rejection works (attempted edit blocked with Arabic message)
- [ ] Closed-period rejection works (attempted edit blocked with Arabic message)
- [ ] Audit log records before/after snapshots for every edit
- [ ] No duplicate journal entries or inventory moves on retry
- [ ] Invoice number/date preserved after edit
- [ ] Server-side recalculation of prices, taxes, discounts (not trusted from request)
- [ ] Negative stock and negative treasury balance prevented
- [ ] Arabic RTL UI consistent with existing screens
- [ ] No role receives these permissions automatically (including admin)