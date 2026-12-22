# Feature Specification: Rep Transfer and Settlement Management

**Feature Branch**: `[011-rep-transfer-settlement]`

**Created**: 2026-12-19

**Status**: Draft (clarified 2026-12-20 — transfer-by-code scope only). **Superseded by** `PROJECT_CONTEXT.md` sections 1.13.9 and 1.14.1: the secret-code flow is cancelled; the current design is confirmation-only (`pending` → `completed`/`cancelled`), with day close and settlement handled as described in 1.13.9.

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
2. **Given** transfer in pending with code (رئيسي ↔ مندوب), **When** warehouse master enters the code handed by rep, **Then** code verified, transfer completed, inventory moved in one transaction, recorded in audit log.
3. **Given** rep refuses to give code due to mismatch, **When** creator cancels transfer, **Then** transfer cancelled, reserved quantities released, no inventory movement, and creator creates a new transfer. No partial accept and no edit on pending transfer.
4. **Given** 5 failed code entries, **When** 10-minute block is active, **Then** code input is blocked temporarily without canceling transfer and without releasing reservation.

### User Story 2 - P1: Rep-to-Rep Transfer with Code
**Description**: المندوب المرسل ينشئ تحويلاً لمندوب آخر. الكود يظهر للمندوب المستلم، والمرسل هو من يدخله لإتمام التحويل. نفس قواعد الأمان.

**Why this priority**: Second core transfer type - enables rep rep inventory movements as requested.

**Independent Test**: Can be tested by having two reps interact via code verification.

**Acceptance Scenarios**:
1. **Given** sender rep creates outbound transfer, **When** saved, **Then** status is pending, no inventory moved, quantities reserved on sender, code shown to receiving rep, and receiving rep sees it in incoming transfers.
2. **Given** code entered by sender, **When** verified, **Then** inventory transferred, both reps notified, audit log entry created.
3. **Given** sender does not enter code, **When** time passes, **Then** transfer remains pending (no expiry), quantities remain reserved until creator cancels or correct code is entered.

### User Story 3 - P2: Instant Notifications for All Transfers
**Description**: Any issued voucher, returned voucher, or rep transfer sends instant notification to the other party with voucher number, sender, items, quantities. Header counter updates.

**Why this priority**: Critical UX - users need immediate awareness of all transfer-related actions.

**Independent Test**: Verify notifications appear for all transfer types with correct data.

**Acceptance Scenarios**:
1. **Given** warehouse creates issue voucher, **When** created, **Then** rep receives notification with voucher #, sender, items, quantities, header counter increments.
2. **Given** a transfer is completed by correct code entry, **Then** both parties receive completion notification (without code), inventory moved in one transaction, and audit log entry created.
3. **Given** settlement recorded for rep, **When** recorded, **Then** rep sees difference in his view, audit log has entry, cash/accounting notified.

### User Story 4 - P2: Day Closing for Rep (OUT OF SCOPE — separate feature)
**Description**: Rep sees summary screen: visits, invoices, returns, collections, cash/credit sales, cash due, goods due stays with him. No balance modification or settlement recording. Once closed, no new visits or today's movement edits allowed.

**Why this priority**: Operational requirement - day end process must be controlled and irreversible for the day's data.

**Independent Test**: Test day closing flow and verify lock prevents further today's modifications.

**Acceptance Scenarios**:
1. **Given** rep has today's activities, **When** rep opens day closing screen, **Then** summary of all today's movements displayed, no balance changes.
2. **Given** day closed, **When** rep tries to create new visit or modify today's movements, **Then** system blocks action, error message shown.
3. **Given** day closed, **When** audit log reviewed, **Then** closing event recorded, no further today's modifications possible.

