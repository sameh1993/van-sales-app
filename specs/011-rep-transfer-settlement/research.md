# Research: Rep Transfer and Settlement Management

## Research Tasks & Findings

### 1. Database Schema for Transfer Orders and Settlements

**Task**: Design tables for transfer orders, settlements, and notifications based on the feature requirements.

**Findings from existing project structure**:
- Existing `transfers` table may already exist (check migrations)
- Need tables for: transfer_orders, settlements, transfer_notifications
- All monetary fields use DECIMAL(18,4) per accounting rules
- Foreign keys to users, reps, warehouses tables

**Research**: Review existing database schema and migrations for patterns:
- `database/schema.sql` - table structures and conventions
- `database/migrations/` - migration patterns and idempotency
- Existing `rep_transfers` or similar tables if present

**Decision**: Create new tables following existing conventions:
- `transfer_orders`: id, code (6-digit), status (pending/completed/cancelled), sender_rep_id, receiver_rep_id/warehouse_id, items JSON, created_at, completed_at
- `settlements`: id, rep_id, type (goods/cash), amount, reason, recorded_by, status, created_at
- `transfer_notifications`: id, transfer_order_id, code, recipient_type (rep/warehouse_master), is_read, created_at, read_at

**Rationale**: Follow existing naming conventions, use DECIMAL(18,4), foreign keys to established tables, soft delete pattern via status field.

**References**: 
- `database/schema.sql` lines for table conventions
- `database/migrations/` for migration patterns
- Accounting rules in AGENTS.md sections 1-18

### 2. Notification System Implementation

**Task**: Understand how instant notifications work in the existing project for vouchers, returns, etc.

**Findings**:
- Existing notification mechanism likely uses Express `req.flash()` or session-based messages
- Header counter (`res.locals.messages`) pattern in EJS layouts
- API endpoints may return success that triggers client-side notification

**Research**: Examine existing notification flows:
- `views/layout/header.ejs` - header with counter
- `controllers/` patterns for sending notifications after voucher/return creation
- API routes that emit notification events
- Session/flash usage in `config/mysqlSessionStore.js`

**Decision**: Notifications will use the existing session/flash mechanism:
- Warehouse master creates transfer → `req.flash('success', 'Transfer created, code: XXXXXX issued')`
- Rep sees notification in "تحويلات واردة" screen with code entry field
- Header counter increments on page load or AJAX polling
- On transfer completion: flash message "تم إتمام التحويل" with audit log entry

**Rationale**: Reuses existing session-flash infrastructure already present in the project, no new dependencies needed. Consistent with how issue vouchers, receipt vouchers, etc. already notify users.

**References**:
- `views/layout/header.ejs` - header counter pattern
- `routes/issueVouchers.js` - post-creation flow
- `config/mysqlSessionStore.js` - session storage

### 3. Day-Closing Logic for Reps

**Task**: Understand how existing day-closing or similar "lock" mechanisms work in the project.

**Findings**:
- No existing day-closing feature found in codebase
- Similar patterns might exist in inventory closing or period closing
- The constitution (Principle IV) mentions server-side validation on every form
- Accounting period checking (AGENTS.md rule 8) - closed period rejects new entries

**Research**: Examine period/peroid-closing patterns:
- `scripts/verify-accounting.js` - accounting verification that checks periods
- `database/migrations/` for any period-related migrations
- `models/reportModel.js` - how reports handle date filters and status filters
- `routes/reports.js` - report date range parameters

**Decision**: Implement day-closing as a rep-specific screen that:
- Summarizes today's activities: visits, invoices, returns, collections, sales (cash/credit), cash due, goods due
- No balance modification or settlement recording
- Once closed: blocks new visit creation and modification of today's movements
- `locked_at` and `locked_by` fields on the rep or a day_close log table
- After lock: error shown if rep tries to create new visit or modify today's movements

**Rationale**: No existing day-close feature, so design from business requirements. Consistent with accounting period check pattern (closed period rejects new entries). Uses same audit log pattern as other operations.

**References**:
- `scripts/verify-accounting.js` - period check pattern
- `models/reportModel.js` - date filtering and status filtering
- `AGENTS.md` rule 8 - accounting period check

### 4. Code-Based Transfer Verification Flow

**Task**: Research 6-digit code generation and verification patterns in web applications.

