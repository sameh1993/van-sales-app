# Tasks: تطبيق المبيعات الميداني للمندوب والمشرف

**Input**: Design documents in `/specs/004-sales-field-app/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**تنظيم التنفيذ**: حسب رحلة المستخدم، على دفعات مستقلة. لا ينشأ framework اختبارات أو طبقة Services جديدة. كل migration/معاملة مالية تُراجع على قاعدة اختبار.

## Phase 0: Setup and Reconciliation

**Purpose**: تثبيت الحقيقة قبل لمس تدفقات المبيعات أو تكرار الموجود.

- [X] T001 مراجعة توثيق قرار زيارة التحصيل فقط في PROJECT_CONTEXT.md 1.9 و1.10 وresearch.md قبل بدء التنفيذ.
- [X] T002 جرد صفحات وواجهات API والموديلات والترحيلات الموجودة وتحديث مصفوفة الحالة في `specs/004-sales-field-app/research.md`.
- [X] T003 تثبيت صلاحيات الجدولة: مدير البيع `all` ومشرف المبيعات `team`، وإتاحة التنفيذ للمندوب المعيّن فقط، في `PROJECT_CONTEXT.md` والعقد.
- [X] T004 اعتماد سياسة سعر Offline: يتحقق الخادم من `price_list_id` وبصمة نسخة الأسعار والعروض، وتُعلّق الفاتورة للمراجعة عند اختلافها؛ موثقة في `PROJECT_CONTEXT.md` و`research.md`.
- [X] T005 تحديد أهداف وخطوات قياس baseline للأداء والأجهزة في `specs/004-sales-field-app/quickstart.md`؛ لا توجد نتائج قياس فعلية أو قائمة أجهزة في المستودع.

**Phase 0 gate:** قرارات T003 وT004 معتمدة وموثقة. مزامنة Offline تظل مشروطة بإكمال تدفق البيع أونلاين وسياسة تشغيل الطابور.

---

## Phase 2: Foundational App and UI Rules

**Purpose**: تأسيس تجربة مبيعات موحدة وحماية بيانات المستخدم قبل القصص.

- [X] T006 توثيق tokens وأحجام اللمس والتباين وحالات التحميل/الفراغ/الخطأ في `frontend/src/css/app.scss` مع الالتزام بهوية Quasar الحالية.
- [X] T007 مراجعة مسار الجلسة و401/403 وCSRF من `frontend/src/api/http.js` و`routes/api/index.js` وتثبيت قواعدها في `specs/004-sales-field-app/contracts/sales-field-api.md`.
- [X] T008 مطابقة صلاحيات المندوب والمشرف والنطاقات داخل `models/authorizationModel.js` و`specs/004-sales-field-app/research.md`؛ لا تستخدم role checks كبديل عن permission codes.
- [X] T009 توثيق اعتماد الفاتورة على `specs/002-sales-invoice/` وتحديد النواقص المشتركة في `specs/004-sales-field-app/plan.md` قبل إعادة تنفيذ أي منطق بيع.

**Checkpoint**: القرارات والحدود ثابتة؛ وكل قصة بعدها تستعمل النماذج والقواعد المشتركة.

---

## Phase 3: User Story 1 — الصفحة الرئيسية للمندوب (Priority: P1)

**Goal**: ملخص يومي حديث يختصر معرفة وضع المندوب وإجراءه التالي.

**Independent Test**: عرض بيانات مندوب ومشرف والتأكد من صحة النطاق، الحالات، والاستجابة على شاشة هاتف.

- [X] T010 [US1] إضافة ملخص قراءة للمخزون وخزنة المندوب ومبيعات اليوم من القيود المرحّلة في `models/reportModel.js`، ومديونية العملاء من دفتر الأستاذ الفرعي.
- [X] T011 [US1] إضافة `/api/home` و`/api/customer-debts` بصلاحيات المندوب ونطاقه في `controllers/dashboardController.js` وعقدهما في `specs/004-sales-field-app/contracts/sales-field-api.md`.
- [X] T012 [US1] إضافة `Home.vue` و`CustomerDebts.vue` لملخص المخزون والخزنة والمبيعات وروابط الفواتير والزيارات ومديونية العملاء، مع التحميل والفراغ والخطأ والبحث والصفحات.
- [X] T013 [US1] توجيه المندوب إلى Home وتحديث الملاحة وحماية الدخول بحسب صلاحيات التطبيق.
- [X] T014 [US1] إضافة قبول المرحلة الأولى للصفحة الرئيسية والبحث في الفواتير ومديونية العملاء إلى `specs/004-sales-field-app/quickstart.md` وتحديث عقود API.

---

## Phase 4: User Story 2 — الفوركاست ومتابعة الطلب (Priority: P1)

**Goal**: الحفاظ على رحلة الفوركاست الموجودة وربطها بتجربة المندوب والمشرف وصلاحياتهم الحالية.

**Independent Test**: ينشئ المندوب فوركاستًا، ويراجعه مشرف ضمن فريقه، ويتحقق الطرفان من الحالة والفرق المرحل.

- [ ] T015 [US2] مطابقة إنشاء وعرض الفوركاست الحالي مع `specs/001-business-logic-requirements/` و`specs/002-sales-invoice/` في `routes/api/forecasts.js` و`models/forecastModel.js`.
- [ ] T016 [US2] تطبيق اعتماد وتعديل فوركاست المشرف ضمن `team` scope في `models/authorizationModel.js`, `models/forecastModel.js`, و`routes/api/forecasts.js` وفق `PROJECT_CONTEXT.md` 1.11.
- [ ] T017 [US2] تحسين حالة الفوركاست والفرق المرحل والإجراءات المرتبطة في `frontend/src/pages/ForecastList.vue`, `frontend/src/pages/ForecastDetail.vue`, و`frontend/src/pages/ForecastForm.vue` وفق معايير الواجهة في `frontend/src/css/app.scss`.
- [ ] T018 [US2] إضافة فحص forecast ضمن النطاق وحالات الاعتماد في سكربت smoke الحالي تحت `scripts/` وتحديث `specs/004-sales-field-app/quickstart.md`.

---

## Phase 5: User Story 3 — الزيارات المجدولة وغير المجدولة (Priority: P1)

**Goal**: جدول وتنفيذ زيارات متكررة دون قيد زيارة أسبوعية.

**Independent Test**: إنشاء مجدول وغير مجدول وزيارات متعددة لنفس العميل بالأسبوع؛ التأكد من استقلالها ومن إعادة استعمال زيارة مفتوحة في اليوم نفسه.

- [X] T019 [US3] إضافة نوع وموعد مخطط ودورة حالة الزيارة في `database/schema.sql` وترحيل `database/migrations/2026-12-11_visit_posting.js`؛ شُغّل الترحيل على قاعدة الاختبار.
- [X] T020 [US3] تنفيذ إنشاء/بدء/إعادة جدولة/إلغاء الزيارة، وحراسة `visit_modes` ونطاق المندوبين في `models/visitModel.js`.
- [X] T021 [US3] إضافة Controller وAPI للجدول والتنفيذ في `controllers/visitsApiController.js` و`routes/api/visits.js` وربطهما في `routes/api/index.js`.
- [X] T022 [US3] إنشاء صفحات قائمة الزيارات والتفاصيل في `frontend/src/pages/Visits.vue` و`frontend/src/pages/VisitDetail.vue` وربطهما في الراوتر والملاحة.
- [X] T023 [US3] دمج تنفيذ الزيارة العاجلة في تفاصيل الزيارة العامة؛ شاشة العاجل تفتح سجل الزيارة نفسه، وإقفالها يمر عبر الترحيل الموحد. API smoke تحقّق من الإسناد والظهور والإقفال ومنع الإقفال المكرر.
- [ ] T024 [US3] إضافة سيناريوهات الجدولة والتكرار والنطاق إلى `scripts/smoke-test-visits.js` وتوثيق خطواتها في `specs/004-sales-field-app/quickstart.md`.

---

## Phase 6: User Story 4 — فاتورة ومرتجع وتحصيل وإقفال (Priority: P1)

**Goal**: اكتمال تعامل العميل في الزيارة بترحيل ذري واحد.

**Independent Test**: فاتورة/مرتجع/تحصيل جزئي، وزيارة تحصيل فقط، ثم إقفال ناجح وفاشل ومطابقة الأرصدة والقيود.

- [X] T025 [US4] ربط إنشاء الفاتورة بالزيارة كمسودة، مع إعادة استخدام التسعير المعتمد والتحقق من حد الائتمان والمخزون عند الحفظ/الترحيل.
- [X] T026 [US4] حفظ المرتجع كمسودة مرتبطة بالفاتورة الأصلية، والتحقق من الكمية التي لم تُرجع سابقًا.
- [X] T027 [US4] حفظ التحصيل وتخصيصه على فاتورة واحدة أو أكثر، مع دعم زيارة تحصيل فقط.
- [X] T028 [US4] جعل إقفال الزيارة نقطة ترحيل واحدة تشمل الفاتورة والمرتجع والتحصيل والمخزون والخزنة والقيود داخل معاملة.
- [X] T029 [US4] حماية التكرار بمفاتيح UUID وفهارس فريدة، ومنع إضافة/تعديل آثار الزيارة بعد الإقفال.
- [X] T030 [US4] إضافة تدفق الفاتورة والمرتجع والتحصيل والإقفال إلى صفحة تفاصيل الزيارة في `/app`.
- [ ] T031 [US4] توسيع `scripts/smoke-test-invoices.js` و`scripts/smoke-test-visits.js` لسيناريوهات الفشل والتكرار والتخصيص، ثم تحديث `specs/004-sales-field-app/quickstart.md`.

---

## Phase 7: User Story 5 — التسوية وتوريد النقدية (Priority: P1)

**Goal**: إقفال عهدة المندوب وتوريد جزئي/كامل مع تأكيد محاسب مستقل.

**Independent Test**: تسوية متوافقة مع ledger ثم توريد جزئي؛ تطابق الأرصدة وتأكيد المحاسب فقط.

- [X] T032 [US5] مراجعة حساب افتتاحي/محصل/مورد/ختامي وحالات فروق الخزنة في `models/settlementModel.js` و`models/treasuryModel.js`; راجع `data-model.md` — `Settlement.system_cash`, `Settlement.counted_cash`, `Settlement.cash_variance`.
  - نُقل الترحيل من `services/settlementService.js` إلى `settlementModel.create()` داخل transaction واحد: تحقق، منع تكرار الصنف، حركة مخزون، فروق خزنة، وقيد متوازن. `create()` يرفض أي فرق بلا سبب مكتوب. الفروق تُقيَّد على `5110` مقابل `1105` (بضاعة) و`1109` (نقدية)، وزيادة النقدية تُعكس.
  - `client_uuid` + فهرس فريد على `settlements`؛ إعادة الإرسال تُرجع `{duplicated:true}` دون ترحيل ثانٍ.
- [X] T033 [US5] استكمال طلب التوريد الجزئي/الكامل وتأكيده idempotently في `models/cashRemittanceModel.js` و`models/treasuryModel.js`; راجع `data-model.md` — `CashRemittance.expected_amount`, `CashRemittance.remitted_amount`, `CashRemittance.status`.
  - `create()` يسجل الطلب فقط (`expected_amount` = المبلغ المطلوب، لا حركة نقدية ولا قيد). `confirm()` يخصم `remitted_amount` الفعلي من خزنة المندوب ويضيفه للخزنة الرئيسية ويرحّل `1101` مدين / `1109` دائن (`party_type='rep_treasury'`, `party_id` = رقم الخزنة) في transaction واحد، ويضبط الحالة `matched|shortage|excess`.
  - `client_uuid` فريد على `cash_remittances`، والتأكيد المكرر يُرفض بـ`409 ALREADY_CONFIRMED`، والمندوب المنشئ لا يؤكد طلبه.
- [X] T034 [US5] إضافة عقود وControllers ومسارات API للتسوية والتوريد في `controllers/settlementsController.js`, `controllers/cashRemittancesController.js`, `routes/api/settlements.js`, و`routes/api/cashRemittances.js`.
  - `GET/POST /api/settlements`, `GET /api/settlements/meta`, `GET /api/settlements/:id`, و`GET/POST /api/cash-remittances`, `POST /api/cash-remittances/:id/confirm`، مع فرض نطاق `authorizationModel.allowedRepIds` وصلاحيات `rep_stocktake.submit|review` و`cash_transfer.request|confirm`.
- [X] T035 [US5] إنشاء تجربة المندوب للتسوية والتوريد في `frontend/src/pages/Settlement.vue` و`frontend/src/pages/CashRemittance.vue` وربطها بـ`frontend/src/router/index.js` و`frontend/src/layouts/AppLayout.vue`.
  - شاشتان Quasar RTL: جرد العربية مع فروق لحظية ومطابقة الخزنة، وطلب توريد مع شاشة تأكيد للمحاسب؛ أضيفت البطاقات وروابط القائمة و`getters` الصلاحيات. حساب الفروق في الواجهة بـBigInt وليس أرقامًا عائمة.
- [X] T036 [US5] إضافة سيناريو الإقفال والتوريد الجزئي في `scripts/p2-financial-workflows.js` وتحديث `specs/004-sales-field-app/quickstart.md`.
  - بدلًا من توسيع `scripts/p2-financial-workflows.js` أُضيف سكربت مخصص `scripts/smoke-test-settlement-remittance.js` (`npm run smoke:settlement-remittance`) يغطي 62 فحصًا على `van_sales_refactor`، وتم تحديث `quickstart.md` بنتائج التحقق.

---

## Phase 8: User Story 6 — متابعة المشرف والتارجيت (Priority: P2)

**Goal**: متابعة الفريق وتقدم أهدافه دون تجاوز team scope.

**Independent Test**: عرض هدف مندوبين من فريقين بحساب مشرفين منفصلين، ومطابقة الإنجاز بعد المرتجعات.

- [ ] T037 [US6] احتساب الإنجاز الشهري بالقيمة والكمية بعد المرتجعات في `models/targetModel.js`; راجع `data-model.md` — `RepTarget.target_month`, `RepTarget.target_type`, `RepTarget.item_id`, `RepTarget.target_value`.
- [ ] T038 [US6] إضافة بيانات متابعة الفريق وكشف العميل المشترك داخل `models/reportModel.js` و`models/visitModel.js` مع قصر كل استعلام على الفريق.
- [ ] T039 [US6] إضافة API للتارجيت والمتابعة للمشرف في `controllers/targetsController.js`, `routes/api/targets.js`, و`routes/api/index.js` حسب `contracts/sales-field-api.md`.
- [ ] T040 [US6] إنشاء صفحات متابعة المشرف والتارجيت في `frontend/src/pages/TeamFollowUp.vue` و`frontend/src/pages/Targets.vue` وربط الأدوار والمسارات في `frontend/src/router/index.js` و`frontend/src/layouts/AppLayout.vue`.
- [ ] T041 [US6] تحديث `scripts/p2-quality-check.js` أو سكربت smoke قائم بحالات team/own، وتحديث `specs/004-sales-field-app/quickstart.md`.

---

## Phase 9: User Story 7 — Offline والطباعة (Priority: P3)

**Goal**: استمرار الاستخدام الميداني عند انقطاع الاتصال والطباعة على الأجهزة المتوافقة دون تجاوز قواعد الخادم.

**Independent Test**: طابور Offline لا يكرر العمليات ولا يفقدها، والطباعة لها fallback صالح.

- [X] T042 [US7] توثيق القرار المعتمد: التحقق من `price_list_id` وبصمة الأسعار والعروض عند المزامنة، وتعليق اختلاف النسخة للمراجعة في `research.md` وعقد API. لا تُستخدم عروض سعر مؤقتة.
- [ ] T043 [US7] تصميم طابور IndexedDB وحالاته/idempotency في `frontend/src/api/offline.js` و`specs/004-sales-field-app/data-model.md`; لا تخزن سعرًا/خصمًا موثوقًا مصدره العميل.
- [ ] T044 [US7] تنفيذ تنزيل مرجع مسموح ومزامنة آمنة في `models/offlineSyncModel.js`, `controllers/offlineController.js`, و`routes/api/offline.js`؛ راجع `data-model.md` — `OfflineOperation.client_uuid`, `OfflineOperation.state`.
- [ ] T045 [US7] تنفيذ واجهة حالة المزامنة وحجب التسوية والتوريد أثناء التعليق في `frontend/src/layouts/AppLayout.vue`, `frontend/src/pages/Settlement.vue`, و`frontend/src/pages/CashRemittance.vue`.
- [ ] T046 [US7] تنفيذ إيصال عربي حراري وfallback للطباعة/العرض في `frontend/src/utils/printReceipt.js` وواجهة الفاتورة `frontend/src/pages/InvoiceList.vue`.
- [ ] T047 [US7] إضافة سيناريوهات offline وإعادة المحاولة والطباعة إلى سكربتات `scripts/` الحالية و`specs/004-sales-field-app/quickstart.md` بعد اعتماد سياسة السعر.

---

## Phase 10: Polish and Release Gate

**Purpose**: تحقق شامل على بيئة ممثلة، مع الحفاظ على فصل الواجهتين.

- [ ] T048 مراجعة RTL والحداثة والحالات المرئية وسهولة الإكمال على الهاتف في `frontend/src/pages/`, `frontend/src/layouts/`, و`frontend/src/css/`.
- [ ] T049 بناء `/app` وتشغيل الفحص المعماري ومسارات قبول المشروع وتوثيق نتائجها في `specs/004-sales-field-app/quickstart.md`.
- [ ] T050 مطابقة قيود posting والمخزون والائتمان وscope وidempotency مع `AGENTS.md`, `.specify/memory/constitution.md`, و`specs/004-sales-field-app/plan.md`.
- [ ] T051 تسجيل ما اكتمل وما بقي وبوابات الإطلاق في `PROJECT_CONTEXT.md` و`specs/004-sales-field-app/plan.md`.

## Dependencies & Execution Order

### Phase Dependencies

- Phase 1 reconciliation → Phase 2 foundation → US1 dashboard.
- US2 forecast validation/scope depends on Phase 2 authorization review and reuses the current forecast APIs.
- US3 visits depends on permission/scope reconciliation in T003 and database baseline.
- US4 visit posting depends on invoice rules in `specs/002-sales-invoice/`, US3 visit identity, and accounting review.
- US5 settlement/remittance depends on successful visit posting and synchronized balances.
- US6 supervisor/target depends on RBAC/team mapping and current posting semantics.
- US7 Offline/printing depends on completed online flows; financial sync additionally depends on T004/T042 price approval.
- Phase 10 depends on all release stories selected for first release.

### User Story Order

1. US1 Home (P1) after foundation.
2. US2 Forecast (P1), preserving existing screens while closing team-scope gaps.
3. US3 Visits (P1) before visit transactions.
4. US4 Invoice/return/collection/close (P1), reusing existing spec 002.
5. US5 End-of-day settlement/remittance (P1).
6. US6 Supervisor and target (P2).
7. US7 Offline and printing (P3; mandatory for first release per constitution).

### Parallel Opportunities

- After Phase 0: T006 UI foundations and T008 authorization audit can proceed independently.
- After visit schema/API contracts: US1 home UI and read-only supervisor view preparation can proceed on separate files.
- In US4, invoice contract review and return/receipt UI review can run separately; transaction implementation must remain one posting design.
- Within US7, printer fallback UI can be developed separately from price-policy-dependent sync.

## Implementation Strategy

### MVP Online

1. Close Phase 0 decisions and baseline.
2. Build the modern home dashboard.
3. Complete visits and atomic invoice/return/collection closing.
4. Complete settlement and partial remittance.
5. Validate the whole online rep journey on a test database.

### First Release

After online MVP, finish supervisor/targets and approved Offline/PWA/printing behavior. Do not enable financial Offline until quote verification passes server-side pricing and idempotency criteria.

### Verification Rules

- A task is not complete because a page builds; verify the affected route, scope, state transitions, and data effects.
- Use existing smoke/SQL scripts and a test database. Do not add a test framework.
- For posting tasks, prove debit=credit, inventory/treasury/customer reconciliation, closed-period rejection, atomic rollback, and duplicate retry safety.
- Rebuild the app after any `frontend/` change and verify `/app` on an authenticated user.
