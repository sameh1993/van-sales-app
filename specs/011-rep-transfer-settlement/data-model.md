# Data Model: Rep Transfer and Settlement Management

## Entity: TransferOrder (Transfer Order)

**Description**: Inventory transfer request between warehouse and representative, or between representatives. Holds a temporary 6-digit verification code and reserves quantities during `pending` status.

**Fields**:
- `id`: BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
- `code`: CHAR(6) NOT NULL — temporary 6-digit verification code
- `status`: ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending'
- `sender_type`: ENUM('warehouse_master', 'rep') NOT NULL — who initiated the transfer
- `sender_id`: BIGINT UNSIGNED NOT NULL — ID of the sender (warehouse_master user id or rep id)
- `receiver_type`: ENUM('rep', 'warehouse') NOT NULL — who receives the transfer
- `receiver_id`: BIGINT UNSIGNED NOT NULL — ID of the receiver (rep id or warehouse id)
- `items`: JSON NOT NULL — array of {product_id, product_name, qty, unit} — items with quantities
- `reserved_qty`: DECIMAL(18,4) NOT NULL DEFAULT 0 — total quantity reserved on sender during pending
- `attempts`: INT UNSIGNED NOT NULL DEFAULT 0 — failed code entry attempt counter
- `blocked_until`: DATETIME — until when code input is blocked (after 5 failed attempts)
- `created_at`: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
- `completed_at`: DATETIME — when transfer was completed (null if pending/cancelled)
- `cancelled_at`: DATETIME — when transfer was cancelled (null if pending/completed)
- `audit_log_ref`: BIGINT UNSIGNED — reference to audit log entry for creation

**Relationships**:
- FK to users (sender_id when sender_type=rep, or created_by)
- FK to reps (sender_id when sender_type=rep, receiver_id when receiver_type=rep)
- FK to warehouses (receiver_id when receiver_type=warehouse)

**Indexations**:
- INDEX idx_code (code) — for code lookup during verification
- INDEX idx_sender_status (sender_id, status) — for finding pending transfers by sender
- INDEX idx_receiver_status (receiver_id, status) — for finding incoming transfers by receiver
- INDEX idx_created_at (created_at) — for chronological queries

**Validation Rules**:
- Qty in items must be > 0
- Qty must not exceed sender's current balance (checked at creation)
- Code must be exactly 6 digits (validated at entry)
- After 5 failed attempts, input blocked for 10 minutes (not cancelled)
- Quantities reserved on sender during `pending` status; released on completion or cancellation

## Entity: Settlement (Settlement Record)

**Description**: Record of difference between physical count and system balance for a rep's goods, and the accounting treatment thereof.

**Fields**:
- `id`: BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
- `rep_id`: BIGINT UNSIGNED NOT NULL — the rep this settlement applies to
- `type`: ENUM('goods', 'cash') NOT NULL — whether goods or cash difference
- `amount`: DECIMAL(18,4) NOT NULL — the difference amount
- `reason`: VARCHAR(255) NOT NULL — reason for shortage/surplus (e.g., "stock take discrepancy", "unrecorded return", "damage")
- `recorded_by`: BIGINT UNSIGNED NOT NULL — user id who recorded the settlement
- `status`: ENUM('recorded', 'reversed') NOT NULL DEFAULT 'recorded'
- `related_transfer_order_id`: BIGINT UNSIGNED — optional reference to related transfer order
- `cash_difference_recorded`: TINYINT(1) NOT NULL DEFAULT 0 — whether cash difference was separately recorded
- `created_at`: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
- `resolved_at`: DATETIME — when settlement was resolved/reversed (null if still recorded)

**Relationships**:
- FK to reps (rep_id)
- FK to users (recorded_by)
- Optional FK to transfer_orders (related_transfer_order_id)

**Indexations**:
- INDEX idx_rep_status (rep_id, status) — for finding rep's settlements
- INDEX idx_type (type) — for filtering by goods/cash
- INDEX idx_created_at (created_at) — for chronological queries

**Validation Rules**:
- Amount can be positive (surplus) or negative (shortage)
- If type='goods': enters rep's warehouse without cash collection (per spec A3)
- If type='cash': recorded as "cash difference" (not revenue), per spec A3
- Shortage (negative) → creates rep debt in dedicated "Reps' Debts" account
- Surplus (positive) → enters rep's warehouse without collection, per spec A3
- Must have valid reason (non-empty string)

## Entity: DayClose (Day Close for Rep)

**Description**: Daily summary and lock for a rep's activities. Once closed, no new visits or today's movements may be modified.

**Fields**:
- `id`: BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
- `rep_id`: BIGINT UNSIGNED NOT NULL — the rep this day close belongs to
- `date`: DATE NOT NULL — the calendar date being closed
- `activities_summary`: JSON — summary of today's activities:
  - `visits_count`: INT — number of visits today
  - `invoices_cash`: DECIMAL(18,4) — cash sales today
  - `invoices_credit`: DECIMAL(18,4) — credit sales today
  - `returns`: DECIMAL(18,4) — returns/merchandise returned today
  - `collections`: DECIMAL(18,4) — collections/today's payments received
  - `cash_due`: DECIMAL(18,4) — cash amount still due from rep today
  - `goods_due`: DECIMAL(18,4) — goods amount still with rep today
