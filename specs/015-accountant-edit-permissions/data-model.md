# Data Model: accountant edit permissions for invoices, returns, collections

**Feature**: `015-accountant-edit-permissions` | **Phase**: 1

No new database tables or columns are required. The feature reuses existing tables and adds permission-code checks + audit snapshots within existing flows.

## Existing Entities (unchanged)

### `permissions`
| Field | Type | Description |
|------|------|-------------|
| `id` | INT UNSIGNED AUTO_INCREMENT PRIMARY KEY | Auto-generated |
| `code` | VARCHAR(100) NOT NULL UNIQUE | **New codes: `invoice.edit`, `invoice_return.edit`, `collection.edit`** |
| `module` | VARCHAR(50) NOT NULL | Always `sales` for these three |
| `description` | VARCHAR(255) NOT NULL | e.g. "تعديل فاتورة بيع مرحلة", "تعدي مرتجع عميل مرحل", "تعدي تحصيل مرحل" |
| `is_active` | TINYINT(1) NOT NULL DEFAULT 1 | Active by default |
| `INDEX idx_permissions_module (module, code)` | | Index for RBAC lookups |

**New rows added via migration** (see `database/migrations/YYYYMMDD_accountant_edit_perms.js`):
```sql
INSERT IGNORE INTO permissions (code, module, description, is_active)
VALUES ('invoice.edit', 'sales', 'تعديل فاتورة بيع مرحلة', 1),
       ('invoice_return.edit', 'sales', 'تعدي مرتجع عميل مرحل', 1),
       ('collection.edit', 'sales', 'تعدي تحصيل مرحل', 1);
```

### `role_permissions`
| Field | Type | Description |
|------|------|-------------|
| `role_id` | INT UNSIGNED NOT NULL | FK to `roles.id` |
| `permission_id` | INT UNSIGNED NOT NULL | FK to `permissions.id` |
| `approval_limit` | DECIMAL(18,4) NULL | Not used for these permissions (null) |
| | PRIMARY KEY (role_id, permission_id) | |

**No rows seeded automatically**. Admin grants via roles form → populates `role_permissions` for the selected role.

### `audit_log`
| Field | Type | Description |
|------|------|-------------|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY | |
| `actor_user_id` | INT UNSIGNED NULL | User who performed the edit |
| `action` | VARCHAR(60) NOT NULL | e.g. `invoice_edited`, `invoice_return_edited`, `collection_edited` |
| `entity_type` | VARCHAR(60) NOT NULL | `invoice`, `invoice_return`, `collection` |
| `entity_id` | BIGINT UNSIGNED NULL | Document ID |
| `before_data` | JSON NULL | Snapshot of document state before edit |
| `after_data` | JSON NULL | Snapshot of document state after recomputation |
| `created_at` | DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP | |

**Used for**: recording the reversal + new posting. `before_data` = document state before reversal; `after_data` = document state after new posting. Existing `auditModel.record()` function handles insertion.

### `invoices`, `invoice_returns`, `customer_receipts`
No structural changes. Edit flow operates on existing columns:
- `invoices`: `id`, `invoice_no`, `rep_id`, `customer_id`, `payment_type`, `status`, `grand_total`, `invoice_date`, `treasury_id`
- `invoice_returns`: `id`, `return_no`, `invoice_id`, `rep_id`, `customer_id`, `refund_type`, `treasury_id`, `status`, `return_date`, `grand_total`
- `customer_receipts`: `id`, `receipt_no`, `rep_id`, `customer_id`, `treasury_id`, `amount`, `status`, `receipt_date`, `notes`

## New Logical Operations (no new tables)

### `invoiceModel.updatePosted({ id, repId, userId, reason })`
1. **Validate**: `can('invoice.edit')` via auth; `dayCloseModel.assertDayOpen`; `accountingModel.getOpenPeriod`
2. **Find document**: `invoiceModel.findById(id)` — status must be `active` (posted), not `draft`/`cancelled`
3. **Snapshot before**: `auditModel.record(conn, { action: 'invoice_edited', entityType: 'invoice', entityId: id, before: snapshot })` — but wait, we reverse first then post new; let me re-think
   - Actually: record `before` snapshot of current document state
   - Reverse the original posting (reverseEntry)
   - Recompute new posting (postSaleJournal with recalculated totals)
   - Record `after` snapshot
   - All in one transaction

**Key point**: No new tables. The `before_data`/`after_data` in `audit_log` JSON columns store the snapshots.

### `invoiceReturnModel.updatePosted({ id, repId, userId, reason })`
Same pattern as above but for invoice returns:
1. Validate permissions, day open, period open
2. Find return: status must be `active`
3. Snapshot before, reverse original journal entry, recompute new journal, snapshot after
4. Reverse stock movements (applyMove out → in), recompute new stock movements
5. Reverse treasury/customer balance changes, recompute new
6. All in one transaction

### `collectionModel.updatePosted({ id, repId, userId, reason })`
Same pattern for collections:
1. Validate permissions, day open, period open
2. Find receipt: status must be `posted`
3. Snapshot before, reverse original journal entry, recompute new journal, snapshot after
4. Reverse receipt allocations, treasury transaction, customer balance changes
5. Recompute new allocations, treasury, customer balance
6. All in one transaction

## State Transitions (unchanged, documented)

### Invoice statuses: `draft` → `active` → `cancelled`
- `updateDraft` edits draft within open visit (existing)
- `updatePosted` edits active (posted) document — **new**
- Cancel always uses reversal + status='cancelled' (existing pattern)

### Invoice return statuses: `draft` → `active` → `cancelled`
- `updateInVisit` edits draft/active within open visit (existing)
- `updatePosted` edits active (posted) return — **new**
- Cancel uses reversal + status='cancelled' (existing pattern)

### Collection/receipt statuses: `draft` → `posted` → `cancelled`
- `updateInVisit` edits draft/posted within open visit (existing)
- `updatePosted` edits posted (already posted) receipt — **new**
- Cancel uses reversal + status='cancelled' (existing pattern)

## Relationships (unchanged)

- `invoices → customers` (FK), `invoices → reps` (FK), `invoices → treasuries` (FK)
- `invoice_returns → invoices` (FK), `invoice_returns → reps` (FK), `invoice_returns → treasuries` (FK)
- `customer_receipts → reps` (FK), `customer_receipts → treasuries` (FK), `customer_receipts → customers` (FK)
- `receipt_allocations → customer_receipts` (FK), `receipt_allocations → invoices` (FK)

## Summary of Schema Changes

| Table | New Columns | New Rows | Reason |
|------|------------|----------|--------|
| `permissions` | 0 new columns (using existing schema) | 3 new rows (`invoice.edit`, `invoice_return.edit`, `collection.edit`) | Permission codes for RBAC |
| `role_permissions` | 0 new columns | 0 new rows (populated when admin grants via UI) | No auto-grants |
| `audit_log` | 0 new columns (already has `before_data`, `after_data`) | 0 new columns; rows inserted by existing `auditModel.record()` | Audit trail for edits |
| `invoices` / `invoice_returns` / `customer_receipts` | 0 | 0 | No structural changes needed |

**Conclusion**: Zero new database tables or columns. The feature is entirely implemented through:
1. Three new permission codes in `permissions` table
2. New model methods (`updatePosted`) in `invoiceModel`, `invoiceReturnModel`, `collectionModel`
3. Reuse of existing `auditModel.record()` for before/after snapshots
4. Reuse of existing transaction patterns, `dayCloseModel.assertDayOpen`, `accountingModel.getOpenPeriod`
5. Admin grants via roles UI (populates `role_permissions`)