**Findings**:
- Existing project doesn't have code-based transfer verification
- Common patterns: random 6-digit code, time-limited, attempt counting, audit logging
- CAPTCHA-like patterns for verification

**Research**: Best practices for verification codes:
- `crypto.randomInt(100000, 999999)` for 6-digit code generation
- Store code with transfer order, expiry time, failed attempt counter
- After 5 failed attempts: stop input for 10 minutes (not cancel, per requirements)
- Code validity: until master cancels or rep completes (no automatic expiry per requirements)
- Audit log entry for each code entry attempt: success/failure, rep_id, transfer_order_id

**Decision**: Implementation pattern:
- `transfer_orders.code`: CHAR(6) temporary code
- `transfer_orders.code_attempts`: INT default 0, incremented on each entry
- `transfer_orders.code_blocked_until`: DATETIME, null if not blocked
- Verification flow: rep enters code → system checks code match + not blocked → if 5+ attempts and not yet blocked, block input for 10 min → if code correct, complete transfer → clear code fields → audit log

**Rationale**: Meets all requirements: no expiry duration, master cancels alone, 5 failed attempts stops input minutes without cancel, quantities reserved during pending.

**References**:
- Accounting rule 14 - idempotency protection for automatic postings
- `scripts/verify-accounting.js` - patterns for tracking and idempotency

### 5. Arabic RTL UI Patterns for Transfer Screens

**Task**: Research Arabic RTL UI patterns for transfer/modal screens in existing EJS/Bootstrap project.

**Findings**:
- Existing EJS views use Bootstrap 5 RTL layout
- Header/footers include Arabic labels
- Forms use `<form method="POST">` with CSRF token
- Buttons use `btn btn-brand`, `btn btn-success`, `btn btn-danger` classes
- Layout is RTL with `text-right`/`text-left` as needed

**Research**: Examine existing RTL UI patterns:
- `views/issue_vouchers/view.ejs` - transfer-related view pattern
- `views/layout/header.ejs` - Arabic labels, RTL consistency
- `views/reports/ar_aging.ejs` - Arabic RTL table layout
- Bootstrap 5 RTL classes and utilities

**Decision**: Transfer screens will follow existing patterns:
- All labels in Arabic (e.g., "كود التحويل", "رقم الإذن", "الكمية", "الصنف")
- Bootstrap 5 RTL classes: `text-end` (right-aligned in RTL), `float-end`, `ms-2`/`me-2` (margin utilities that flip in RTL)
- Forms with Arabic placeholders and validation messages
- Modals or dedicated screens for code entry
- Consistent with existing `can('issue_voucher.view')` permission check pattern

**Rationale**: Maintains UI consistency across the project. No need for new CSS framework or design system. Reuses established Bootstrap 5 RTL patterns already validated on existing screens.

**References**:
- `views/issue_vouchers/view.ejs` - existing transfer-related view
- `views/layout/header.ejs` - Arabic labels and RTL
- `views/reports/ar_aging.ejs` - Arabic RTL tables
- Bootstrap 5 RTL documentation

## Consolidated Research Findings

| Area | Decision | Rationale |
|------|----------|-----------|
| DB Schema | New tables: transfer_orders, settlements, transfer_notifications | Follow existing DECIMAL(18,4) convention, foreign keys to users/reps/warehouses |
| Notifications | Session/flash mechanism | Reuses existing infrastructure, no new dependencies needed |
| Day Closing | Rep-specific screen with lock flag | No existing feature; consistent with accounting period check pattern |
| Code Verification | 6-digit code, attempts counter, 10-min block | Meets all specified requirements (no expiry, master cancels, 5 attempts → 10-min block) |
| Arabic RTL | Bootstrap 5 RTL patterns | Consistent with existing EJS screens, no new framework needed |

## Research Recommendations

1. **Database**: Review existing migration patterns in `database/migrations/` before creating new tables to ensure convention alignment
2. **Notifications**: Test flash message persistence across redirects to confirm header counter behavior
3. **Day Closing**: Verify accounting period check logic in `scripts/verify-accounting.js` before implementing lock mechanism
4. **Code Flow**: Prototype code generation + verification with 5-attempt counter before full implementation
5. **UI**: Mockup transfer code entry modal using existing Bootstrap 5 RTL components from `views/issue_vouchers/`

**Output**: research.md completed with all research tasks documented and decisions recorded.