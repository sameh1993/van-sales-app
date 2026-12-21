# API Contracts: Rep Transfer and Settlement Management

**Note**: This project uses Express.js with routes under `/` for back-office (EJS) and `/api/` for JSON endpoints served to the Vue/Quasar sales app at `/app`. All API contracts below follow the project's existing patterns.

## Base URL
- `GET /api/...` — JSON API endpoints for the sales tier (`/app`)
- All responses use `withCredentials: true` (session cookie authentication)
- 401 → redirect to `/login` on the Vue screen
- 403 → display permission error message

**Permission Codes (Constants for Future RBAC Migration)**:
- `issue_voucher.create` — constant for issue voucher creation permission; to be added to `permissions` table and `role_permissions` junction table in future migration
- `issue_voucher.receive` — constant for issue voucher receive/confirm permission; to be added to `permissions` table and `role_permissions` junction table in future migration
- Existing RBAC uses `requireRole` pattern; new codes gracefully handled by `hasPermission()` until migration

---

## 1. Transfer Orders API

### POST /api/transfer-orders
**Description**: Warehouse master or rep creates a new transfer order.

**Request Body**:
```json
{
  "sender_type": "warehouse_master|rep",
  "sender_id": "number",      // user id or rep id
  "receiver_type": "rep|warehouse",
  "receiver_id": "number",    // rep id or warehouse id
  "items": [
    {
      "product_id": "number",
      "product_name": "string",
      "qty": "number"           // > 0, must not exceed sender's balance
    }
  ]
}
```

**Response (201 Created)**:
```json
{
  "success": true,
  "transfer_order": {
    "id": "number",
    "code": "string",           // 6-digit verification code
    "status": "pending",
    "code_attempts": 0,
    "code_blocked_until": null,
    "reserved_qty": "number",
    "created_at": "string (ISO)"
  },
  "notification": {
    "title": "string",
    "message": "string"
  }
}
```

**Errors**:
- 400: "الكمية تتجاوز الرصيد المتاح" (qty exceeds available balance)
- 400: "يجب أن يكون الكود 6 أرقام" (code must be 6 digits)
- 403: "غير مصرح لك بإنشاء تحويل" (not authorized)

**Permissions**: `can('warehouse.manage')` or `can('rep_daily_followup.view')`. Note: new permission codes `issue_voucher.create` and `issue_voucher.receive` defined as constants for future RBAC migration (see data-model.md).


### POST /api/transfer-orders/:id/verify-code
**Description**: Rep enters verification code for an inbound transfer.

**Request Body**:
```json
{
  "code": "string"  // 6-digit code
}
```

**Response (200 OK)**:
```json
{
  "success": true,
  "transfer_order": { ... }, // updated status and fields
  "completed": true,
  "notification": { ... }
}
```

**Response (400 Invalid code)**:
```json
{
  "success": false,
  "error": "كود خاطئ",
  "attempts": number,       // current attempt count
  "blocked_until": "string|null" // null or ISO datetime when blocked 10min
}
```

**Response (422 Validation)**:
```json
{
  "success": false,
  "error": "حد أقصى 5 محاولات، سيتوقف الإدخال لمدة 10 دقائق دون إلغاء التحويل"
}
```

**Permissions**: `can('issue_voucher.view')` — rep viewing inbound transfers


### GET /api/transfer-orders/in-transit
**Description**: List pending incoming transfers for a rep.

**Query Parameters**:
- `receiver_type`: "rep" or "warehouse" (optional)

**Response (200 OK)**:
```json
{
  "success": true,
  "transfers": [
    {
      "id": "number",
      "code": "string",
      "sender_name": "string",
      "sender_type": "string",
      "items": [...],
      "created_at": "string",
      "attempts": number,
      "blocked_until": "string|null"
    }
  ]
}
```

**Permissions**: `can('rep_daily_followup.view')`


---

## 2. Settlements API

### POST /api/settlements
**Description**: Warehouse master records a settlement for a rep.

**Request Body**:
```json
{
  "rep_id": "number",
  "type": "goods|cash",
  "amount": "number",         // DECIMAL(18,4) — can be negative (shortage) or positive (surplus)
  "reason": "string"          // required, Arabic description
}
```

**Response (201 Created)**:
```json
{
  "success": true,
  "settlement": {
    "id": "number",
    "rep_id": "number",
    "type": "goods|cash",
    "amount": "number",
    "reason": "string",
    "status": "recorded",
    "cash_difference_recorded": true|false,
    "created_at": "string (ISO)"
  },
  "notification": {
    "title": "string",
    "message": "string"
  },
  "rep_debt_updated": true|false  // whether rep now has debt in "Reps' Debts" account
}
```

**Errors**:
- 400: "الفرقmust have reason" (reason required)
- 400: "لا يمكن تسجيل تسوية نقدية-negative amount without authorization" (cash difference without auth)
- 403: "غير مصرح لك بتسوية هذا المندوب" (not authorized for this rep)


