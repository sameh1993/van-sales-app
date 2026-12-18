# Data Model: مرتجع العميل بأكتر من صنف

**Feature**: `007-multi-item-return` | **Date**: 2026-12-17

## 1. Existing Tables (No Schema Changes Required)

All tables below already exist in `database/schema.sql`. No `ALTER TABLE`, no new tables, no migration script required.

### 1.1 `invoice_returns`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `return_no` | VARCHAR(30) | NOT NULL UNIQUE | رقم المرتجع (RET-YYYY-NNNNNN) |
| `invoice_id` | INT UNSIGNED | NOT NULL, FK → invoices(id) | الفاتورة الأصلية |
| `visit_id` | INT UNSIGNED | NULL, FK → visits(id) | الزيارة |
| `rep_id` | INT UNSIGNED | NOT NULL, FK → reps(id) | المندوب المنشئ |
| `customer_id` | INT UNSIGNED | NOT NULL, FK → customers(id) | العميل |
| `return_date` | DATE | NOT NULL | تاريخ المرتجع |
| `refund_type` | ENUM('cash','credit') | NOT NULL | كاش أو آجل conforme لنوع دفع الفاتورة |
| `treasury_id` | INT UNSIGNED | NULL, FK → treasuries(id) | خزنة المندوب (للكاش فقط) |
| `grand_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي المرتجع (مجموع السطور) |
| `tax_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي الضريبة |
| `status` | ENUM('draft','active','cancelled') | NOT NULL DEFAULT 'draft' | حالة الدورة الحياتية |
| `client_uuid` | CHAR(36) | NULL UNIQUE | معرف منع التكرار |
| `notes` | VARCHAR(255) | NULL | ملاحظات |
| `created_by` | INT UNSIGNED | NULL, FK → users(id) | منشئ المرتجع |
| `created_at` | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | |

**Business Rules:**
- `status` starts as `draft` at creation, transitions to `active` after posting, can be `cancelled` for logical cancellation.
- Return can be modified only when `status = 'draft'` (per 1.12.12).
- After posting to `active`, cannot be modified or cancelled except by reverse entry.

### 1.2 `invoice_return_items`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `invoice_return_id` | INT UNSIGNED | NOT NULL, FK → invoice_returns(id) ON DELETE CASCADE | إشعار المرتجع |
| `invoice_item_id` | INT UNSIGNED | NULL, FK → invoice_items(id) | سطر الفاتورة الأصلية |
| `item_id` | INT UNSIGNED | NOT NULL, FK → items(id) | الصنف |
| `qty` | DECIMAL(12,2) | NOT NULL | الكمية المرتجعة |
| `unit_price` | DECIMAL(18,4) | NOT NULL | سعر الوحدة من snapshot الفاتورة (line_total ÷ qty) |
| `stock_qty` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | الكمية المرتجعة للمخزون بوحدة الأساس |
| `line_total` | DECIMAL(18,4) | NOT NULL | المجموع الصافي للسطر |
| `tax_rate` | DECIMAL(9,4) | NOT NULL DEFAULT 0 | معدل الضريبة |
| `tax_total` | DECIMAL(18,4) | NOT NULL DEFAULT 0 | إجمالي الضريبة للسطر |

**Constraints:**
- `UNIQUE (invoice_return_id, invoice_item_id)` — prevents duplicate invoice item lines within the same return.
- `qty` must be ≤ (`invoice_items.qty` − `already_returned`) for the original invoice item line.

### 1.3 Related Tables (Read-Only References)

- **`invoices`**: `rep_id` (snapshot of selling rep), `payment_type` (cash/credit), `status`, `grand_total`.
- **`invoice_items`**: `invoice_id`, `item_id`, `qty`, `line_total`, `unit_price`, `stock_qty`.
- **`warehouse_transactions`**: Ledger for every stock movement (`sale_return` for customer returns).
- **`warehouse_current_stock`**: Instant balance per warehouse (updated on return).
- **`treasury_transactions`**: Ledger for every treasury movement (`sale_return_cash` for cash refunds).
- **`treasuries`**: `balance` instant balance per treasury.
- **`customers`**: `balance` customer balance (decreased for credit refunds).

## 2. Validation Rules

| Field | Rule |
|-------|------|
| `invoice_id` | Must be an active invoice (`status = 'active'`), owned by the creating rep (`invoices.rep_id = repId`), and contain returnable items. |
| `invoice_item_id` | Must reference an existing line in the same original invoice, and not be duplicated within the same return. |
| `qty` | Must be > 0 and ≤ (`invoice_items.qty` − `already_returned`) for the original invoice item line. |
| `unit_price` | Must equal `line_total ÷ qty` from the original invoice line (snapshot). Price from the form is ignored. |
| `refund_type` | Must equal `invoices.payment_type` (cash/credit). |
| `status` | `draft` = editable/cancellable; `active` = final, modifiable only by reverse entry; `cancelled` = logical cancellation. |

## 3. State Transitions

```text
draft ──(save/add lines)──▶ draft
draft ──(post/commit)─────▶ active
active ──(reverse entry)──▶ cancelled (logical, with reverse movements)
draft ──(cancel)──────────▶ cancelled (logical, no financial movements)
```

## 4. No Schema Migration Required

Since `invoice_returns` and `invoice_return_items` already exist with the required fields and constraints, no `database/migrations` script is needed for this feature. Schema changes are limited to ensuring the UNIQUE constraint `(invoice_return_id, invoice_item_id)` exists (verify via `information_schema` if adding programmatically).