### User Story 5 - P3: Settlement and Shortage Recording (OUT OF SCOPE — separate feature)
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
### Session 2026-12-20 (Owner decision — binding)
- Q: What is the only approved inventory transfer mechanism? → A: Temporary secret code only (PROJECT_CONTEXT.md 1.13.8/1.13.9/1.12.7). Any "accept/reject" flow, `in_transit`, or "pending issue voucher between warehouse and rep" is cancelled (conflicting text in 1.12.8/1.13.7 is superseded).
- Q: What transfer statuses are allowed? → A: `pending` → `completed` or `cancelled` only. No `received`, `rejected`, `pending_rep`, or `in_transit`.
- Q: When does inventory move? → A: No quantity moves on creation (pending). Stock moves (out/in) only at the moment the correct code is entered, in one transaction.
- Q: Who creates/enters the code by direction? → A: Main↔rep (issue or return): warehouse master creates only; rep cannot initiate return to main. Code is shown to rep after preparing goods; warehouse master enters the code. Rep-to-rep: sender creates; code shown to receiver; sender enters code.
- Q: What happens on quantity mismatch? → A: Rep does not hand over code; creator cancels and creates a new transfer. No partial accept, no edit of pending transfer.
- Q: What are code/security rules? → A: 6 random digits, stored as hash, no expiry. Only creator cancels. After 5 wrong attempts input is blocked for 10 minutes without cancelling transfer. Quantities reserved on sender during pending.
- Q: Is day close/settlement/shortage in scope? → A: Out of scope for this feature (separate feature). RBAC changes out of scope.
- Q: When recording rep shortage (separate settlement feature), which selling price should value the shortage quantity? ? A: Option B ? base/default price list price effective at settlement time, snapshotted on the settlement record (owner decision; accounting entry treatment still requires licensed Egyptian accountant confirmation before implementation).
- Q: When recording rep shortage as debt (separate settlement feature), should the debt be posted to a dedicated 'Reps' Debts' ledger account separate from customer receivables? ? A: Option A ? dedicated "???????? ??????" account (sub-ledger/control as designed) separate from trade customer receivables (owner decision; account code/name placement requires licensed Egyptian accountant confirmation before implementation).
- Q: When valuing rep shortage at selling price, how should the selling-vs-cost difference be recorded? ? A: Option A ? record the difference in a separate "??? ?????/????? ??? ???? ??????" account outside sales revenue (not sales revenue; transfer to rep is not a sale). Account code/name and tax treatment require licensed Egyptian accountant confirmation before implementation.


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
- **FR-002**: System MUST generate a temporary 6-digit numeric code for each transfer, store only its hash (never plain text), show the code only to the designated receiver page (per transfer direction rules), and keep it valid until completed or cancelled (no expiry).
- **FR-003**: System MUST hold transfer in `pending` status without moving any inventory until the correct code is entered. On correct code entry only, system MUST move inventory out/in atomically in one database transaction and set status to `completed`.
- **FR-004**: System MUST send instant notification to receiving rep when transfer is created, showing voucher number, sender, items, and quantities.
- **FR-005**: System MUST display pending incoming transfers in the receiving side's transfers screen. Code display/entry follows direction: main↔rep transfer is created by warehouse master and warehouse master enters the code after rep hands it over; rep-to-rep transfer is created by sender rep and sender rep enters the code. The rep MUST NOT initiate a return transfer to main warehouse.
- **FR-006**: System MUST allow only the creator to cancel or edit a pending transfer (before completion/cancellation). Edit is creator-only, runs in one transaction, revalidates sender available balance, recomputes reserved quantities, makes no inventory movement, generates a new code hash (invalidates old), resets failed-attempt counter and 10-minute block, sends an update notification to the other party listing updated items/quantities (no code), and records audit log before/after with actor and timestamp. Cancellation releases reserved quantities and makes no inventory movement. No partial acceptance.
- **FR-007**: System MUST reserve quantities on sender during `pending` status, recompute reservation on creator edit (revalidate against available balance), release on cancellation, and consume on successful completion. Reserved quantities MUST NOT exceed sender available balance at creation or edit.
- **FR-008**: System MUST support rep-to-rep transfers with the same code-based workflow: sender creates, code shown to receiver, sender enters code to complete.
- **FR-009**: System MUST send instant notifications for transfer create, creator edit (to other party, includes updated items/quantities, no code), completion (both parties), and cancellation, with header counter and an incoming-transfers section. Notifications MUST NOT contain the code.
- **FR-010**: (Out of scope for this feature) Day-close summary is handled by a separate feature.
- **FR-011**: (Out of scope for this feature) Day-close locking is handled by a separate feature.
- **FR-012**: (Out of scope for this feature) Settlement counting is handled by a separate feature.
- **FR-013**: (Out of scope for this feature) Cash difference settlement is handled by a separate feature.
- **FR-014**: (Out of scope for this feature / pending accounting decision) Shortage-to-debt accounting treatment requires confirmed decisions (valuation price basis, dedicated Reps' Debts account, and treatment of selling-vs-cost difference) before implementation.
- **FR-015**: (Out of scope for this feature) Surplus handling is handled by a separate feature.
- **FR-016**: System MUST ensure all UI text is Arabic with RTL layout, consistent with existing project conventions.
- **FR-017**: System MUST record all transfer/settlement actions in audit log with appropriate entity reference.

### Key Entities

- **Transfer Order**: Inventory movement request between main warehouse and rep, or between reps. Key attributes: code hash (6-digit code, hashed; plain code shown once to designated receiver), status (`pending`/`completed`/`cancelled` only), sender, receiver, items with quantities, reserved quantities, failed attempts / temporary block-until (10 min after 5 failures), created_by, created_at, completed_at/cancelled_at.
- **Settlement**: (Separate feature, out of scope here).
- **Day Close**: (Separate feature, out of scope here).
- **Notification**: Instant alert for transfer events. Key attributes: recipient, entity_type/entity_id (transfer), title, message/body, is_read, created_at. MUST NOT contain the secret code.

## Success Criteria (mandatory)

### Measurable Outcomes

- **SC-001**: Users can create inventory transfer order in under 3 minutes from initiation to code generation.
- **SC-002**: System supports 50 concurrent transfer operations without errors or data inconsistency.
- **SC-003**: 95% of transfer codes are correctly entered and completed on first valid attempt by the authorized entering party.
- **SC-004**: (Out of scope / separate feature) Day closing lock is verified in the day-close feature.
- **SC-005**: All transfer actions are recorded in audit log within 5 seconds of occurrence.
- **SC-006**: 100% of UI text is Arabic with correct RTL layout, with zero left-aligned or LTR elements in new screens.
- **SC-007**: After 5 failed code entries, input stops for 10 minutes without canceling the pending transfer.
- **SC-008**: Quantities are reserved on sender during `pending` status and correctly released/counted on completion or cancellation.

### Notes on Assumptions

- **Assumption about transfer scope**: Transfers are limited to main warehouse ↔ rep (created by warehouse master only) and rep → rep movements only. No other inventory transfer mechanism exists.
- **Assumption about code validity**: 6-digit codes have no expiration time. Only the creator cancels. After 5 failed attempts, input is blocked for 10 minutes without canceling the transfer or releasing reservation.
- **Assumption about audit requirements**: All transfer/settlement actions must be auditable, but the spec does not detail log retention policy or export capabilities.
- **Out of scope (confirmed 2026-12-20)**: Day closing, settlement, shortage accounting, and RBAC changes are separate features. This spec covers transfer-by-code and transfer notifications only.
- **Dependency on existing RBAC**: Authorization uses existing permission codes; no RBAC model changes in this feature. Missing permission codes (if any) are an implementation prerequisite handled separately.
- **Dependency on existing notification system**: Instant notifications assume the project's existing notification/infrastructure can deliver messages to reps (likely via session/flash or API signals). This spec defines the data/flow, not the implementation mechanism.

## Pre-Execution Hooks and Checks

- **Authorization fix**: Recent fix in `models/authorizationModel.js` removed references to non-existent `ur.is_active` and `rp.is_active` columns. System RBAC is functional.
- **Database considerations**: Ensure `user_roles`, `roles`, `role_permissions`, `permissions` tables have proper data migration completed (refer to migration `2026-12-09_rbac.js`).
- **UI convention**: All new screens must follow existing Arabic RTL Bootstrap 5 patterns, no React/TypeScript/ORM additions.
- **No new dependencies**: Implementation must use existing stack (Node/Express/MySQL/EJS/Bootstrap for back-office; Vue/Quasar for sales tier only).