# Implementation Tasks: Rep Transfer and Settlement Management

**Feature**: 011-rep-transfer-settlement | **Branch**: `011-rep-transfer-settlement`

**Generated**: 2026-12-21 from design documents:
- `plan.md` â€” implementation plan structure
- `spec.md` â€” user stories with priorities P1/P2/P3
- `data-model.md` â€” 5 entities, fields, DECIMAL(18,4) constraints, relationships
- `contracts/api-contract.md` â€” 11 API endpoints, permission codes, request/response schemas
- `research.md` â€” research findings and decisions
- `quickstart.md` â€” 8 validation scenarios

> **Reconciliation 2026-12-21:** The code-based transfer tasks below are historical. `PROJECT_CONTEXT.md` 1.14.1 supersedes them: there is no secret code/hash/attempt counter/reject button; transfers are `pending` → `completed`/`cancelled` and completed only by the receiving party pressing «تأكيد». Day close (`1.13.9`) is a rep-only summary + lock; stocktake and cash matching stay with the warehouse keeper/accountant. T016 and T020 are already implemented; the items concerning codes remain only as historical references and must not be reintroduced.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [ ] T001 Create project structure per implementation plan (specs/011-rep-transfer-settlement/)
- [ ] T002 [P] Initialize Node.js project with Express 4, mysql2, bcryptjs, express-session, connect-flash, method-override
- [ ] T003 [P] Configure EJS with Bootstrap 5 RTL layout for back-office screens
- [ ] T004 [P] Setup Vue 3 + Quasar project structure for /app sales tier (frontend/ directory)
- [ ] T005 [P] Configure shared database connection pool in config/db.js (reuse existing; no second connection)
- [ ] T006 [ ] Setup authentication middleware (express-session with regenerate on login, bcryptjs password hash)
- [ ] T007 [P] Configure express-flash and connect-flash for session messages (Arabic RTL messages)
- [ ] T008 [ ] Create directory structure: routes/, routes/api/, controllers/, services/, models/, middleware/, views/, config/
- [ ] T009 [ ] Add .gitignore entries for public/app/, .env, node_modules/
- [ ] T010 [ ] Verify npm test (architecture guard) passes on clean build

**Checkpoint**: Setup complete â€” foundational tasks phase can begin, blocking all user story implementation

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**Ï‰ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T011 [P] [Foundational] Setup database schema: transfer_orders, settlements, transfer_notifications tables in database/schema.sql (DECIMAL(18,4) for all monetary/qty fields; no FLOAT/DOUBLE)
- [ ] T012 [P] [Foundational] Create Transfer Order model in models/transferOrderModel.js with: code generation (crypto.randomInt), code hash storage, attempt counter, 10-min block logic, reserved quantities, balance recheck, status enum (pending/completed/cancelled only), soft delete via status, snapshotted item costs
- [ ] T013 [P] [Foundational] Setup Arabic RTL validation utilities (check for LTR elements, verify all labels Arabic; per Principle VIII constitution)
- [ ] T014 [P] [Foundational] Implement audit log model in models/auditModel.js with: entity_type, entity_id, action, actor_id, details_json, created_at; parameterized queries only in models/
- [ ] T015 [P] [Foundational] Implement permission code constants: issue_voucher.create, issue_voucher.receive in config/permissions.js (as constants for future RBAC migration; graceful hasPermission() handling)
- [x] T016 [P] [Foundational] Create API route setup: routes/api/transferOrders.js, routes/api/settlements.js, routes/api/dayClose.js, routes/api/notifications.js (zero raw SQL in routesâ€”call controllers/services/models)
- [ ] T017 [P] [Foundational] Implement shared transaction wrapper: services/transaction.js with pool.getConnection(), beginTransaction, commit, rollback, finally conn.release(); enforce single-transaction boundary for all multi-table writes
- [ ] T018 [P] [Foundational] Implement code verification flow: model method verifyCode(code, storedHash, attempts, blockedUntil) returning {valid, newAttempts, blockedUntil, messageArabic}; 5 attempts â†’ block 10 min without cancel
- [ ] T019 [P] [Foundational] Create notification service: services/notificationService.js with emitNotification(transferOrderId, recipientType, title, messageBody, isRead) using existing session/flash mechanism; MUST NOT contain code in message_body
- [x] T020 [P] [Foundational] Implement day close lock model: models/dayCloseModel.js with hasOpenVisitsToday check, single-close-per-rep-per-day prevention, locked_at/locked_by fields, block new visit creation/modification after lock

