# Research: تطبيق المبيعات الميداني

**Feature**: [spec.md](spec.md)  
**Date**: 2026-12-11

## Decisions

### 1. تطبيق واحد للمبيعات وواجهة الإدارة تبقى منفصلة

- **Decision**: استخدام تطبيق `frontend/` الحالي للمندوب والمشرف، وخدمات JSON تحت `/api`، وترك وظائف المكتب في EJS.
- **Rationale**: هذا هو قرار المالك في `PROJECT_CONTEXT.md` 1.8 ودستور المشروع؛ الشاشة لا تنفذ مرتين.
- **Alternatives considered**: نقل شاشات المبيعات إلى EJS أو إضافة تطبيق/Framework جديد — مرفوضان لمخالفتهما التقسيم المعتمد.

### 2. واجهة حديثة عبر Quasar الحالي

- **Decision**: تصميم موبايل أولًا باستخدام مكونات Quasar الحالية، بهوية موحدة، hierarchy واضح، أهداف لمس مناسبة، وحالات loading/empty/error/offline.
- **Rationale**: يحقق مطلب الواجهة الحديثة دون إضافة مكتبة أو CSS framework، ويلائم RTL والمندوب أثناء الحركة.
- **Alternatives considered**: Bootstrap أو UI kit جديد — مرفوضان بسبب constitution ومنع خلط الأطر.

### 3. زيارة التحصيل فقط

- **Decision**: الزيارة التي لا تنشئ فاتورة جديدة مسموحة؛ يجب ربط كل تحصيل بفاتورة/فواتير عليها رصيد.
- **Rationale**: المالك وافق سابقًا على «زيارة تحصيل فقط»، وتمت مزامنة القرار في `PROJECT_CONTEXT.md` 1.9 و1.10.
- **Alternatives considered**: اشتراط فاتورة جديدة في كل زيارة — يتعارض مع القرار السابق.

### 4. تكرار زيارة العميل

- **Decision**: لا يوجد unique constraint أو حد أسبوعي على العميل/المندوب. كل مناسبة زيارة سجل مستقل. إعادة استخدام زيارة مفتوحة للعميل في نفس اليوم تظل قاعدة منع التكرار الفوري الحالية.
- **Rationale**: طلب المالك السماح بأكثر من زيارة في الأسبوع، مع الحفاظ على السلوك الحالي لنفس اليوم.
- **Alternatives considered**: زيارة واحدة أسبوعيًا — مرفوض.

### 5. الجدولة

- **Decision**: فصل نوع الزيارة `scheduled/unscheduled` والموعد المخطط عن التنفيذ الفعلي. المالك أكد أن الأدمن يتحكم في إتاحة أنواع الزيارة، والمشرف يجدول لفريقه (`team`) ومدير البيع على النطاق الكلي (`all`)، والمندوب ينفذ الموعد المسند.
- **Rationale**: الدوران يديران الفريق والتارجيت، بينما المندوب هو المنفذ؛ لا يوجد قرار صريح حاليًا عن صلاحية الجدولة.
- **Alternatives considered**: تمكين كل مندوب من تعديل جدول الفريق أو قصر الجدولة على مدير المبيعات وحده — يحتاجان قرارًا صريحًا قبل التطبيق.

### 6. ترحيل الزيارة

- **Decision**: الإقفال نقطة الترحيل الوحيدة للآثار المترابطة، مع transaction واحدة وidempotency، حسب `PROJECT_CONTEXT.md` 1.9 وTODO الدستور.
- **Rationale**: يمنع ترحيلًا جزئيًا عند وجود فاتورة ومرتجع وتحصيل، ويثبت أرصدة المخزون والخزنة والعميل.
- **Alternatives considered**: إبقاء الترحيل عند حفظ كل مستند — يتعارض مع التصميم المعتمد.

### 7. تكامل الفاتورة

- **Decision**: `specs/002-sales-invoice/` مرجع تفصيلي للفوترة والتسعير والعروض وCOGS؛ هذه الخطة تغطي الدمج في رحلة الزيارة ولا تنسخ implementation rules.
- **Rationale**: تقليل التعارض وتكرار التصميم.
- **Alternatives considered**: مواصفة بيع ثانية — مرفوضة.

### 8. Offline والأسعار

- **Decision**: لا يسمح بإرسال `unit_price` موثوق من الجهاز ولا بتفعيل مزامنة الفواتير Offline قبل قرار مالك يضمن سعر البيع وقت إنشاء الفاتورة.
- **Recommended design to evaluate**: quote/version يجهزه الخادم أثناء الاتصال، يحفظه الخادم مع صلاحية واضحة، وتتحقق المزامنة منه ثم تحسب/تعتمد السعر على الخادم. يجب إثبات أن هذا لا يسمح بسعر قديم أو معدل قبل الاعتماد.
- **Rationale**: يحترم قاعدة الأسعار في `AGENTS.md` ويعالج التعارض في `PROJECT_CONTEXT.md` 1.8.
- **Alternatives considered**: الثقة بسعر أرسله العميل — ممنوع؛ إعادة التسعير بالسعر الجديد دون حفظ snapshot — قد تغير صفقة نفذها المندوب Offline.

### 9. الطباعة

- **Decision**: Web Bluetooth لأجهزة Chrome/Android المتوافقة، وfallback للإيصال المعروض/القابل للطباعة عند عدم الدعم. لا يمنع فشل الطابعة البيع.
- **Rationale**: مطابق لقرار المشروع، ويغطي اختلافات المتصفحات.
- **Alternatives considered**: اشتراط الطابعة لكل عملية — يوقف البيع عند تعذر الجهاز.

### 10. الحالة الحالية ونطاق الخطة

