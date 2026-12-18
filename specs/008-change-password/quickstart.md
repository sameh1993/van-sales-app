# Quickstart & Validation Guide: تغيير كلمة المرور

**Feature**: `008-change-password` | **Date**: 2026-12-17

## 1. Prerequisites

- Node.js 18+ و MySQL/MariaDB مع بيانات الاتصال في `.env` (بدون مشاركة أي أسرار).
- **ممنوع** استخدام قاعدة الإنتاج `van_sales_system` للاختبار أو الترحيل التجريبي. استخدم قاعدة اختبار مستقلة مثل `van_sales_test_change_password` وبيانات اعتماد اختبار فقط.
- المنفذ الافتراضي للتطوير/الاختبار البديل: `3100` (لا تستخدم سيرفر المالك أو منفذه).
- جميع فحوص الصلاحيات والنطاق تُختبر بحسابات مختلفة (أدمن، مندوب، مستخدم عادي) وليس بحساب الأدمن فقط.
- لا توجد ترحيلات schema مطلوبة لهذا الميزة (جميع الجداول موجودة أصلاً).

## 2. Test Database Setup and Server Run

```powershell
$env:DB_NAME = 'van_sales_test_change_password'
$env:PORT = '3100'
node scripts/reset-test-db.js
```

In a second terminal:

```powershell
$env:DB_NAME = 'van_sales_test_change_password'
$env:PORT = '3100'
npm start
```

In a third terminal:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3100'
node scripts/check-pages.js
```

**Expected:**
- Login as `admin` succeeds (seed data: `admin` / `123456`).
- Pages `/users`, `/users/new`, `/users/1/edit` work without `500` errors.
- Every page HTML contains `dir="rtl"` and `lang="ar"` and no raw English text visible to users.
- No `500` errors in server output.

## 3. Acceptance Test Scenarios

### SC-001: User changes their own password

1. Login as any user (e.g., `sayed.rep` / `123456`).
2. Open «تغيير كلمة المرور» screen (EJS or /app).
3. Enter current password (correct), new password (6+ chars), and confirm.
4. Save.
5. **Expected**: Password updated. User can login with new password. Old password rejected. Change logged in `audit_log` without password value.

### SC-002: Wrong current password rejected

1. Login as a user.
2. Open «تغيير كلمة المرور».
3. Enter wrong current password.
4. **Expected**: System rejects with Arabic error message. No password change.

### SC-003: New password less than 6 chars rejected

1. Login as a user.
2. Open «تغيير كلمة المرور».
3. Enter new password less than 6 characters.
4. **Expected**: System rejects with Arabic error about minimum length.

### SC-004: Admin sets password for another user

1. Login as admin (with `users.manage` permission).
2. Open user edit screen for another user.
3. Enter new password in the optional field.
4. Save.
5. **Expected**: Target user's password updated. All their sessions terminated. Change logged in `audit_log` without password value.

### SC-005: Admin leaves password field empty

1. Login as admin.
2. Open user edit screen for another user.
3. Leave new password field empty.
4. Save.
5. **Expected**: Target user's old password remains unchanged.

### SC-006: Non-admin cannot change another user's password

1. Login as a non-admin user (e.g., rep).
2. Try to access `/users/:id/edit` for another user.
3. **Expected**: System rejects with Arabic error (403 FORBIDDEN).

## 4. Architecture Verification

```powershell
npm test
node scripts/check-architecture.js
```

**Expected:** Architecture guard passes — zero SQL outside `models/`.

## 5. RTL / Mobile Verification

Open user edit and password change pages on mobile viewport (≤390px):
- RTL layout with `dir="rtl"` and `lang="ar"`.
- All labels, buttons, messages, errors in Arabic.
- Form fields touch-friendly.

## 6. Final Checklist

- [ ] `npm test` passes (architecture guard).
- [ ] `scripts/check-pages.js` passes on user pages.
- [ ] User can change own password with correct current password.
- [ ] Wrong current password rejected.
- [ ] New password < 6 chars rejected.
- [ ] Admin can set password for another user (optional field).
- [ ] Admin leaving field empty keeps old password.
- [ ] Sessions terminated after admin changes another user's password.
- [ ] All changes logged in `audit_log` without password value.
- [ ] Non-admin cannot change another user's password.
- [ ] All UI text Arabic, RTL, mobile-friendly.