**Checkpoint**: Foundation ready â€” user story implementation can now begin in parallel. All blocking prerequisites complete.

---

## Phase 3: User Story 1 - P1: Create Inventory Transfer with Code (Warehouse â†’ Rep)

**Goal**: warehouse master creates inventory transfer order from main warehouse to a representative, generating a 6-digit temporary code. Transfer held in `pending` status without moving inventory until code verified.

**Independent Test**: Can be fully tested by creating a transfer with code verification, delivering the value of controlled inventory movement.

- [ ] T021 [US1] [ ] Create Warehouse User model extension (if needed) â€” ensure user has warehouse.manage permission code
- [ ] T022 [US1] [ ] Implement POST /api/transfer-orders controller â€” receive {sender_type, sender_id, receiver_type, receiver_id, items: [{product_id, qty}]}; validate qty â‰¤ sender's current balance (recheck moment); snapshotted cost from item_prices; generate 6-digit code + hash; set status=pending; reserved_qty=total; return transfer order with code (plain shown once) + notification data; atomic transaction via services.transaction
- [ ] T023 [US1] [ ] Implement GET /api/transfer-orders/in-transit controller â€” list pending incoming transfers for a rep; query receiver_type filter optional; return {id, code, sender_name, sender_type, items, created_at, attempts, blocked_until}; permission: rep_daily_followup.view
- [ ] T024 [US1] [ ] Implement POST /api/transfer-orders/:id/verify-code controller â€” rep enters 6-digit code; verify code match + not blocked; increment attempts; if 5+ attempts and not blocked â†’ block input 10 min; if code correct â†’ move inventory out/in atomically in one transaction (services.transaction): decrease sender reserved_qty/balance, increase receiver balance; set status=completed; completed_at timestamp; clear code fields; audit log entry; notifications to both parties (no code in message); return {success, transfer_order, completed, notification}
- [ ] T025 [US1] [ ] Implement code entry UI in rep page (/app transfers screen) â€” code entry field, disabled after 5 failures, auto-block 10 min, success/banner messages Arabic RTL
- [ ] T026 [US1] [ ] Implement notification on transfer creation: title="ØªØ­ÙˆÙŠÙ„ Ø¬Ø¯ÙŠØ¯", message includes voucher #, sender, items, quantities (no code); header counter increments; session flash message
- [ ] T027 [US1] [ ] Implement notification on transfer completion: title="ØªÙ… Ø¥ØªÙ…Ø§Ù… ØªØ­ÙˆÙŠÙ„", message includes transfer #, both parties notified, no code; header counter increments; session flash message
- [ ] T028 [US1] [ ] Audit log entries: on transfer creation, code verification success, code verification failure, transfer cancellation; entity_type='transfer_order', details_json with actor, timestamp, before/after quantities

**Checkpoint**: User Story 1 fully functional and testable independently. Can stop here for MVP.

**Dependencies**: T011, T012, T015, T016, T017, T018, T019, T020

---

## Phase 4: User Story 2 - P1: Rep-to-Rep Transfer with Code

**Goal**: sender rep creates transfer to another rep; code shown to receiver; sender enters code to complete. Same code-based workflow as US1 but direction: repâ†’rep.

**Independent Test**: Can be tested by having two reps interact via code verification.

