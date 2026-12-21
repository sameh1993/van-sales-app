# Feature Specification: Rep Transfer Notifications and Dashboard Alerts

**Feature Branch**: `[012-rep-transfer-notifications]`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "التحويلات بتأكيد الطرف التاني (بدون كود)، والإشعارات، وتنبيه الصفحة الرئيسية للمندوب. المرجع: PROJECT_CONTEXT.md الأقسام 1.12.7 و1.13.8 و1.13.9 و1.14.1 و1.14.4. القسم 1.14 هو الأحدث ويتقدم عند التعارض.

1) إذن الصرف وإذن المرتجع (رئيسي ↔ مندوب)
- في صفحة أذون الصرف زر «إضافة إذن صرف». أمين المخزن وحده ينشئ إذن الصرف (رئيسي ← مندوب) وإذن المرتجع (مندوب ← رئيسي). المندوب لا يبدأ رجوع بضاعة للرئيسي.
- النموذج: المخزن المرسل والمستلم والأصناف والكميات (لا تزيد عن رصيد المرسل).
- بعد الحفظ الحالة pending ولا يتحرك أي مخزون. يصل المندوب إشعار، ويظهر الإذن في «تحويلات واردة» زر «تأكيد».
- المندوب يراجع البضاعة ويضغط «تأكيد»، فيتحرك المخزون (خصم من المرسل وزيادة في المستلم) في transaction واحد، والحالة completed، ويتسجل من أكّد ووقته. يُعاد فحص رصيد المرسل لحظة التأكيد.
- لا كود سري ولا محاولات إدخال. لا زر رفض ولا رفض بسبب.
- لو فيه فرق: المندوب لا confirms، والأمين يلغي الإذن (cancelled) وينشئ إذنًا جديدًا. لاConfirm جزئي ولا تعديل على إذن pending.
- المندوب المعني وحدها confirms، ولا أحد confirms نيابة عنه حتى الأدمن.
- الكميات تُحجز على المرسل طول pending.
- أذون الفوركاست المعتمدة تتولد draft وتمشي بنفس الآلية.

2) التحويل بين مندوبين
- المندوب المرسل ينشئ التحويل (الأصناف والكميات ≤ رصيده)، والمندوب المستلم يؤكده من «تحويلات واردة»، عندة يتحرك المخزون. المرسل وحده يلغيه قبل التأكيد.

3) الإشعارات
- إشعار فوري للطرف التاني عند إنشاء أي إذن صرف أو مرتجع أو تحويل، وفيه رقم الإذن والمرسل والأصناف والكميات.
- إشعار عند الإتمام (للطرفين) وعند الإلغاء. عداد في الهيدر، والإشعار يفتح صفحة التحويل، ويفضل غير مقروء لحد ما يُفتح.

4) تنبيه الصفحة الرئيسية للمندوب
- شريط/بطاقة واضحة أعلى الصفحة لما يكون عنده إذن صرف أو مرتجع أو تحويل بانتظار تأكيده، بالعدد حسب النوع (مثال: عندك إذن صرف واحد وتحويل واحد بانتظار التأكيد) ورابط مباشر لـ «تحويلات واردة».
- ظاهرًا لحد ما يتأكد أو يتلغى كل المعلّق، ويختفي لما لا يبقى شيء. المندوب يرى تنبيهاته فقط.

كل الشاشات والرسائل بالعربي RTL.
خارج النطاق: إقفال اليوم والتسوية والعجز، وRBAC."

## User Scenarios & Testing (mandatory)

### User Story 1 - P1: Rep-to-Rep Transfer Without Code Confirmation

**Description**: المندوب المرسل ينشئ تحويلاً لمندوب آخر دون الحاجة لإدخال كود سري، والمؤكّد هو المandelop المستلم من صفحته («تحويلات واردة»)، وعندها يتحرك المخزون (خصم من المرسل وزيادة في المستلم) في transaction واحد، والحالة completed.

**Why this priority**: هذا المطلب هو الاختلاف الرئيسي عن نظام الكود التقليدي، ويهدف لتمكين التحويلات السريعة مع الحفاظ على أمان المخزون.

**Independent Test**: Can be fully tested by having sender rep create transfer, receiver confirming from his page, and verifying inventory moved correctly.