### GET /api/settlements/rep/:rep_id
**Description**: Get all settlements for a rep (read-only for rep, full for master).

**Query Parameters**: None required

**Response (200 OK)**:
```json
{
  "success": true,
  "settlements": [
    {
      "id": "number",
      "type": "goods|cash",
      "amount": "number",
      "reason": "string",
      "status": "recorded|reversed",
      "cash_difference_recorded": true|false,
      "created_at": "string (ISO)",
      "resolved_at": "string|null"
    }
  ]
}
```

**Permissions**: Rep sees own settlements (read-only); warehouse master sees all.


---

## 3. Day Close API

### GET /api/day-close/rep/:rep_id?date=YYYY-MM-DD
**Description**: Get day close summary for a rep on a specific date.

**Query Parameters**: `date` = YYYY-MM-DD (optional, defaults to today)

**Response (200 OK)**:
```json
{
  "success": true,
  "day_close": {
    "id": "number",
    "rep_id": "number",
    "date": "YYYY-MM-DD",
    "activities_summary": {
      "visits_count": number,
      "invoices_cash": "number (DECIMAL)",
      "invoices_credit": "number (DECIMAL)",
      "returns": "number (DECIMAL)",
      "collections": "number (DECIMAL)",
      "cash_due": "number (DECIMAL)",
      "goods_due": "number (DECIMAL)"
    },
    "locked": true|false,
    "locked_at": "string|ISO|null",
    "locked_by": "number|null"
  }
}
```

**Errors**:
- 400: "لا يمكن تعديل movements بعد إقفال اليوم" — cannot modify after lock

**Permissions**: Rep sees own; warehouse master sees any.


### POST /api/day-close/rep/:rep_id/close
**Description**: Close the day for a rep (lock further modifications).

**Request Body**: None

**Response (200 OK)**:
```json
{
  "success": true,
  "day_close": { ... }, // updated with locked=true, locked_at, locked_by
  "notification": {
    "title": "تم الإقفال",
    "message": "لا يمكن إنشاء زيارات جديدة أو تعديل حركات اليوم"
  }
}
```

**Errors**:
- 400: "اليوم مغلَق بالفعل" — day already closed
- 403: "غير مصرح بالإقفال" — not authorized to close


### POST /api/day-close/rep/:rep_id/re-open (if needed)
**Description**: Re-open a closed day (admin only, with justification).

**Permissions**: Warehouse master or sales manager with `can('finance.manager')`


---

## 4. Notifications API (internal, session-flash based)

**Note**: Notifications use the existing session/flash mechanism, not a separate API. However, some notification data is available via API:

### GET /api/notifications/unread/count
**Description**: Get count of unread notifications for the current user.

**Response (200 OK)**:
```json
{
  "success": true,
  "unread_count": number
}
```

**Permissions**: Authenticated user


### GET /api/notifications/rep/:rep_id
**Description**: Get notifications for a rep (marked as read when viewed).

**Response (200 OK)**:
```json
{
  "success": true,
  "notifications": [
    {
      "id": "number",
      "title": "string (Arabic)",
      "message": "string (Arabic)",
      "is_read": true|false,
      "created_at": "string (ISO)",
      "entity_type": "string",
      "entity_id": "number"
    }
  ]
}
```

**Permissions**: Rep sees own notifications


---

## Contract Summary Table

| Endpoint | Method | Purpose | Auth Required | Permission |
|----------|--------|---------|---------------|------------|
| /api/transfer-orders | POST | Create transfer order | Yes | warehouse.manage / rep_daily_followup.view |
| /api/transfer-orders/:id/verify-code | POST | Verify code for inbound transfer | Yes | rep_daily_followup.view |
| /api/transfer-orders/in-transit | GET | List incoming transfers | Yes | rep_daily_followup.view |
| /api/settlements | POST | Record settlement (goods/cash) | Yes | warehouse.master |
| /api/settlements/rep/:rep_id | GET | List rep's settlements | Yes | rep (own), master (all) |
| /api/day-close/rep/:rep_id | GET | Get day close summary | Yes | rep (own), master (all) |
| /api/day-close/rep/:rep_id/close | POST | Close day for rep | Yes | warehouse.master |
| /api/day-close/rep/:rep_id/re-open | POST | Re-open closed day (admin) | Yes | sales_manager / finance_manager |
| /api/notifications/unread/count | GET | Unread count | Yes | authenticated |
| /api/notifications/rep/:rep_id | GET | List notifications | Yes | rep (own) |

**All responses** include `success: boolean` and Arabic error messages on failure. Success responses include relevant data. All monetary amounts are `DECIMAL(18,4)` as strings in JSON (per accounting rules). No `FLOAT` or `DOUBLE` used.

**Error response format**:
```json
{
  "success": false,
  "error": "رسالة الخطأ بالعربية"
}
```

**401 Unauthorized** → Vue redirects to `/login`
**403 Forbidden** → Display error message beside the relevant field