# Data Model: Rep Transfer and Settlement Management

**Feature**: Rep Transfer and Settlement Management (011-rep-transfer-settlement)

**Generated**: 2026-12-20

## Entity: Transfer Order

Transfer orders represent inventory movement requests between warehouses and reps, or between reps. All monetary/quantity fields use `DECIMAL(18,4)` per AGENTS.md accounting rules.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, AUTO_INCREMENT | Unique transfer order ID |
| `code` | CHAR(6) | NULLable, UNIQUE when not null | 6-digit temporary code for verification (plain text shown once to receiver, stored hashed) |
| `code_hash` | VARCHAR(64) | NULLable | SHA256 hash of the 6-digit code; never stored in plain text |
| `code_attempts` | INT | DEFAULT 0, INDEX | Failed code entry attempt counter; after 5 attempts, input blocked for 10 min |
| `code_blocked_until` | DATETIME | NULLable | Timestamp until which code input is blocked; null if not blocked |
| `status` | ENUM('pending','completed','cancelled') | NOT NULL DEFAULT 'pending' | Transfer status; only: pending → completed/cancelled (no in_transit/rejected/pending_rep) |
| `sender_id` | INT | INDEX, FK → users.id (warehouse master) or reps.id | ID of the transfer creator/sender |
| `receiver_id` | INT | INDEX, FK → reps.id or warehouses.id | ID of the intended receiver (warehouse or rep) |
| `direction` | ENUM('warehouse→rep','rep→rep') | NOT NULL | Direction of transfer |
| `items_json` | JSON | NOT NULL | Array of `{item_id, quantity, unit_cost}` - snapshotted cost at creation time |
| `reserved_qty` | DECIMAL(18,4) | DEFAULT 0, INDEX | Total quantity reserved on sender during pending status |
| `document_ref` | VARCHAR(100) | NULLable | Reference to related document (invoice #, voucher #, etc.) |
| `created_at` | DATETIME | NOT NULL | Creation timestamp |
| `completed_at` | DATETIME | NULLable | Completion timestamp |
| `cancelled_at` | DATETIME | NULLable | Cancellation timestamp |
| `created_by` | INT | INDEX, FK → users.id | User who created the transfer |
| `updated_at` | DATETIME | NULLauto-on-update | Last update timestamp |

**Indexes**: PRIMARY KEY(id), UNIQUE(code_hash), INDEX(status), INDEX(sender_id), INDEX(receiver_id), INDEX(code_attempts), INDEX(code_blocked_until)

**Validation Rules**:
- Quantities in items_json MUST NOT exceed sender's current available balance at creation
- `status` can only be: pending, completed, cancelled
- `code_attempts` incremented on each failed entry; blocked if ≥ 5 and `code_blocked_until` > now
- `reserved_qty` recomputed on creator edit, revalidated against available balance
- Cost snapshotted from `item_prices` at creation; never derived from selling price later

## Entity: Settlement

Settlements represent goods or cash differences recorded for reps. Separate feature, out of scope for transfer-by-code but referenced here.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, AUTO_INCREMENT | Unique settlement ID |
| `rep_id` | INT | INDEX, FK → reps.id | Rep the settlement is for |
| `type` | ENUM('goods','cash') | NOT NULL | Type of settlement |
| `description` | VARCHAR(255) | NOT NULL | Reason/description for settlement |
| `quantity` | DECIMAL(18,4) | NULLable | Goods quantity (for 'goods' type) |
| `value` | DECIMAL(18,4) | NOT NULL | Value at settlement price (selling price from price list) |
| `cash_difference` | DECIMAL(18,4) | NULLable | Cash difference amount (for 'cash' type) |
| `reason` | VARCHAR(255) | NOT NULL | Why the settlement was recorded |
| `recorded_by` | INT | INDEX, FK → users.id | Who recorded the settlement |
| `status` | ENUM('pending','recorded') | NOT NULL DEFAULT 'pending' | Settlement status |
| `created_at` | DATETIME | NOT NULL | Creation timestamp |
| `recorded_at` | DATETIME | NULLable | When the settlement was finalized |

**Indexes**: PRIMARY KEY(id), INDEX(rep_id), INDEX(type), INDEX(status)

**Validation Rules**:
- `value` snapshotted from customer's price list (`price_list_id` → `item_prices`) at settlement time
- Difference between selling price and cost recorded in separate "cash difference" account, NOT as revenue
- Surplus goods enter rep's warehouse without collection/harvesting
- Shortage becomes rep debt at selling price, collectible per sales manager/accountant decision

## Entity: Transfer Notification

Instant notifications for transfer events. MUST NOT contain the secret code.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, AUTO_INCREMENT | Unique notification ID |
| `transfer_order_id` | INT | INDEX, FK → transfer_orders.id | Related transfer order |
| `recipient_type` | ENUM('rep','warehouse_master') | NOT NULL | Who receives the notification |
| `recipient_id` | INT | INDEX | ID of the recipient rep or warehouse master |
| `title` | VARCHAR(100) | NOT NULL | Notification title (Arabic) |
| `message_body` | TEXT | NOT NULL | Notification message (Arabic, may include voucher #, items, quantities - NO code) |
| `is_read` | TINYINT | DEFAULT 0, INDEX | Read status (0=unread, 1=read) |
| `read_at` | DATETIME | NULLable | When mark-as-read occurred |
| `created_at` | DATETIME | NOT NULL | Creation timestamp |

**Indexes**: PRIMARY KEY(id), INDEX(transfer_order_id), INDEX(recipient_type, recipient_id), INDEX(is_read)

**Notification Triggers**:
- On transfer creation: title="تحويل جديد", message includes voucher #, sender, items, quantities
- On transfer completion: title="تم إتمام تحويل", message includes transfer #, both parties notified, no code
- On transfer cancellation: title="إلغاء تحويل", message includes transfer #, reserved quantities released
- On code entry attempt: no notification (internal flow only)
- On creator edit: update notification to other party with updated items/quantities, no code

## Entity: Permission Code (RBAC)

Permission codes used by the RBAC system. These are constants defined in application code for future migration.

| Code | Description | Current Usage |
|------|-------------|---------------|
| `issue_voucher.create` | Permission to create issue vouchers (warehouse → rep) | Defined as constant, not yet enforced in RBAC model |
| `issue_voucher.receive` | Permission to receive/confirm issue vouchers | Defined as constant, not yet enforced in RBAC model |
| (other existing codes) | ... | Existing RBAC uses `requireRole` pattern; new codes to be added to `permissions` table via migration |

**Constants Definition** (in `config/permissions.js` or similar, as application constants):

```js
// Permission codes - defined as constants for RBAC and future migration
export const PERMISSIONS = {
  ISSUE_VOUCHER_CREATE: 'issue_voucher.create',
  ISSUE_VOUCHER_RECEIVE: 'issue_voucher.receive',
  // ... other existing permission codes
};
```

**Migration Note**: These codes should be added to the `permissions` table and `role_permissions` junction table in a future migration. Until then, authorization checks use `hasPermission(code)` which gracefully handles missing codes.

## Entity: Audit Log

All transfer/settlement actions recorded in audit log.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | INT | PRIMARY KEY, AUTO_INCREMENT | Unique audit log ID |
| `entity_type` | VARCHAR(50) | NOT NULL | e.g., 'transfer_order', 'settlement', 'code_entry' |
| `entity_id` | INT | NOT NULL | FK to the affected entity |
| `action` | VARCHAR(50) | NOT NULL | e.g., 'create', 'complete', 'cancel', 'code_enter', 'edit' |
| `actor_id` | INT | INDEX, FK → users.id | Who performed the action |
| `details_json` | JSON | NULLable | Before/after state, code attempts, etc. |
| `created_at` | DATETIME | NOT NULL | Timestamp |

**Indexes**: PRIMARY KEY(id), INDEX(entity_type, entity_id), INDEX(actor_id), INDEX(created_at)

## DECIMAL(18,4) Usage Summary

All monetary and quantity fields across all entities use `DECIMAL(18,4)` per AGENTS.md rules. Never use FLOAT or DOUBLE. In JavaScript, treat DECIMAL values as strings or integer minor units; never use parseFloat for ledger totals.

**Key areas where DECIMAL(18,4) is applied**:
- `transfer_orders.reserved_qty`, `items_json` quantities
- `settlements.value`, `settlements.quantity`
- `settlements.cash_difference`
- All audit log financial details
- Invoice item prices (snapshotted at creation)
- Customer balance calculations (read as string/integer minor units in JS)

## Relationships

- **Transfer Order ↔ User**: created_by → users.id (warehouse master who created)
- **Transfer Order ↔ Rep**: sender_id → reps.id (rep who sent), receiver_id → reps.id (rep who receives)
- **Transfer Order ↔ Warehouse**: receiver_id → warehouses.id (for warehouse→rep direction)
- **Settlement ↔ Rep**: rep_id → reps.id
- **Transfer Notification ↔ Transfer Order**: transfer_order_id → transfer_orders.id
- **Audit Log ↔ All entities**: entity_type + entity_id references any affected entity

## Idempotency Considerations

- Transfer creation uses `code_hash` for idempotency protection so retries do not duplicate entries
- On retry of transfer creation: check if transfer with same `code_hash` exists; if so, return existing transfer ID instead of creating new
- Settlement recording should also have idempotency: check if settlement for same `rep_id` + `type` + `reason` already exists; if so, return existing record
- All multi-table writes use `pool.getConnection()` with explicit `beginTransaction` / `commit` / `rollback`
- Connection pool from `config/db.js` is reused; no second connection configuration

## Migration: schema.sql + seed.sql

- New tables added to `database/schema.sql` in existing style
- Seed data updates in `database/seed.sql` include any default permission codes or status values
- Migration is idempotent: `CREATE TABLE IF NOT EXISTS` patterns for new tables; `INSERT ... ON DUPLICATE KEY UPDATE` for seed data
- Both `schema.sql` and `seed.sql` updated together in the same migration commit
- No orphan seed data; every seed entry references existing tables' primary keys