**Acceptance Scenarios**:
1. **Given** sender rep creates outbound transfer without code, **When** saved, **Then** status is pending, no inventory moved immediately, quantities reserved on sender, and transfer appears in receiver's incoming transfers screen.
2. **Given** transfer in pending without code, **When** receiver clicks confirm from his page (incoming transfers), **Then** inventory transferred (out/in in one transaction), status completed, both parties notified, audit log entry created, and rep dashboard alert updated.
3. **Given** sender does not confirm, **When** time passes, **Then** transfer remains pending, quantities remain reserved until creator cancels or receiver confirms.

### User Story 2 - P1: Instant Notifications for All Transfer Types

**Description**: أي إذن صرف أو مرتجع أو تحويل يرسل إشعارًا فوريًا للطرف الآخر برقم الإذن والمرسل والأصناف والكميات، مع تحديث عداد في الهيدر.

**Why this priority**: التنبيهات الفورية هي جوهر تجربة المستخدم، والمستخدم يحتاج لمعرفة جميع الأنشطة المتعلقة بالتحويلات فور حدوثها.

**Independent Test**: Verify notifications appear for all transfer types (voucher, return, transfer) with correct data.

**Acceptance Scenarios**:
1. **Given** warehouse creates issue voucher, **When** created, **Then** rep receives notification with voucher #, sender, items, quantities, header counter increments.
2. **Given** a transfer is completed by receiver confirmation, **Then** both parties receive completion notification (without code), inventory moved in one transaction, and audit log entry created.
3. **Given** a transfer is cancelled, **Then** both parties receive cancellation notification, reserved quantities released, and header counter updated.

### User Story 3 - P2: Dashboard Alert for Rep Pending Items

**Description**: شريط/بطاقة واضحة أعلى صفحة الرئيسية للمندوب لما يكون عنده إذن صرف أو مرتجع أو تحويل بانتظار تأكيده، بالعدد حسب النوع، ورابط مباشر لـ «تحويلات واردة».

**Why this priority**: المندوب يحتاج رؤية مركزة لكل المعلقات تحتاج تأكيد، ويقل تكرار فتح صفحة التحويلات للتأكد.

**Independent Test**: Verify dashboard alert shows correct count and type, clicking link navigates to transfers screen with correct filter.

**Acceptance Scenarios**:
1. **Given** rep has 1 pending voucher and 1 pending transfer, **When** rep opens main page, **Then** dashboard shows badge with count "2" and breakdown, link navigates to transfers screen filtered to pending.
2. **Given** rep clicks the alert link, **When** navigated, **Then** transfers screen shows only pending items with correct filter applied.
3. **Given** rep confirms or cancels all pending items, **When** action completed, **Then** dashboard alert disappears (or updates to show remaining count).

### User Story 4 - P2: Notification on Transfer Completion/Cancellation

**Description**: إشعار عند الإتمام (للطرفين) وعند الإلغاء، مع عداد في الهيدر، والإشعار يفتح صفحة التحويل، ويفضل غير مقروء لحد ما يُفتح.

**Why this priority**: التأكد من إتمام أو إلغاء التحويل وإعلام الطرفين ليس تجربة مستخدم جيدة فحسب، بل ضروري للسجلات والمحاسبة.

**Independent Test**: Verify notifications appear for completion and cancellation, with correct data and header counter.

**Acceptance Scenarios**:
1. **Given** transfer completed by receiver confirmation, **Then** both parties receive completion notification (without code), header counter increments, notification opens transfer page unread.
2. **Given** transfer cancelled by creator, **Then** both parties receive cancellation notification, reserved quantities released, header counter updated.
3. **Given** notification marked read, **When** rep opens transfer page, **Then** notification state updates to read.

## Requirements (mandatory)

### Functional Requirements

