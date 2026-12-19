# Tasks: Rep Transfer and Settlement Management

**Feature**: 011-rep-transfer-settlement  
**Input**: Design documents from `/specs/011-rep-transfer-settlement/`  
**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/  
**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.  
**Tests**: OPTIONAL - only include if explicitly requested.

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [ ] T001 Create project structure per implementation plan
- [ ] T002 Initialize Node.js project with Express 4, MySQL via mysql2, EJS, Bootstrap 5 RTL dependencies
- [ ] T003 [P] Configure linting and formatting tools (no new frameworks)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Setup database schema for transfer_orders, settlements, day_closes, notifications, audit_log tables (DECIMAL(18,4) for monetary fields)
- [ ] T005 [P] Implement authentication/authorization framework with RBAC (permission codes, not hardcoded role names)
- [ ] T006 [P] Setup API routing structure under /api/ for JSON API and / for EJS routes
- [ ] T007 Create base models following MVC pattern (all SQL in models/, services/ zero raw SQL)
- [ ] T008 Configure error handling and logging infrastructure (express-async-handler)
- [ ] T009 Setup environment configuration management (.env, config/db.js)
- [ ] T0010 [P] Implement Arabic RTL UI baseline (Bootstrap 5 RTL variables, consistent with existing EJS screens)

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - P1: Create Inventory Transfer with Code (Warehouse → Rep)

**Goal**: Warehouse master creates inventory transfer order to rep with 6-digit verification code, quantities reserved on sender, transfer held in pending status without moving inventory.

**Independent Test**: Can be fully tested by creating a transfer with code verification, delivering the value of controlled inventory movement.

- [ ] T011 [P] [US1] Create TransferOrder model in models/transferOrderModel.js (fields: code CHAR(6), status ENUM, sender_type, sender_id, receiver_type, receiver_id, items JSON, reserved_qty, attempts, blocked_until, created_at, completed_at)
- [ ] T012 [P] [US1] Implement transfer order creation service in services/transferService.js (validates qty ≤ sender balance, generates 6-digit code, reserves qty, sets pending status)
- [ ] T013 [US1] Create POST /api/transfer-orders endpoint in routes/api/transferOrders.js (validates input, checks permission can('warehouse.manage') or can('rep_daily_followup.view'), returns code and transfer ID)
- [ ] T014 [US1] Create GET /api/transfer-orders/in-transit endpoint in routes/api/transferOrders.js (lists pending incoming transfers for rep, permission can('rep_daily_followup.view'))
- [ ] T015 [P] [US1] Implement code verification service (validates 6-digit code against transfer order, increments attempts, blocks after 5 failures for 10 min, completes transfer on success)
- [ ] T016 [P] [US1] Create POST /api/transfer-orders/:id/verify-code endpoint in routes/api/transferOrders.js (code verification, returns success/failure with attempt count and block status)
- [ ] T017 [US1] Implement frontend code entry component in frontend/src/pages/TransferCodeEntry.vue (rep enters code, shows success/failure, handles 10-min block)
- [ ] T018 [US1] Implement TransferOrder view in views/issue_vouchers/ (warehouse master sees created transfer with code and reserved qty)

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently - warehouse master can create transfer, rep can enter code, transfer completes or blocks after 5 failures.

---

## Phase 4: User Story 2 - P1: Rep-to-Rep Transfer with Code

**Goal**: Rep sends transfer notification to another rep with 6-digit code, same code-based verification workflow.

**Independent Test**: Can be fully tested with two reps interacting via code verification, independently of warehouse operations.

- [ ] T019 [P] [US2] Create TransferOrder model extension for rep-to-rep transfers (sender_type=rep, receiver_type=rep, code same workflow)
- [ ] T020 [P] [US2] Implement rep-to-rep transfer creation service (sender rep creates outbound transfer, code generated, shown to receiving rep)
- [ ] T021 [P] [US2] Implement receiving rep code entry (sees inbound transfer in "in-transit" list, enters code to complete)
- [ ] T022 [US2] Implement rep-to-rep transfer completion (inventory transferred between reps, audit log entry, both notified)
- [ ] T023 [P] [US2] Implement frontend rep-to-rep transfer component in frontend/src/pages/RepToRepTransfer.vue

**Checkpoint**: At this point, User Story 2 should be fully functional and test independently - rep can send transfer to another rep via code, receiving rep enters code to complete.

---

## Phase 5: User Story 3 - P2: Instant Notifications for All Transfers

**Goal**: Any issued voucher, returned voucher, or rep transfer sends instant notification to the other party with voucher number, sender, items, quantities, with counter in header.

**Independent Test**: Verify notifications appear for all transfer types with correct data in header and screen-specific areas.

