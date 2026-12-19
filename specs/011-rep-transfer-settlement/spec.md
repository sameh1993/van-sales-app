# Feature Specification: Rep Transfer and Settlement Management

**Feature Branch**: `[011-rep-transfer-settlement]`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "تحويلات المخزون بين المخزن الرئيسي والمناديب، إقفال اليوم، وتسوية العجز في نظام منديب (Van Sales). المرجع: PROJECT_CONTEXT.md الأقسام 1.12.7 و1.13.7 و1.13.8 و1.13.9، وتعدّل ما يتعارض معها في 1.12.8 وقسم 4 وقسم 1 «التسوية».

1) إذن الصرف وإذن المرتجع (رئيسي ↔ مندوب)
- في صفحة أذون الصرف يوجد زر «إضافة إذن صرف». أمين المخزن وحده ينشئ إذن الصرف وإذن المرتجع.
- المندوب لا يبدأ رجوع بضاعة للرئيسي بنفسه.
- يحدد الأمين المخزن المرسل والمستلم والأصناف والكميات (لا تزيد عن رصيد المرسل). الحالة بعد الحفظ pending ولا يتحرك أي مخزون.
- يصل للمندوب إشعار فوري، ويظهر له في «تحويلات واردة» كود سري مؤقت من 6 أرقام. المندوب يراجع البضاعة، ولو تمام يسلّم الكود للأمين، والأمين يدخله فيكتمل التحويل ويتحرك المخزون ويتسجل في سجل التدقيق.
- لو فيه فرق يرفض المندوب بعدم تسليم الكود، ويلغي الأمين الإذن وينشئ إذنًا جديدًا. لا تعديل على إذن pending ولا قبول جزئي.
- الكود بلا مدة انتهاء، المُنشئ وحده يلغي، وبعد 5 محاولات خاطئة يتوقف الإدخال دقائق دون إلغاء الإذن. الكميات تُحجز على المرسل طول pending.

2) التحويل بين مندوبين
- المندوب المرسل ينشئ إشعار التحويل، والكود يظهر للمندوب المستلم، والمرسل entersه لإتمام التحويل. نفس قواعد الأمان أعلاه.
- لا يوجد أي نوع تحويل مخزون آخر؛ أي حركة بين مخزنين تتم بكود فقط.

3) الإشعارات
- أي إذن صرف أو مرتجع أو تحويل مندوب يرسل إشعارًا فوريًا للطرف الآخر (رقم الإذن، المرسل، الأصناف، الكميات)، مع عداد في الهيدر.
- إشعار عند إتمام التحويل (للطرفين) وعند إلغائه، وعند تسجيل عجز أو زيادة على المندوب. الإشعار لا يحتوي الكود نفسه.

4) إقفال اليوم (للمندوب فقط)
- شاشة تلخص اليوم: الزيارات، الفواتير، المرتجعات، التحصيلات، المبيعات كاش/آجل، الكاش المفروض، والبضاعة المفروض تبقى معه.
- لا يعدّل أي رصيد ولا يسجّل تسوية. لا يُقفل وفيه زيارة مفتوحة. بعد القفل لا زيارة جديدة ولا تعديل على حركات اليوم.

5) التسوية والعجز
- أمين المخزن يجرد بضاعة المندوب ويقارنها برصيد النظام، والفرق يُسجَّل كتسوية بضاعة. المحاسب يستلم النقدية، والفرق يُسجَّل كفرق نقدية.
- المندوب يرى الفرق المسجَّل عليه (قراءة فقط)، وكل تسوية في سجل التدقيق.
- العجز يتحول لمديونية على المندوب بسعر البيع، ويُسدَّد بفلوس أو ببضاعة. تحميله للمندوب أو للشركة قرار بصلاحية من مدير المبيعات أو المحاسب مع ذكر السبب. الزيادة تدخل مخزنه دون تحصيل.

6) كل الشاشات والرسائل بالعربي RTL."