- **FR-001**: System MUST allow rep-to-rep transfer creation without secret code, holding status pending until the receiver confirms from his page.
- **FR-002**: System MUST move inventory (out/in) atomically in one database transaction when receiver confirms, and set status to completed.
- **FR-003**: System MUST recheck sender's available balance at confirmation moment. If insufficient, the confirmation fails and the creator may cancel and create a new transfer.
- **FR-004**: System MUST send instant notification to receiving rep when transfer is created, showing items and quantities.
- **FR-005**: System MUST send instant notification to both parties when transfer is completed or cancelled.
- **FR-006**: System MUST display pending incoming transfers in the receiving side's transfers screen.
- **FR-007**: System MUST display dashboard alert on rep main page when he has pending items (vouchers/returns/transfers) needing confirmation, with count by type.
- **FR-008**: System MUST provide direct link from dashboard alert to transfers screen with correct filter applied.
- **FR-009**: System MUST NOT contain secret code in notification messages.
- **FR-010**: System MUST NOT allow anyone other than the creator or the receiver to confirm or cancel a pending transfer. The creator may cancel, and the receiver may confirm, a pending transfer.
- **FR-011**: System MUST reserve quantities on sender during pending status and release on cancellation or consume on completion.
- **FR-011**: System MUST ensure all UI text is Arabic with RTL layout, consistent with existing project conventions.

### Key Entities

- **Transfer Order**: Inventory movement request between reps. Key attributes: status (`pending`/`completed`/`cancelled` only), sender, receiver, items with quantities, reserved quantities, created_by, created_at, completed_at/cancelled_at. No code hash required.
- **Notification**: Instant alert for transfer events. Key attributes: recipient, entity_type/entity_id (transfer), title, message/body, is_read, created_at. MUST NOT contain the secret code (as none exists).
- **Dashboard Alert**: Rep main page alert showing count of pending items by type (vouchers/returns/transfers) with direct navigation link.

### Success Criteria (mandatory)

#### Measurable Outcomes

- **SC-001**: Users can create rep-to-rep transfer without code in under 2 minutes from initiation to completion.
- **SC-002**: System supports 50 concurrent transfer operations without errors or data inconsistency.
- **SC-003**: 95% of rep-to-rep transfers are successfully completed on first receiver confirmation attempt.
- **SC-004**: Dashboard alert correctly shows count of pending items and provides working navigation link.
- **SC-005**: 100% of notification messages are Arabic with correct RTL layout, and do not contain code (as none exists).
- **SC-005**: After receiver confirmation, inventory is moved and both parties notified within 3 seconds.
- **SC-006**: Quantities are reserved on sender during pending status and correctly released on cancellation or consumed on completion.
- **SC-007**: 100% of UI text is Arabic with correct RTL layout, with zero left-aligned or LTR elements in new screens.

### Assumptions

- **Assumption about transfer scope**: Transfers are limited to rep-to-rep movements only. No main↔rep transfers in this feature (handled by separate voucher feature).
- **Assumption about code**: No secret code exists for this transfer type; confirmation is done by the receiver (the other party) from his page only.
- **Assumption about audit requirements**: All transfer actions must be auditable, but the spec does not detail log retention policy or export capabilities.
- **Dependency on existing notification system**: Instant notifications assume the project's existing notification/infrastructure can deliver messages to reps.
- **Assumption about UI**: All new screens must follow existing Arabic RTL Bootstrap 5 patterns, no React/TypeScript/ORM additions.

### Pre-Execution Hooks and Checks

- **Authorization fix**: Recent fix in `models/authorizationModel.js` removed references to non-existent `ur.is_active` and `rp.is_active` columns. System RBAC is functional.
- **Database considerations**: Ensure proper data migration completed for notification and transfer tables.
- **UI convention**: All new screens must follow existing Arabic RTL Bootstrap 5 patterns, no React/TypeScript/ORM additions.
- **No new dependencies**: Implementation must use existing stack (Node/Express/MySQL/EJS/Bootstrap for back-office; Vue/Quasar for sales tier only).

### Mandatory Post-Execution Hooks

Check if `.specify/extensions.yml` exists in the project root.
- It does not exist, so no hooks are registered. Skip to Completion Report.

### Completion Report

- **SPECIFY_FEATURE_DIRECTORY**: `specs/012-rep-transfer-notifications`
- **SPEC_FILE**: `specs/012-rep-transfer-notifications/spec.md`
- **Checklist results**: Specification created and ready for planning phase
- **Readiness for next phase**: Ready for `/speckit.clarify` or `/speckit.plan`