- [ ] T029 [US2] [ ] Implement POST /api/transfer-orders controller rep-to-rep variant â€” sender_rep_id, receiver_rep_id; same validation (qty â‰¤ sender balance); same code generation + hash + attempt counter + 10-min block; status=pending; reserved_qty set
- [ ] T030 [US2] [ ] Implement code display on sender page after creating rep-to-rep transfer â€” show 6-digit code to sender, instruction to share with receiver
- [ ] T031 [US2] [ ] Implement incoming transfers screen for receiver rep â€” list pending transfers from sender; show code entry field; permission: rep_daily_followup.view
- [ ] T032 [US2] [ ] Implement POST /api/transfer-orders/:id/verify-code for rep-to-rep â€” same verification logic as US1; after correct code: both reps notified; audit log; status=completed; inventory moved out/in one transaction
- [ ] T033 [US2] [ ] Implement notification on rep-to-rep transfer creation: title="ØªØ­ÙˆÙŠÙ„ Ø¬Ø¯ÙŠØ¯", message includes sender rep name, items, quantities (no code); header counter increments
- [x] T034 [US2] [ ] Implement notification on rep-to-rep transfer completion: title="ØªÙ… Ø¥ØªÙ…Ø§Ù… ØªØ­ÙˆÙŠÙ„", message includes transfer #, both parties notified, no code; header counter increments

**Dependencies**: T011, T012, T015, T016, T017, T018, T019, T020, T021, T022, T023, T024, T026, T027

---

## Phase 5: User Story 3 - P2: Instant Notifications for All Transfers

**Goal**: Any issued voucher, returned voucher, or rep transfer sends instant notification to the other party with voucher number, sender, items, quantities. Header counter updates.

**Independent Test**: Verify notifications appear for all transfer types with correct data.