## User Scenarios & Testing (mandatory)

### User Story 1 - P1: Create Inventory Transfer with Code (Warehouse → Rep)
**Description**: أمين المخزن creates an inventory transfer order from main warehouse to a representative, generating a temporary 6-digit code. The transfer is held in `pending` status without moving inventory until the code is verified.

**Why this priority**: This is the core transfer mechanism requested - the foundation for all rep-inventory interactions.

**Independent Test**: Can be fully tested by creating a transfer with code verification, delivering the value of controlled inventory movement.

**Acceptance Scenarios**:
1. **Given** warehouse has sufficient stock, **When** warehouse master creates transfer with quantities ≤ sender's balance, **Then** transfer is saved in `pending` status, inventory unchanged, 6-digit code generated, and notification sent to rep.
2. **Given** transfer in pending with code, **When** rep enters code in transfers screen, **Then** code verified, transfer completed, inventory moved, recorded in audit log.
3. **Given** rep refuses to give code, **When** master cancels transfer, **Then** transfer cancelled, no inventory change, new transfer can be created.
4. **Given** 5 failed code entries, **When** time elapsed, **Then** input stops minutes without canceling transfer.

### User Story 2 - P1: Rep-to-Rep Transfer with Code
**Description**: مندوب送出 creates transfer notification to another rep, 6-digit code shows to receiving rep, sender enters code to complete. Same security rules apply.

**Why this priority**: Second core transfer type - enables rep rep inventory movements as requested.

**Independent Test**: Can be tested by having two reps interact via code verification.

**Acceptance Scenarios**:
1. **Given** rep creates outbound transfer, **When** code generated and shown to receiving rep, **Then** receiving rep sees in incoming transfers, sender enters code to complete.
2. **Given** code entered by sender, **When** verified, **Then** inventory transferred, both reps notified, audit log entry created.
3. **Given** rep doesn't enter code, **When** time passes, **Then** transfer remains pending, quantities reserved on sender.

### User Story 3 - P2: Instant Notifications for All Transfers
**Description**: Any issued voucher, returned voucher, or rep transfer sends instant notification to the other party with voucher number, sender, items, quantities. Header counter updates.

**Why this priority**: Critical UX - users need immediate awareness of all transfer-related actions.

**Independent Test**: Verify notifications appear for all transfer types with correct data.

**Acceptance Scenarios**:
1. **Given** warehouse creates issue voucher, **When** created, **Then** rep receives notification with voucher #, sender, items, quantities, header counter increments.
2. **Given** rep creates inbound transfer, **When** code entered and transfer completed, **Then** warehouse master receives completion notification, both parties see audit log entry.
3. **Given** settlement recorded for rep, **When** recorded, **Then** rep sees difference in his view, audit log has entry, cash/accounting notified.

### User Story 4 - P2: Day Closing for Rep
**Description**: Rep sees summary screen: visits, invoices, returns, collections, cash/credit sales, cash due, goods due stays with him. No balance modification or settlement recording. Once closed, no new visits or today's movement edits allowed.

**Why this priority**: Operational requirement - day end process must be controlled and irreversible for the day's data.

**Independent Test**: Test day closing flow and verify lock prevents further today's modifications.

**Acceptance Scenarios**:
1. **Given** rep has today's activities, **When** rep opens day closing screen, **Then** summary of all today's movements displayed, no balance changes.
2. **Given** day closed, **When** rep tries to create new visit or modify today's movements, **Then** system blocks action, error message shown.
3. **Given** day closed, **When** audit log reviewed, **Then** closing event recorded, no further today's modifications possible.

### User Story 5 - P3: Settlement and Shortage Recording
**Description**: warehouse master counts rep's goods vs system balance, difference recorded as goods settlement. Accountant receives cash difference, recorded as cash difference. Rep sees his recorded difference (read-only), all settlements in audit log. Shortage becomes rep debt at selling price, collectible cash or goods. Decision by sales manager or accountant with reason. Increase goes to rep's warehouse without collection.

