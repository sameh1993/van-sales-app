# Data Model: تغيير كلمة المرور

**Feature**: `008-change-password` | **Date**: 2026-12-17

## 1. Existing Tables (No Schema Changes Required)

All tables already exist in `database/schema.sql`. No `ALTER TABLE`, no new tables, no migration script required.

### 1.1 `users`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | INT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `username` | VARCHAR(100) | NOT NULL UNIQUE | اسم المستخدم للدخول |
| `password_hash` | VARCHAR(255) | NOT NULL | كلمة المرور المشفرة بـ bcryptjs |
| `role` | ENUM(...) | NOT NULL | دور المستخدم (فترة انتقالية) |
| `is_active` | TINYINT(1) | NOT NULL DEFAULT 1 | حالة التفعيل |

### 1.2 `audit_log`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `id` | BIGINT UNSIGNED | AUTO_INCREMENT PRIMARY KEY | المعرف |
| `actor_user_id` | INT UNSIGNED | NULL, FK → users(id) | مَن نفذ التغيير |
| `action` | VARCHAR(60) | NOT NULL | نوع الإجراء (مثل `user.password_change`، `user.password_set_by_admin`) |
| `entity_type` | VARCHAR(60) | NOT NULL | نوع الكيان (مثل `user`) |
| `entity_id` | BIGINT UNSIGNED | NULL | معرف المستخدم المستهدف |
| `before_data` | JSON | NULL | البيانات قبل التغيير |
| `after_data` | JSON | NULL | البيانات بعد التغيير (بدون قيمة كلمة المرور) |
| `created_at` | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | وقت التسجيل |

### 1.3 `sessions`

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| `sid` | VARCHAR(128) | NOT NULL PRIMARY KEY | معرف الجلسة |
| `sess` | JSON | NOT NULL | بيانات الجلسة (تحتوي على userId) |
| `expires` | DATETIME | NOT NULL | انتهاء الصلاحية |

---

## 2. No Schema Migration Required

Since `users`, `audit_log`, and `sessions` already exist with the required fields, no `database/migrations` script is needed for this feature.
