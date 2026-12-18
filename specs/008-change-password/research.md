# Research: تغيير كلمة المرور

**Feature**: `008-change-password` | **Date**: 2026-12-17

## 1. Review of Existing Components

- **Decision**: Build on existing `models/userModel.js`, `controllers/usersController.js`, `routes/users.js`, `views/users/` already implementing user management.
- **Reason**: These components already implement user CRUD. Adding password change extends them without duplicating source of truth.
- **Rejected alternatives**: Rewriting user module from scratch, or creating parallel `repositories/` layer (constitutionally forbidden).

## 2. Password Change for Self (User)

- **Decision**: User enters current password + new password + confirmation. Server verifies current password against `password_hash` using `bcryptjs.compare`. Only updates the session user's password. No `user_id` accepted from the form.
- **Reason**: Section 1.13.3 requires current password validation and session-only updates. Prevents privilege escalation.
- **Rejected alternatives**: Accepting `user_id` from form (security risk), or not requiring current password (less secure).

## 3. Password Change by Admin

- **Decision**: Admin (with `users.manage` permission) can set a new password for any user from the user edit screen. The field is optional: if left empty, old password remains. After change, all user sessions are terminated. All changes logged in `audit_log` without the password value.
- **Reason**: Section 1.13.3 explicitly requires optional field, session termination, and audit logging without value.
- **Rejected alternatives**: Making field mandatory (violates 1.13.3), not terminating sessions (violates 1.13.3), logging password value (violates security).

## 4. Password Hashing

- **Decision**: Use `bcryptjs` (already in project dependencies) with minimum 6 characters. Password never stored or displayed as plaintext.
- **Reason**: Project already uses `bcryptjs` for login. Minimum 6 chars is reasonable default.
- **Rejected alternatives**: `argon2` or `scrypt` (not installed, would require new package).

## 5. Session Termination

- **Decision**: After admin changes another user's password, terminate all that user's sessions by deleting from `sessions` table where the user's sessions exist.
- **Reason**: Section 1.13.3 requires session termination after admin password change.
- **Rejected alternatives**: Not terminating sessions (violates 1.13.3), or forcing logout on next request only (less secure).

## 6. RTL and Mobile UI

- **Decision**: All EJS views Arabic RTL, mobile-friendly, consistent with existing screens. No English text visible.
- **Reason**: Constitution Principle VIII and Section 1.12.2.

---

## Decisions Summary

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| `bcryptjs` for hashing | Already in dependencies; constitution requires bcrypt | argon2/scrypt (new package) |
| Current password required for self-change | Prevents unauthorized change | Not required (less secure) |
| New password optional in admin edit | conform 1.13.3 "لو فاضي تفضل الكلمة القديمة" | Mandatory (violates 1.13.3) |
| Terminate sessions after admin change | conform 1.13.3 | Not terminating (violates 1.13.3) |
| Log in audit_log without value | conform constitution Principle III & 1.13.3 | Log value (violates security) |