**Why this priority**: Financial accuracy and rep accountability - ensures shortages/settlements are properly documented and resolved.

**Independent Test**: Test settlement flow from counting to final resolution.

**Acceptance Scenarios**:
1. **Given** rep's goods counted vs system, **When** master records settlement, **Then** goods settlement logged, cash difference recorded, rep sees his difference read-only, audit log entry created.
2. **Given** shortage identified, **When** settled at selling price, **Then** rep debt created, collectible per sales manager/accountant decision with reason, increase to rep warehouse without collection.
3. **Given** surplus identified, **When** recorded, **Then** enters rep's warehouse without cash collection, audit log reflects increase.

### User Story 6 - P3: Arabic RTL UI Consistency
**Description**: All screens and messages in Arabic RTL layout consistent with existing project conventions.

**Why this priority**: Project mandate - all UI must be Arabic RTL, consistent with existing back-office and sales tier.

**Independent Test**: Verify all new screens render correctly in Arabic RTL.

**Acceptance Scenarios**:
1. **Given** new transfer screen, **When** displayed, **Then** all labels Arabic, layout RTL, Bootstrap 5 classes used, no left-aligned elements.
2. **Given** any error/success message, **When** shown, **Then** Arabic text, RTL flow, consistent with existing message styles.

## Clarifications
### Session 2026-12-19
- Q1: Is the selling price determined by the customer's price list (price_list_id → item_prices), or is it the basic unit price from the item master without price list lookup?
- A1: Selling price comes from customer's price list lookup (snapshotted), per accounting rule 15. This ensures consistency with invoice pricing and prevents price list changes from retroactively affecting settled debts.
- Q2: Should shortage debt for reps be recorded in a dedicated ledger account titled "Reps' Debts", or against the general receivables/payables framework?
- A2: Shortage recorded in dedicated "Reps' Debts" account, separate from customer receivables. This aligns with the project's existing pattern of separate tracking (e.g., separate warehouses per rep, one treasury per rep) and makes distinction between commercial debts and operational shortages explicit.
- Q3: When there's a difference between selling price and cost (in shortage/surplus settlements), should this difference be recognized as revenue, recorded as a separate penalty/fee line, or offset against inventory cost?
- A3: Difference recorded as separate "cash difference" (not revenue). Shortage → rep debt at selling price. Surplus → enters rep's warehouse without revenue/VAT. This aligns with accounting rules 10 and 17, and the project's existing treatment of rep transactions as internal company movements, not revenue-generating events.

### Session YYYY-MM-DD (future)
- [To be added for subsequent clarifications]

## Requirements (mandatory)

### Functional Requirements

- **FR-001**: System MUST allow warehouse master to create inventory transfer orders to reps with quantities not exceeding sender's current balance.
- **FR-002**: System MUST generate a temporary 6-digit code for each transfer, valid until master cancels or rep completes verification.
- **FR-003**: System MUST hold transfer in `pending` status without moving inventory until code is verified and entered.
- **FR-004**: System MUST send instant notification to receiving rep when transfer is created, showing voucher number, sender, items, and quantities.
- **FR-005**: System MUST display pending incoming transfers in rep's transfers screen with code entry interface.
- **FR-006**: System MUST allow rep to enter verification code, master to verify and complete, or cancel transfer.
- **FR-007**: System MUST reserve quantities on sender during `pending` status, released if transfer cancelled.
- **FR-008**: System MUST allow rep-to-rep transfers with same code-based workflow.
- **FR-009**: System MUST send instant notifications for all transfer types (issue/return/transfer) to relevant parties with header counter.
- **FR-010**: System MUST provide rep day-closing screen summarizing: visits, invoices, returns, collections, cash/credit sales, cash due, goods due.
- **FR-011**: System MUST lock further visit creation/modification of today's movements after day closing.
- **FR-012**: System MUST allow warehouse master to count rep's goods vs system balance and record settlement.
- **FR-013**: System MUST record cash difference when settlement involves cash, and mark as cash difference in audit.
- **FR-014**: System MUST record rep's shortage as debt at selling price (sourced from customer's price list lookup, snapshotted at creation per accounting rule 15), recorded in dedicated "Reps' Debts" account, collectible per authorized decision with reason.
- **FR-015**: System MUST allow increase in rep's warehouse stock (surplus) without cash collection, recorded in audit.
- **FR-016**: System MUST ensure all UI text is Arabic with RTL layout, consistent with existing project conventions.
- **FR-017**: System MUST record all transfer/settlement actions in audit log with appropriate entity reference.