- [x] T035 [US3] [ ] Implement notification on issue voucher creation â€” existing flow; verify title, message (voucher #, sender, items, quantities), header counter increment
- [ ] T036 [US3] [ ] Implement notification on return voucher creation â€” existing flow; verify title, message, header counter increment
- [ ] T037 [US3] [ ] Implement notification on transfer create (both US1 and US2) â€” already implemented in T026, T033; verify all three trigger correct notifications
- [ ] T038 [US3] [ ] Implement notification on transfer completion â€” already in T027; verify both parties receive, no code in message
- [ ] T039 [US3] [ ] Implement notification on transfer cancellation â€” title="Ø¥Ù„ØºØ§Ø¡ ØªØ­ÙˆÙŠÙ„", message includes transfer #, reserved quantities released; header counter updates
- [ ] T040 [US3] [ ] Implement GET /api/notifications/unread/count controller â€” return unread count for current authenticated user
- [x] T041 [US3] [ ] Implement GET /api/notifications/rep/:rep_id controller â€” list notifications marked read when viewed; is_read toggled on view; created_at timestamp
- [x] T042 [US3] [ ] Verify header counter on rep main page (/app) â€” badge updates when new notifications arrive; link navigates to notifications screen with correct filter

**Dependencies**: T011, T015, T016, T017, T018, T019, T026, T027, T033, T034

---

## Phase N: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories; final validation per quickstart.md

- [ ] T043 [P] [ ] Run quickstart.md validation scenarios (all 8 scenarios) on test port; verify no 500 errors in server output
- [ ] T044 [P] [ ] Arabic RTL verification on all new/modified screens per Principle VIII constitution â€” check for LTR elements, left-aligned text; verify all labels Arabic
- [ ] T045 [P] [ ] DECIMAL(18,4) compliance check â€” in JavaScript, all monetary values treated as strings or integer minor units; never parseFloat for ledger totals; audit each model/service that handles money
- [ ] T046 [P] [ ] Idempotency verification â€” run each transfer creation endpoint twice; confirm no duplicate entries; same code_hash returns existing transfer ID
- [ ] T047 [P] [ ] RBAC permission check â€” verify issue_voucher.create and issue_voucher.receive constants defined; hasPermission() handles missing gracefully; existing requireRole checks still work where applicable
- [ ] T048 [P] [ ] Error message Arabic consistency â€” all 400/403/422 responses use Arabic messages; no English stack traces exposed; 401 â†’ redirect to /login; 403 â†’ display error message beside field
- [ ] T049 [P] [ ] Audit log completeness â€” verify every transfer/create/complete/cancel triggers audit log entry with entity_type, entity_id, action, actor_id, details_json, created_at
- [ ] T050 [P] [ ] Quickstart scenario 3 verification â€” 5 failed code entries â†’ block 10 min without canceling transfer; reservations remain; transfer still pending after block expires
- [ ] T051 [P] [ ] Day close single-close verification â€” close day when visits open â†’ block with "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø¥Ù‚ÙØ§Ù„ Ø§Ù„ÙŠÙˆÙ… Ø¨ÙŠÙ†Ù…Ø§ Ù‡Ù†Ø§Ùƒ Ø²ÙŠØ§Ø±Ø§Øª Ù…ÙØªÙˆØ­Ø©"; re-open only by admin

**Checklist Format Verification**: Confirm ALL tasks follow the checklist format (checkbox, ID, story label where applicable, file path)

**Final Validation**: All user stories independently testable; no 500 errors; Arabic RTL consistent; DECIMAL(18,4) compliance; idempotent; audit logged.

### Dependencies Summary

| Phase | Dependencies | Blocks |
|-------|-------------|--------|
| Phase 1: Setup | None | â€” |
| Phase 2: Foundational | Phase 1 complete | All user stories |
| Phase 3: US1 | Phase 2 complete | â€” |
| Phase 4: US2 | Phase 2 complete, US1 tasks T021â€“T028 | â€” |
| Phase 5: US3 | Phase 2 complete, US1 tasks T026â€“T027, US2 tasks T029â€“T034 | â€” |
| Polish (Final) | All desired user stories complete | â€” |

### Parallel Opportunities

- All [P] marked tasks in each phase can run in parallel (different files, no dependencies on incomplete tasks)
- Once Foundation (Phase 2) completes, all three user stories (US1, US2, US3) can start in parallel by different team members
- Within each user story: models before services before endpoints; core implementation before integration
- All [P] tasks within a user story marked [P] can run in parallel (different files)
- Models within a story marked [P] can run in parallel
- Different user stories can be worked on in parallel by different team members

### Implementation Strategy: MVP First

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1 (MVP â€” warehouse â†’ rep transfer with code)
4. **STOP and VALIDATE**: Test User Story 1 independently against quickstart scenarios 1-3
5. Deploy/demo if ready (MVP complete for core transfer mechanism)
6. Add User Story 2 (rep-to-rep transfer)
7. Add User Story 3 (instant notifications across all transfer types)
8. Polish & cross-cutting concerns (phase final)
9. Full validation per quickstart.md all 8 scenarios

### Notes

- [P] tasks = different files, no dependencies on incomplete tasks; can run in parallel
- [US1], [US2], [US3] story labels map task to specific user story for traceability to spec.md
- Each user story should be independently completable and testable
- Verify tests fail before implementing (TDD approach recommended)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
- All Arabic text in UI/validation messages; RTL layout consistent with existing project conventions
- DECIMAL(18,4) for all monetary/quantity fields; JavaScript treats as strings/integer minor units
- No new npm packages or libraries without explicit approval; existing stack preserved

---

## Phase 7: 1.13.9 / 1.14 day-close and settlement split (current design)

- [x] T101 Backend day close: `models/dayCloseModel.js` + `controllers/dayClosesController.js` + `routes/api/dayCloses.js`; audit-only lock (`rep_day_close` / `day_closed`), no dedicated table, no balance/journal/cash movement.
- [x] T102 Block writes to a closed day inside transactions for visits, invoices, invoice lines, returns and collections via `dayCloseModel.assertDayOpen()`.
- [x] T103 RBAC: `day_close.create` for reps; `/api/settlements` and EJS settlement routes restricted to `rep_stocktake.review` / `cash_transfer.confirm`; migration `2026-12-21_day_close_permission.js`.
- [x] T104 Rep UI: `/app` settlement screen becomes a read-only daily summary with «إقفال اليوم»; no stocktake or cash-count inputs.
- [x] T105 Warehouse/accountant UI: settlement screen keeps stocktake and cash matching, with rep selection and audit entry per settlement.
- [x] T106 Settlement schema: `DECIMAL(18,4)` quantities, unique `(rep_id, settlement_date)` and `(settlement_id, item_id)`, migration `2026-12-21_settlement_schema_fix.js`.
- [ ] T107 Align legacy transfer screens/models with 1.14.1: remove remaining secret-code/locked/rejected flows and use confirmation-only `pending` → `completed`/`cancelled` (tracked separately from day close).
