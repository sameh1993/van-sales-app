# Quickstart & Validation Guide: كود خط sier يدوي وإسقاط كود خط التوزيع

**Feature**: `009-manual-route-code` | **Date**: 2026-12-17

## 1. Prerequisites

- Node.js 18+ و MySQL/MariaDB مع بيانات الاتصال في `.env` (بدون مشاركة أي أسرار).
- **ممنوع** استخدام قاعدة الإنتاج `van_sales_system` للاختبار أو الترحيل التجريبي. استخدم قاعدة اختبار مستقلة مثل `van_sales_test_manual_route_code` وبيانات اعتماد اختبار فقط.
- المنفذ الافتراضي للتطوير/الاختبار البديل: `3100` (لا تستخدم سيرفر المالك أو منفذه).
- جميع فحوص الصلاحيات والنطاق تُختبر بحسابات مختلفة (مدير مبيعات، مشرف، أدمن) وليس بحساب الأدمن فقط.

## 2. Test Database Setup and Server Run

```powershell
$env:DB_NAME = 'van_sales_test_manual_route_code'
$env:PORT = '3100'
node scripts/reset-test-db.js
node database/migrations/2026-12-17_manual_route_code.js
```

In a second terminal:

```powershell
$env:DB_NAME = 'van_sales_test_manual_route_code'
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
- Pages `/routes`, `/routes/new`, `/routes/1/edit`, `/distribution-routes`, `/distribution-routes/new` work without `500` errors.
- Every page HTML contains `dir="rtl"` and `lang="ar"` and no raw English text visible to users.
- No `500` errors in server output.

## 3. Acceptance Test Scenarios

### SC-001: Create route with manual code

1. Login as admin or sales manager.
2. Open `/routes/new`.
3. Enter manual code (e.g., `CAIRO-01`), name, and select a rep.
4. Save.
5. **Expected**: Route created with code `CAIRO-01`. Same code appears in `warehouses.code` and `treasuries.code` for the rep. Route created in `route_assignments` with open assignment.

### SC-002: Auto-generate code when field empty

1. Open `/routes/new`.
2. Leave code field empty, enter name and select a rep.
3. Save.
4. **Expected**: Auto-generated code (e.g., `R000001`) used in routes/warehouses/treasuries.

### SC-003: Reject duplicate code

1. Try to create another route with code `CAIRO-01`.
2. **Expected**: System rejects with Arabic error message. No record created.

### SC-004: Reject invalid code format

1. Try to create route with code containing spaces or invalid characters (e.g., `CAIRO 01` or `CAIRO@01`).
2. **Expected**: System rejects with Arabic error explaining allowed format.

### SC-005: Reject code edit after movement

1. Register a stock/treasury movement on the route's warehouse/treasury (e.g., issue voucher).
2. Try to edit route code via `/routes/:id/edit`.
3. **Expected**: System rejects with Arabic error. Code field shows as read-only. Code remains unchanged.

### SC-006: Edit code before any movement

1. Create a new route with no movements.
2. Edit code to a unique new value.
3. **Expected**: Code updated in routes, warehouses, and treasuries together. Change logged in `audit_log`. If conflict, entire request rejected.

### SC-007: Distribution routes without code field

1. Open `/distribution-routes/new` and `/distribution-routes`.
2. **Expected**: No code field in form or table. Route identified by name + weekday + route_id only.

### SC-008: Idempotent migration

1. Run migration script twice.
2. **Expected**: No errors on second run. No duplicate changes. Existing route codes unchanged.

## 4. Architecture Verification

```powershell
npm test
node scripts/check-architecture.js
```

**Expected:** Architecture guard passes — zero SQL outside `models/`.

## 5. RTL / Mobile Verification

Open `/routes`, `/routes/new`, `/routes/1/edit`, `/distribution-routes`, `/distribution-routes/new` on mobile viewport (≤390px):
- RTL layout with `dir="rtl"` and `lang="ar"`.
- All labels, buttons, messages, errors in Arabic.
- Table scrolls horizontally on small screens.
- Form fields touch-friendly.

## 6. Final Checklist

- [ ] `npm test` passes (architecture guard).
- [ ] `scripts/check-pages.js` passes on `/routes*` and `/distribution-routes*` pages.
- [ ] Route created with manual code shows same code in warehouse and treasury.
- [ ] Auto-generated code used when field empty.
- [ ] Duplicate code rejected with Arabic message.
- [ ] Invalid code format rejected with Arabic message.
- [ ] Code edit after movement rejected with Arabic message.
- [ ] Code edit before movement updated in all three tables and logged in audit_log.
- [ ] Distribution routes screens have no code field.
- [ ] Idempotent migration runs twice without errors.
- [ ] All UI text Arabic, RTL, mobile-friendly.