### Key Entities

- **Transfer Order**: Inventory movement request between warehouse and rep, or between reps. Key attributes: code (6-digit temporary), status (pending/completed/cancelled), sender, receiver, items with quantities, created_at, completed_at (if completed).
- **Settlement**: Recording of difference between physical count and system balance for a rep. Key attributes: type (goods/cash), amount, reason, recorded_by, status, related_rep, audit_log_ref.
- **Day Close**: Daily summary and lock for a rep. Key attributes: date, included_activities (visits, invoices, returns, collections, sales), locked_at, locked_by, can_edit flag.
- **Notification**: Instant alert for transfer/settlement events. Key attributes: entity_type (transfer/settlement/voucher), entity_id, title, message, is_read, created_at, related_entity_ref.

## Success Criteria (mandatory)

### Measurable Outcomes

- **SC-001**: Users can create inventory transfer order in under 3 minutes from initiation to code generation.
- **SC-002**: System supports 50 concurrent transfer operations without errors or data inconsistency.
- **SC-003**: 95% of transfer codes are correctly entered and completed on first attempt by reps.
- **SC-004**: Day closing prevents 100% of today's movement modifications after lock is applied.
- **SC-005**: All transfer and settlement actions are recorded in audit log within 5 seconds of occurrence.
- **SC-006**: 100% of UI text is Arabic with correct RTL layout, with zero left-aligned or LTR elements in new screens.
- **SC-007**: After 5 failed code entries, input stops for 10 minutes without canceling the pending transfer.
- **SC-008**: Quantities are reserved on sender during `pending` status and correctly released/counted on completion or cancellation.

### Notes on Assumptions

- **Assumption about transfer scope**: Transfers are limited to warehouse master → rep and rep → rep movements only. Other inventory movements follow different flows (out of scope for v1).
- **Assumption about code validity**: 6-digit codes have no expiration time unless master manually cancels. System tracks failed attempts but does not auto-expire.
- **Assumption about audit requirements**: All transfer/settlement actions must be auditable, but the spec does not detail log retention policy or export capabilities.
- **Assumption about day closing**: "Today" means the current calendar day on the server date. Lock applies to that specific day's movements only.
- **Dependency on existing RBAC**: Authorization flows rely on existing role-permission system (issue in authorizationModel.js recently fixed). assumes `issue_voucher.approve` and similar permissions exist and are assigned.
- **Dependency on existing notification system**: Instant notifications assume the project's existing notification/infrastructure can deliver messages to reps (likely via session/flash or API signals). This spec defines the data/flow, not the implementation mechanism.

## Pre-Execution Hooks and Checks

- **Authorization fix**: Recent fix in `models/authorizationModel.js` removed references to non-existent `ur.is_active` and `rp.is_active` columns. System RBAC is functional.
- **Database considerations**: Ensure `user_roles`, `roles`, `role_permissions`, `permissions` tables have proper data migration completed (refer to migration `2026-12-09_rbac.js`).
- **UI convention**: All new screens must follow existing Arabic RTL Bootstrap 5 patterns, no React/TypeScript/ORM additions.
- **No new dependencies**: Implementation must use existing stack (Node/Express/MySQL/EJS/Bootstrap for back-office; Vue/Quasar for sales tier only).