- [ ] T024 [P] [US3] Implement notification service in services/notificationService.js (sends flash message on transfer/settlement/voucher/return events)
- [ ] T025 [P] [US3] Create POST /api/notifications/unread/count endpoint in routes/api/notifications.js (returns unread count for current user)
- [ ] T026 [P] [US3] Create GET /api/notifications/rep/:rep_id endpoint in routes/api/notifications.js (lists notifications for rep, marks read on view)
- [ ] T027 [US3] Implement header counter update in layouts/header.ejs (increment on notification, display total)
- [ ] T028 [US3] Implement rep notification screen in frontend/src/pages/Notifications.vue (lists notifications with title, message, read/unread status)
- [ ] T029 [P] [US3] Implement settlement notification on settlement recording (flash message "تسوية جديدة للمندوب XX", audit log entry)
- [ ] T030 [P] [US3] Implement transfer completion notification (flash message "تم إتمام التحويل", both parties notified)

**Checkpoint**: At this point, User Story 3 should be fully functional - all transfer types send notifications, header counter updates, reps see notifications in their screen.

---

## Phase 6: User Story 4 - P2: Day Closing for Rep

**Goal**: Rep sees summary screen: visits, invoices, returns, collections, cash/credit sales, cash due, goods due. No balance modification or settlement recording. Once closed, no new visit can be created and no modification of today's movements allowed.

**Independent Test**: Test day closing flow and verify lock prevents further today's modifications.

- [ ] T031 [P] [US4] Implement DayClose model in models/dayCloseModel.js (fields: rep_id, date, activities_summary JSON, locked TINYINT, locked_at, locked_by, created_at)
- [ ] T032 [US4] Implement POST /api/day-close/rep/:rep_id/close endpoint in routes/api/dayClose.js (closes day, sets locked=true, locked_at, locked_by, notification)
- [ ] T033 [US4] Implement GET /api/day-close/rep/:rep_id endpoint in routes/api/dayClose.js (returns day close summary with activities)
- [ ] T034 [US4] Implement visit creation block: if day is locked, POST /visits returns 400 error "لا يمكن إنشاء زيارات جديدة بعد إقفال اليوم"
- [ ] T035 [US4] Implement today's movements modification block: any attempt to modify today's invoice/return/collection when locked shows error "لا يمكن تعديل movements بعد إقفال اليوم"
- [ ] T036 [US4] Implement day close view in frontend/src/pages/DayClose.vue (rep sees summary, clicks close, sees lock message)

**Checkpoint**: At this point, User Story 4 should be fully functional - rep can close day, summary shown, further modifications blocked with user-friendly message.

---

## Phase 7: User Story 5 - P3: Settlement and Shortage Recording

**Goal**: Warehouse master counts rep's goods vs system balance, difference recorded as settlement (goods or cash). Shortage becomes rep debt at selling price in "Reps' Debts" account. Surplus enters rep's warehouse without cash collection. Motzeev sees difference read-only, all settlements in audit log.

**Independent Test**: Test settlement flow from counting to final resolution.

