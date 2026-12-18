# Data Model: كود خط sier يدوي وإسقاط كود خط التوزيع

**Feature**: `009-manual-route-code` | **Date**: 2026-12-17

## 1. Existing Tables (No Schema Changes for Core Logic)

Tables `routes`, `warehouses`, `treasuries`, `distribution_routes` already exist in `database/schema.sql`. Changes required:
- Drop `code` column from `distribution_routes` (via idempotent migration)
- Ensure `UNIQUE` on `routes.code` (already exists per schema.sql)

### 1.1 `routes`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `code` | VARCHAR(30) | NOT NULL UNIQUE | كود خط السير الموحد (يطابق warehouses.code و treasuries.code) |
| `name` | VARCHAR(150) | NOT NULL | اسم خط السير |
| `rep_id` | INT UNSIGNED | NULL UNIQUE, FK → reps(id) | مندوب واحد لكل خط (1:1) |
| `is_active` | TINYINT(1) | NOT NULL DEFAULT 1 | حالة النشاط |
| `created_at` | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | |

### 1.2 `warehouses`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `code` | VARCHAR(20) | NOT NULL UNIQUE | كود المخزن (يطابق routes.code) |
| `type` | ENUM('main','rep','branch') | NOT NULL DEFAULT 'main' | نوع المخزن |
| `name` | VARCHAR(150) | NOT NULL | اسم المخزن |

### 1.3 `treasuries`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `code` | VARCHAR(20) | NOT NULL UNIQUE | كود الخزنة (يطابق routes.code) |
| `type` | ENUM('main','rep') | NOT NULL DEFAULT 'main' | نوع الخزنة |
| `rep_id` | INT UNSIGNED | NULL UNIQUE, FK → reps(id) | مندوب الخزنة |

### 1.4 `distribution_routes` (After Dropping `code`)

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `route_id` | INT UNSIGNED | NOT NULL, FK → routes(id) | خط السير التابع |
| `name` | VARCHAR(150) | NOT NULL | اسم خط التوزيع |
| `weekday` | TINYINT UNSIGNED | NOT NULL | 0=الأحد .. 6=السبت |
| `is_active` | TINYINT(1) | NOT NULL DEFAULT 1 | حالة النشاط |

**Note**: `code` column dropped per Section 1.13.5. Route identified by name + weekday + route_id.

### 1.5 `route_assignments`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | BIGINT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `route_id` | INT UNSIGNED | NOT NULL, FK → routes(id) | الخط |
| `rep_id` | INT UNSIGNED | NOT NULL, FK → reps(id) | المندوب |
| `from_date` | DATE | NOT NULL | تاريخ البداية |
| `to_date` | DATE | NULL | NULL = التعيين الحالي |

### 1.6 Related Tables (Read-Only References)

- **`warehouse_transactions`**: Ledger for stock movements (used to check if warehouse has movements before locking code)
- **`treasury_transactions`**: Ledger for treasury movements (used to check if treasury has movements before locking code)
- **`audit_log`**: Logs route code changes before any movement

---

## 2. Validation Rules

| Field | Rule |
|-------|------|
| `routes.code` | Required (or auto-generated if empty). Format: English letters, digits, `-`, `_` only, no spaces, max 20 chars. UNIQUE across routes/warehouses/treasuries. |
| `routes.code` edit | Rejected if warehouse/treasury has any movement. Before movement: editable, updated in all three tables together, logged in audit_log. |
| `distribution_routes.code` | Dropped. Not accepted in forms or API. |
| `distribution_routes.name` + `weekday` + `route_id` | Identifies the distribution route uniquely. |

---

## 3. No Schema Migration for Core Logic

No `ALTER TABLE` needed for `routes`, `warehouses`, `treasuries` (columns already exist). Only need:
- Idempotent migration to drop `code` from `distribution_routes`
- Ensure UNIQUE constraint on `routes.code` (already exists per schema.sql)
