# Data Model: مسار الزيارة وتعديل السجلات وتصنيفات الفاتورة

**Feature**: `005-visit-flow-edit-categories` | **Date**: 2026-12-16

## 1. New Table: `item_categories`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `PRIMARY KEY` | المعرّف |
| `name` | `VARCHAR(100)` | `NOT NULL, UNIQUE` | اسم التصنيف بالعربية |
| `sort_order` | `INT` | `NOT NULL DEFAULT 0` | ترتيب العرض في الفاتورة |
| `is_active` | `TINYINT(1)` | `NOT NULL DEFAULT 1` | 1 = نشط ويظهر في الفاتورة، 0 = معطّل |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | تاريخ الإنشاء |

## 2. Modified Table: `items`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `category_id` | `INT` | `NULL DEFAULT NULL, INDEX idx_items_category (category_id)` | مرجع اختياري إلى `item_categories(id)` مع `ON DELETE SET NULL ON UPDATE CASCADE` |

## 3. Existing Entities Used (No Schema Change)

- **`visits`**: `status ENUM('scheduled','open','completed','cancelled')`. Enforces at most 1 `open` visit per `rep_id` across all entry points (`create`, `ensureOpenVisit`, `startScheduled`).
- **`invoices` / `invoice_items`**: `status` (`draft`, `active`, `cancelled`), `visit_id`, `customer_id`, `payment_type`, `invoice_no`. Drafts editable in `open` visits; posted (`active`) editable only in `open` visits via atomic reverse-and-repost (مع بقاء `customer_id` و`visit_id` و`invoice_no` مقفلة أثناء التعديل).
- **`customer_receipts` / `receipt_allocations`**: `status` (`draft`, `active`, `cancelled`), `visit_id`. Editable only when `visit.status === 'open'`.
- **`invoice_returns` / `invoice_return_items`**: `status` (`draft`, `active`, `cancelled`), `visit_id`. Editable only when `visit.status === 'open'`.
- **`audit_log`**: Records `invoice_draft_updated`, `invoice_posted_updated`, `collection_updated`, `invoice_return_updated` with `actor_user_id`, `entity_type`, `entity_id`, `before_json`, `after_json`.

## 4. Migration & Schema Synchronization

- **Migration**: `database/migrations/2026-12-16_item_categories.js` (idempotent: checks `INFORMATION_SCHEMA.TABLES` / `INFORMATION_SCHEMA.COLUMNS` before `CREATE TABLE` / `ALTER TABLE`, guarded by `ALLOW_PRODUCTION_MIGRATION=1`).
- **Schema**: `database/schema.sql` updated with `item_categories` and `items.category_id`.
- **Seed**: `database/seed.sql` updated with sample default categories (e.g., `مشروبات`, `مأكولات`, `منظفات`) using `INSERT IGNORE`.