- [ ] T037 [P] [US5] Implement Settlement model in models/settlementModel.js (fields: rep_id, type ENUM(goods|cash), amount DECIMAL(18,4), reason VARCHAR, recorded_by, status ENUM(recorded|reversed), cash_difference_recorded, related_transfer_order_id, created_at, resolved_at)
- [ ] T038 [US5] Implement POST /api/settlements endpoint in routes/api/settlements.js (records settlement, type=goods → enters rep warehouse without collection, type=cash → records as cash difference not revenue, rep debt at selling price)
- [ ] T039 [US5] Implement GET /api/settlements/rep/:rep_id endpoint in routes/api/settlements.js (returns rep's settlements, read-only for rep, full for master)
- [ ] T040 [US5] Implement rep settlement view in frontend/src/pages/RepSettlements.vue (rep sees his differences read-only, list of all settlements)
- [ ] T041 [P] [US5] Implement "Reps' Debts" account tracking (separate from customer receivables, deductible/surcharge per authorized decision)
- [ ] T042 [P] [US5] Implement cash difference NOT as revenue: verification that settlement with type=cash does NOT create revenue entry or affect income statement

**Checkpoint**: At this point, User Story 5 should be fully functional - settlement recorded, rep sees difference, cash difference not as revenue, debt tracking working.

---

## Phase 8: User Story 6 - P3: Arabic RTL UI Consistency

**Goal**: All screens and messages in Arabic RTL layout consistent with existing project conventions.

**Independent Test**: Verify all new screens render correctly in Arabic RTL.

- [ ] T043 [US6] Implement Arabic RTL verification on all new transfer/settlement/day close screens (visual RTL check, no LTR elements)
- [ ] T044 [US6] Ensure all labels, buttons, messages, errors in Arabic (consistency check against existing label catalog)
- [ ] T045 [P] [US6] Verify Bootstrap 5 RTL classes used correctly (text-end, float-end, ms-2/me-2 that flip in RTL)
- [ ] T046 [US6] Implement consistent form validation messages in Arabic (express-validator rules with Arabic messages, or Vuelidate on /app)
- [ ] T047 [US6] Audit all new screens against existing RTL patterns (compare with views/issue_vouchers/view.ejs, views/reports/ar_aging.ejs patterns)

**Checkpoint**: At this point, User Story 6 should be fully functional - all UI Arabic RTL, consistent with project conventions, zero left-aligned or LTR elements.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T048 [P] Documentation updates in specs/011-rep-transfer-settlement/ (update spec.md, data-model.md, api-contract.md with any changes)
- [ ] T049 Code cleanup and refactoring (ensure no duplicate code, consistent patterns across all phases)
- [ ] T050 [P] Performance optimization across all stories (DECIMAL(18,4) queries indexed, no N+1 queries, pagination on lists)
- [ ] T051 [P] Additional unit tests (if requested) in tests/unit/ for models and services
- [ ] T052 [P] Security hardening (RBAC permission checks on all new endpoints, CSRF validation, input sanitization)
- [ ] T053 [P] Run quickstart.md validation (execute all 7 validation scenarios, verify pass/fail status)
- [ ] T054 [P] Cross-tier verification: Ensure /app (Vue/Quasar) and EJS pages use same models and business rules, no duplicated logic

**Checkpoint**: All user stories complete and validated, system ready for deployment.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-8)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Or sequentially in priority order (P1 → P2 → P3)
- **Polish (Phase 9)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P1)**: Can start after Foundational (Phase 2) - May integrate with US1 but should be independently testable
- **User Story 3 (P2)**: Can start after Foundational (Phase 2) - May integrate with US1/US2 but should be independently testable
- **User Story 4 (P2)**: Can start after Foundational (Phase 2) - May integrate with US1/US2 but should be independently testable
- **User Story 5 (P3)**: Can start after Foundational (Phase 2) - May integrate with US1/US2/3/4 but should be independently testable
- **User Story 6 (P3)**: Can start after Foundational (Phase 2) - UI consistency, should be independently verifiable

### Within Each User Story

- Tests (if included) MUST be written and FAIL before implementation
- Models before services
- Services before endpoints
- Core implementation before integration
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (within Phase 2)
- Once Foundational phase completes, all user stories can start in parallel (if team capacity allows)
- All tests for a user story marked [P] can run in parallel
- Models within a story marked [P] can run in parallel
- Different user stories can be worked on in parallel by different team members

### Parallel Example: User Story 1

```bash
# Launch all models for User Story 1 together:
Task: "Create TransferOrder model in models/transferOrderModel.js"
Task: "Create TransferOrder service in services/transferService.js"

# Launch all endpoints for User Story 1 together:
Task: "Create POST /api/transfer-orders endpoint in routes/api/transferOrders.js"
Task: "Create GET /api/transfer-orders/in-transit endpoint in routes/api/transferOrders.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test User Story 1 independently
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 2 → Test independently → Deploy/Demo
4. Add User Story 3 → Test independently → Deploy/Demo
5. Add User Story 4 → Test independently → Deploy/Demo
6. Add User Story 5 → Test independently → Deploy/Demo
7. Add User Story 6 → Test independently → Deploy/Demo
8. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1
   - Developer B: User Story 2
   - Developer C: User Story 2/3
   - Developer D: User Story 4/5/3
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
- All monetary fields use DECIMAL(18,4) - no FLOAT/DOUBLE
- All SQL in models/ only, services/ zero raw SQL (enforced by check-architecture.js)
- Arabic RTL UI mandatory in both tiers per Principle VIII
- Arabic labels and RTL layout consistent with existing screens per Principle VIII
- Authorization: permission codes (not hardcoded role names), scope enforcement in model queries
- No hard-delete financial documents - use cancel/reverse status
- Posted entries immutable - correct with reversing entry, never UPDATE/DELETE
- Check accounting period before posting - closed period rejects new entries
- VAT input and VAT output in separate accounts; never netted in one line
- Rep warehouse is still company inventory - no revenue/COGS on transfer
- Price lists resolved from customers.price_list_id → item_prices, never trust unit_price from request
- Sales discounts as contra-revenue (4110), never expense; VAT on net after discount
- Promotion bonus = zero-price line (is_bonus=1), reduces stock, posts COGS, never creates revenue/VAT
- Price lists/promotions don't change inventory cost - cost from purchase cost method, not selling price
- Idempotency protection for automatic postings so retries don't duplicate entries
- Block negative stock by default; require explicit adjustment with reason and approval
- Audit trail on all state-changing operations (constitution Principles III & VII)