- **Observed**: صفحات Vue الموجودة: Forecast list/detail/form، Invoice list/form، Urgent Visits، وNotFound. الـAPI الحالي يركب forecasts/invoices/urgent-visits؛ لا يظهر في تركيب `routes/api/index.js` API للرئيسية أو الزيارات العامة أو settlement/remittance/targets.
- **Decision**: Phase 0 يعيد فحص كل feature وموديل ومigration بدل الاعتماد على عبارة «غير منفذ» قديمة في السياق.
- **Rationale**: الكود والوثائق تغيرا بعد كتابة تقارير الحالة؛ المطلوب إكمال الفجوات الحقيقية فقط.

## Sources Reviewed

- `PROJECT_CONTEXT.md` sections 1.5–1.11.
- `.specify/memory/constitution.md`.
- `AGENTS.md`.
- `specs/001-business-logic-requirements/implementation-phases.md`.
- `specs/002-sales-invoice/spec.md`, `plan.md`, `tasks.md`.
- `frontend/src/router/index.js`, `frontend/src/pages/`, `routes/api/index.js`, `database/schema.sql`.

## Phase 0 Execution Record — 2026-12-11

### Current implementation status

Status describes code found in this checkout; “present” does not mean the flow has passed end-to-end acceptance.

| Capability | Evidence in current code | Status | Next action |
|---|---|---|---|
| Session-backed Vue app and API identity/logout | `frontend/src/api/http.js`, `frontend/src/stores/auth.js`, `routes/api/index.js` (`/me`, `/logout`) | Present | Preserve; validate with the Phase 7 acceptance run. |
| Forecast list/detail/create/edit and API | `frontend/src/pages/Forecast*.vue`, `routes/api/forecasts.js` | Present, existing workflow | Reconcile approval scope with RBAC in T015–T018. |
| Invoice list/create and API | `frontend/src/pages/Invoice*.vue`, `routes/api/invoices.js` | Present, standalone flow | Integrate into a visit; do not treat as visit-close atomic posting. |
| Urgent visit assignment/completion | Urgent visits now open the same general visit record; completion calls the atomic visit close path | Implemented in part; manual API smoke confirmed assigned rep completes once | Continue the maintained role/team scope tests in T024. |
| Rep home dashboard | `/api/home`, `Home.vue`, `/home` router path, and rep home navigation | Implemented; API returned 200 for rep during test DB smoke | Review dashboard visually at mobile viewport. |
| Scheduled and unscheduled visit calendar | `visit_type`, `scheduled_for`, `visit.schedule`, admin `visit_modes`, EJS manager schedule, `/api/visits`, and Vue Visits/VisitDetail pages | Implemented in part; migration, mode toggle, create/reschedule/cancel/start/close exercised on test DB; authenticated visual acceptance remains | Add schedule cases to the maintained smoke script and inspect the mobile screens. |
| Repeat customer visits | No weekly unique constraint found; model's same-day open-visit reuse is the only deduplication behavior | Partially supported by current data shape | Add distinct scheduled instances and test weekly repeats in T019–T024. |
| Collection allocation / collection-only rule | Draft collection model, visit API and UI, receipt allocations, and close posting exist | Implemented in part; test DB API scenario posted receipt on close; add remaining rollback/idempotency and UX cases | Verify multiple invoice allocations, closed period, and rollback safety in T027–T031. |
| Invoice returns | Return draft model/API/UI links to original invoice and remaining quantities | Implemented in part; smoke flow covers returned quantity and posting | Add visit/API retry tests and verify the excess-credit policy in T026/T030. |
| Atomic visit close | Visit close posts invoice, receipt and return drafts in one transaction; legacy EJS smoke confirms invoice/return posting | Implemented in part; no injected mid-transaction failure test yet | Prove rollback and idempotent retry in T028–T029. |
| Daily rep settlement and cash remittance | Models, schema, and EJS routes exist; no corresponding routes mounted in `routes/api/index.js` or Vue pages found | Office flow present; field app missing | T032–T036. |
| Rep targets and supervisor follow-up | `rep_targets`, `targetModel.js`, and EJS target routes exist; no Vue/API feature mounted. RBAC presets include `target.set`, `rep_daily_followup.view`, and team scope support | Partially present | Verify achievement math and team query scope; then T037–T041. |
| Offline queue / PWA / printer | No IndexedDB queue, service worker, or printer implementation found in `frontend/src` | Missing | Block invoice sync until offline price policy is approved; T042–T047. |
| Modern mobile RTL experience | Vue 3/Quasar application and several sales pages exist; home and visit journeys are absent | Partially present | Establish shared visual rules in T006 and deliver Home in Phase 1. |

### Phase 0 decisions and gates

- **Confirmed:** collection-only visits are allowed when every receipt is allocated to an outstanding invoice. The authoritative project context and this research file agree; see `PROJECT_CONTEXT.md` 1.9–1.10.
- **Schedule permissions — owner decision implemented:** admin enables visit modes in settings; Sales Manager schedules at `all` scope, Supervisor at `team`, and the assigned Rep executes. `visit.schedule` is registered in seed/migration; scope still depends on the user's role assignment and team relationship.
- **Offline price — owner decision approved:** sync verifies `price_list_id` and price/promotion snapshot fingerprint. A changed fingerprint leaves the invoice awaiting review; client unit prices remain untrusted. Offline sync implementation remains pending.
- **Evidence limit:** `routes/api/index.js` and the schema/models were inspected statically. No staging performance run or field-device inventory was available, so no measured latency or device coverage is claimed; see `quickstart.md` for the baseline procedure and target.
- **Migration audit:** `database/migrations/2026-12-11_visit_posting.js` adds scheduled-visit fields, draft/idempotency columns and `visit.schedule`; it ran successfully on `van_sales_refactor` only. Production was not migrated.