- `locked`: TINYINT(1) NOT NULL DEFAULT 0 — whether the day is closed
- `locked_at`: DATETIME — when the day was closed (null if not closed)
- `locked_by`: BIGINT UNSIGNED — user id who closed the day (null if not closed)
- `created_at`: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP

**Relationships**:
- FK to reps (rep_id)
- FK to users (locked_by)

**Indexations**:
- INDEX idx_rep_date (rep_id, date) — for finding day close by rep and date (unique constraint)
- INDEX idx_date (date) — for finding day close by date across all reps

**Validation Rules**:
- Unique (rep_id, date) — each rep has one day close per date
- Cannot unlock once closed without explicit admin action
- After lock: blocks new visit creation and modification of today's movements
- Summary cannot be modified after lock

## Entity: Notification (Instant Notification)

**Description**: Instant alert sent to the relevant party when a transfer, settlement, or other event occurs. Shows in header counter and screen-specific notifications.

**Fields**:
- `id`: BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
- `entity_type`: ENUM('transfer_order', 'settlement', 'voucher', 'return_voucher') NOT NULL — what entity triggered the notification
- `entity_id`: BIGINT UNSIGNED NOT NULL — the ID of the triggering entity
- `recipient_type`: ENUM('rep', 'warehouse_master') NOT NULL — who should receive the notification
- `recipient_id`: BIGINT UNSIGNED NOT NULL — the ID of the recipient (rep id or warehouse_master user id)
- `title`: VARCHAR(100) NOT NULL — short title (e.g., "إذن صرف جديد", "تحويل وارد", "تسوية جديدة")
- `message`: TEXT NOT NULL — detailed message in Arabic
- `is_read`: TINYINT(1) NOT NULL DEFAULT 0 — whether the recipient has read it
- `read_at`: DATETIME — when it was read (null if unread)
- `related_entity_id`: BIGINT UNSIGNED — optional reference to related entity (e.g., transfer order id)
- `created_at`: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP

**Relationships**:
- FK to reps (recipient_id when recipient_type=rep)
- FK to users (recipient_id when recipient_type=warehouse_master)

**Indexations**:
- INDEX idx_recipient_unread (recipient_id, is_read) — for finding unread notifications
- INDEX idx_entity_type (entity_type, entity_id) — for finding notifications by entity
- INDEX idx_created_at (created_at) — for chronological queries

**Validation Rules**:
- Title must be Arabic text
- Message must be Arabic text
- Either read or unread (not both)
- created_at must be set automatically

## Entity: AuditLog (Audit Log)

**Description**: Record of all transfer, settlement, and day-close actions for compliance and debugging. Required by constitution Principle III and VII.

**Fields**:
- `id`: BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
- `actor_user_id`: BIGINT UNSIGNED NOT NULL — user who performed the action
- `action`: ENUM('transfer_order_create', 'transfer_order_complete', 'transfer_order_cancel', 'settlement_record', 'settlement_reverse', 'day_close', 'day_unlock') NOT NULL — the action type
- `entity_type`: ENUM('transfer_order', 'settlement', 'rep', 'user') NOT NULL — what entity was acted upon
- `entity_id`: BIGINT UNSIGNED — the ID of the entity acted upon
- `before_data`: JSON — state before the action (nullable)
- `after_data`: JSON — state after the action (nullable)
- `ip_address`: VARCHAR(45) — request IP address (nullable)
- `user_agent`: TEXT — request user agent (nullable)
- `created_at`: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP

**Relationships**:
- FK to users (actor_user_id)

**Indexations**:
- INDEX idx_actor (actor_user_id) — for finding all actions by user
- INDEX idx_entity (entity_type, entity_id) — for finding actions on entity
- INDEX idx_action (action) — for finding all actions of type
- INDEX idx_created_at (created_at) — for chronological queries

**Validation Rules**:
- actor_user_id must reference existing user
- action must be one of the defined enum values
- either before_data or after_data must be present (usually both)
- ip_address and user_agent captured for security auditing

## Summary of Entities

| Entity | Key Fields | Primary Use |
|--------|-----------|-------------|
| TransferOrder | code, status, sender_id, receiver_id, items | Code-based transfer verification, pending status with quantity reservation |
| Settlement | rep_id, type, amount, reason, recorded_by | Goods/cash difference recording, rep debt at selling price, cash difference (not revenue) |
| DayClose | rep_id, date, activities_summary, locked | Daily summary, lock prevents today's modifications |
| Notification | entity_type, entity_id, recipient_type, title, message | Instant notifications to reps and warehouse masters |
| AuditLog | actor_user_id, action, entity_type, entity_id | Complete audit trail for all operations (constitution Principles III & VII) |

**Naming Convention**: All table names and column names in snake_case. Monetary fields DECIMAL(18,4). Enums use descriptive string values in Arabic where applicable (or English for code consistency, with Arabic UI labels separate).

**Relationship Pattern**: All entities use foreign keys to established tables (users, reps, warehouses). No circular dependencies. Soft deletes via status fields instead of hard deletes. Audit trail on all state-changing operations.