---
description: "قائمة مهام تنفيذ Phase 4: خطوط السير والتوزيع وربط المديونية بالمندوب البائع"
---

# Tasks: خطوط السير وخطوط التوزيع الأسبوعية وربط المديونية بالمندوب البائع

**Input**: Design documents from `/specs/006-routes-distribution/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/ssr-and-api.md`, `quickstart.md`

**Tests**: لم تطلب المواصفة إطار اختبار جديدًا، لذلك لا تُضاف اختبارات وحدات أو حزم جديدة. تُنفَّذ مهام التحقق عبر سكربتات المشروع القائمة وفحوص SQL/HTTP على قاعدة اختبار مستقلة.

**Organization**: المهام مجمّعة حسب قصص المستخدم في `spec.md` لتكون كل قصة قابلة للتنفيذ والتحقق بشكل مستقل.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: يمكن تنفيذها بالتوازي (ملفات مختلفة، بلا اعتماد على مهمة غير مكتملة)
- **[Story]**: قصة المستخدم التي تنتمي إليها المهمة (`US1`–`US5`)
- كل مهمة تتضمن مسار ملف محددًا وخطوات قابلة للتنفيذ

## Path Conventions

- **Web app**: خادم MVC في جذر المشروع (`models/`, `controllers/`, `routes/`, `views/`, `database/`, `scripts/`) + تطبيق المبيعات في `frontend/`.
- لا تُضاف مجلدات أو طبقات جديدة؛ جميع المسارات أدناه قائمة أو مذكورة صراحة في `plan.md`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: تجهيز المخطط والترحيل والروابط المشتركة قبل بدء قصص المستخدم.

- [ ] T001 مراجعة `specs/006-routes-distribution/spec.md` و`plan.md` و`data-model.md` و`contracts/ssr-and-api.md` وتثبيت نطاق الملفات المسموح بها قبل أي تعديل.
- [ ] T002 تحديث `database/schema.sql` بإضافة `routes`, `route_assignments`, `distribution_routes`, `distribution_route_customers` وعمود `customers.route_id` مع المفاتيح الأجنبية والفهارس (`data-model.md`: `routes.id`, `routes.code`, `routes.name`, `routes.rep_id`, `routes.is_active`, `routes.created_at`, `routes.updated_at`, `route_assignments.id`, `route_assignments.route_id`, `route_assignments.rep_id`, `route_assignments.from_date`, `route_assignments.to_date`, `route_assignments.created_by`, `route_assignments.created_at`, `distribution_routes.id`, `distribution_routes.route_id`, `distribution_routes.code`, `distribution_routes.name`, `distribution_routes.weekday`, `distribution_routes.is_active`, `distribution_routes.created_at`, `distribution_routes.updated_at`, `distribution_route_customers.id`, `distribution_route_customers.distribution_route_id`, `distribution_route_customers.customer_id`, `distribution_route_customers.sort_order`, `distribution_route_customers.created_at`, `customers.route_id`).
- [ ] T003 إنشاء/تحديث `database/migrations/2026-12-14_phase4_routes.js` بالجزء الهيكلي Idempotent فقط: فحص `information_schema` قبل إنشاء الجداول/العمود/الفهارس/المفاتيح، وحماية قاعدة `van_sales_system` بـ `ALLOW_PRODUCTION_MIGRATION=1` (`data-model.md`: الجداول الأربعة و`customers.route_id`).
- [ ] T004 [P] إضافة روابط «خطوط السير» و«خطوط التوزيع» في `views/layout/header.ejs` مع إظهارها حسب الصلاحيات `visit.schedule` و`collection.review` وعدم كسر تخطيط RTL.
- [ ] T005 [P] إضافة/توسيع مفاتيح ترجمة أسماء الأيام والحالات العربية في `lib/labels.js` بما يخدم خطوط التوزيع وشاشة المديونية دون نصوص إنجليزية ظاهرة.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: طبقة النطاق والصلاحيات والتحقق المشترك التي تحتاجها كل القصص.

**⚠️ CRITICAL**: لا تبدأ أي قصة مستخدم قبل إكمال هذه المرحلة.

- [ ] T006 تنفيذ الدوال الأساسية في `models/routeModel.js`: `normalizeCode`, `normalizeName`, `parseWeekday`, `scopeWhere`, `codeUsed`, `assertCodeAvailable`, `warehouseHasMovements`, `treasuryHasMovements`, `hasMovements`, `findById`, `list`, `repOptions`, `customerOptions` مع استعلامات معاملات و`db(conn)` فقط (`data-model.md`: `routes.code`, `routes.name`, `routes.rep_id`, `routes.is_active`, `warehouses.code`, `treasuries.code`, `customers.route_id`).
- [ ] T007 ربط مسارات `routes/routesAdmin.js` و`controllers/routesController.js` بالصلاحيات: `requireLogin` + `can('visit.schedule')` لإدارة الخطوط والتوزيع، `can('collection.review')` للمديونية والتحصيل المكتبي، و`canAny('visit.schedule','collection.review')` لقائمة الخطوط، مع تأكيد تسجيل `routes/routesAdmin.js` في `server.js` (`contracts/ssr-and-api.md` القسم 2 و3).
- [ ] T008 تنفيذ دوال النطاق في `controllers/routesController.js`: `scopedRepIds`, `resolveRouteId`, `routeInScope` وتمرير `allowedRepIds` إلى كل دوال الموديل، ورفض أي خط خارج النطاق برسالة عربية قبل أي كتابة.
- [ ] T009 تحديث `models/userModel.js` لإنشاء خط السير تلقائيًا للمندوب الجديد بنفس كود المخزن والخزنة، وإنشاء تعيين مفتوح، ومزامنة العملاء، مع الحفاظ على المعاملة القائمة (`data-model.md`: `routes.code`, `routes.rep_id`, `route_assignments.route_id`, `route_assignments.rep_id`, `reps.warehouse_id`, `treasuries.rep_id`).

**Checkpoint**: المخطط والترحيل الهيكلي والنطاق والصلاحيات جاهزة لبدء القصص.

---

## Phase 3: User Story 1 - إدارة خطوط السير وربط العملاء بها (Priority: P1) 🎯 MVP

**Goal**: إنشاء/عرض/تعديل خطوط السير بكود موحد وفريد، وربط مندوب واحد وخط واحد للعميل، مع قفل الكود بعد أول حركة.

**Independent Test**: إنشاء خط بدون كود والتحقق من توليد كود موحد في `routes` و`warehouses` و`treasuries`، ثم محاولة تكرار الكود أو إسناد مندوب له خط آخر، ثم إضافة حركة ومحاولة تعديل الكود.

### Implementation for User Story 1

- [ ] T010 [US1] تنفيذ `routeModel.create` في `models/routeModel.js`: توليد الكود عند فراغه، فحص تفرده عبر الجداول الثلاثة، منع تكرار المندوب، إنشاء `routes` و`route_assignments`، وربط عملاء المندوب غير المرتبطين داخل معاملة واحدة (`data-model.md`: `routes.code`, `routes.name`, `routes.rep_id`, `route_assignments.route_id`, `route_assignments.rep_id`, `route_assignments.from_date`, `route_assignments.to_date`, `customers.route_id`).
- [ ] T011 [US1] تنفيذ `routeModel.update` في `models/routeModel.js` لتعديل الاسم والكود قبل أول حركة فقط: فحص حركات `warehouse_transactions` و`treasury_transactions`، وتحديث `routes` و`warehouses` و`treasuries` معًا أو رفض الكل عند التعارض (`data-model.md`: `routes.code`, `warehouses.code`, `treasuries.code`).
- [ ] T012 [US1] تنفيذ `routesController.index`, `newForm`, `create`, `editForm`, `update` في `controllers/routesController.js` مع عرض الأخطاء العربية في نفس النموذج والقيم القديمة، وإعادة التوجيه مع flash نجاح عند النجاح.
- [ ] T013 [US1] إنشاء/تحديث `views/routes/index.ejs` و`views/routes/form.ejs` كواجهة عربية RTL متجاوبة: قائمة الخطوط مع المندوب الحالي وأكواد المخزن/الخزنة، ونموذج إنشاء/تعديل مع تعطيل حقل الكود عند `codeLocked` ورسالة توضيحية عربية.
- [ ] T014 [US1] ربط خيارات المناديب النشطين داخل النطاق فقط في `models/routeModel.js` و`controllers/routesController.js`، ورفض إرسال `rep_id` خارج النطاق أو لمندوب غير نشط برسالة عربية.
- [ ] T015 [US1] التحقق العملي من US1 على قاعدة الاختبار: كود تلقائي/فريد، منع التكرار، منع أكثر من خط للمندوب، تحديث الكود قبل الحركة، ورفضه بعد الحركة، وعدم ظهور خطوط خارج نطاق المشرف.

**Checkpoint**: US1 جاهزة وقابلة للاختبار مستقلة قبل الانتقال إلى تغيير المندوب.

---

## Phase 4: User Story 2 - تغيير مندوب خط السير مع بقاء المديونية باسم المندوب البائع (Priority: P1)

**Goal**: تغيير مندوب الخط داخل معاملة آمنة مع نقل أصول الخط وتبديل أصول المندوب الجديد النظيفة، والحفاظ على لقطة `rep_id` في كل المستندات المالية القديمة.

**Independent Test**: إنشاء فاتورة آجلة لمندوب، تغيير مندوب الخط، والتحقق من ثبات `invoices.rep_id` وثبات الكود وتبديل الأصول وإغلاق/فتح التعيينات.

### Implementation for User Story 2

- [ ] T016 [US2] تنفيذ دوال الأصول في `models/routeModel.js`: `getRepAssets`, `findAssetHolderRep`, `alignRepAssetsToCode`, `swapRepAssets` مع فحص `warehouse_transactions` و`treasury_transactions`، ورفض نقل مندوب أصوله عليها حركات (`data-model.md`: `reps.warehouse_id`, `treasuries.rep_id`, `warehouses.code`, `treasuries.code`).
- [ ] T017 [US2] توسيع `routeModel.update` في `models/routeModel.js` لمعاملة تغيير المندوب: قفل الخط والمناديب، فك تعيين المندوب الجديد من خطه القديم، نقل أصول الخط، إغلاق التعيين القديم وفتح الجديد، وتحديث `routes.rep_id` و`customers.default_rep_id` (`data-model.md`: `route_assignments.route_id`, `route_assignments.rep_id`, `route_assignments.from_date`, `route_assignments.to_date`, `routes.rep_id`, `customers.route_id`).
- [ ] T018 [US2] تثبيت عدم المساس بالمستندات المالية داخل معاملة تغيير المندوب: عدم تحديث `invoices.rep_id`, `invoice_returns.rep_id`, `customer_receipts.rep_id`، وإضافة تعليق واضح في `models/routeModel.js` يمنع إعادة إدخال هذا التعديل مستقبلًا (`data-model.md`: `invoices.rep_id`, `invoice_returns.rep_id`, `customer_receipts.rep_id`).
- [ ] T019 [US2] تنفيذ `routeModel.listAssignments` في `models/routeModel.js` لعرض تاريخ التعاقب مرتبًا بتاريخ البداية، وربطه بـ`routesController.editForm` لعرض تحذير/ملخص التعيين الحالي (`data-model.md`: `route_assignments.rep_id`, `route_assignments.from_date`, `route_assignments.to_date`).
- [ ] T020 [US2] تحديث `views/routes/form.ejs` و`views/routes/index.ejs` لعرض المندوب الحالي، تحذير تبديل الأصول، ومنع تعديل الكود بعد الحركة، مع الحفاظ على RTL والموبايل.
- [ ] T021 [US2] التحقق العملي من US2: فاتورة قديمة تبقى للمندوب القديم، كود الخط ثابت، أصول الخط تنتقل، أصول المندوب القديم تصبح أصول المندوب الجديد النظيفة، ورفض النقل عند وجود حركات على أصول المندوب الجديد.

**Checkpoint**: US1 وUS2 تعملان، ونسبة المديونية القديمة لم تتغير.

---

## Phase 5: User Story 3 - تحصيل المديونية: المندوب الحالي والمحاسب للمندوب السابق (Priority: P1)

**Goal**: حصر مديونية المندوب في فواتيره، وتوفير تحصيل مكتبي للمحاسب على فواتير المناديب السابقين، باسم المندوب البائع وفي الخزنة الرئيسية بقيد متوازن ومحمي من التكرار.

**Independent Test**: إنشاء فاتورة آجلة لمندوب قديم، تغيير مندوب الخط، التحقق من عدم ظهورها للمندوب الجديد، ثم تحصيل جزء منها مكتبيًا والتحقق من السند والخزنة والقيد والمتبقي.

### Implementation for User Story 3

- [ ] T022 [US3] تثبيت فلترة مديونية المندوب في `models/collectionModel.js` و`models/invoiceModel.js` ومسارات `/api` القائمة على `invoices.rep_id = repId`، ورفض أي محاولة لتحصيل فاتورة مندوب آخر من الخادم (`data-model.md`: `invoices.rep_id`, `invoices.payment_type`, `invoices.status`, `invoices.remaining_amount`).
- [ ] T023 [US3] تنفيذ `routeModel.outstandingInvoicesForReps` في `models/routeModel.js` لإرجاع الفواتير الآجلة النشطة التي عليها `remaining_amount > 0` للمناديب السابقين على الخط فقط، مع اسم العميل واسم المندوب وترتيب تاريخي (`data-model.md`: `invoices.rep_id`, `invoices.payment_type`, `invoices.status`, `invoices.paid_amount`, `invoices.remaining_amount`, `invoices.payment_status`).
- [ ] T024 [US3] تنفيذ `collectionModel.collectOfficeDebt` في `models/collectionModel.js` داخل معاملة واحدة: التحقق من `client_uuid` والمبالغ والفاتورة والنطاق، إنشاء `customer_receipts` منسوبًا إلى `invoice.rep_id`، `receipt_allocations`، تحديث `paid_amount`/`remaining_amount`/`payment_status`، خصم رصيد العميل، إيداع في الخزنة الرئيسية، وقيد محاسبي متوازن (`data-model.md`: `customer_receipts.rep_id`, `customer_receipts.treasury_id`, `customer_receipts.status`, `customer_receipts.client_uuid`, `receipt_allocations.receipt_id`, `receipt_allocations.invoice_id`, `journal_entries.source_type`, `journal_entries.source_id`, `journal_entries.event_type`, `journal_lines.debit`, `journal_lines.credit`, `journal_lines.party_type`, `journal_lines.party_id`).
- [ ] T025 [US3] تنفيذ `routesController.debtIndex` و`debtCollect` في `controllers/routesController.js`، وربط مساري `GET/POST /routes/:id/debt` في `routes/routesAdmin.js`، مع فحص نطاق الخط والمناديب السابقين ورسائل النجاح/الرفض العربية.
- [ ] T026 [US3] إنشاء/تحديث `views/routes/debt.ejs` كواجهة عربية RTL متجاوبة: سجل تعيينات الخط، جدول الفواتير السابقة، حقول مبالغ لكل فاتورة، ملاحظات، وزر تحصيل، مع رسالة توضيحية بأن النقدية تدخل الخزنة الرئيسية.
- [ ] T027 [US3] إضافة حماية التكرار في `models/collectionModel.js`: فحص `client_uuid` قبل المعالجة، الاعتماد على `UNIQUE` في `customer_receipts.client_uuid` للحالات المتزامنة، وإعادة نتيجة الطلب السابق دون سند/قيد/حركة جديدة.
- [ ] T028 [US3] التحقق العملي من US3: المندوب الجديد لا يرى/يحصّل فواتير القديم، التحصيل المكتبي باسم القديم وفي الخزنة الرئيسية، توازن القيد `SUM(debit)=SUM(credit)`، تحديث المتبقي، وإعادة الطلب 10 مرات بمفتاح واحد تنتج سندًا واحدًا فقط.

**Checkpoint**: المديونية والتحصيل المكتبي مكتملان ومحميان ماليًا.

---

## Phase 6: User Story 4 - خطوط التوزيع الأسبوعية وجدول عملاء اليوم (Priority: P2)

**Goal**: إدارة خطوط توزيع أسبوعية مرتبطة بخط السير، مع عملاء مرتبين ويوم أسبوع، واشتقاق جدول عملاء اليوم لاستخدامه في الزيارات المجدولة.

**Independent Test**: إنشاء خط توزيع ليوم محدد وإضافة عملاء من نفس الخط، ثم رفض عميل من خط آخر وتكرار الكود، وإضافة نفس العميل لخط توزيع آخر، والتحقق من جدول اليوم.

### Implementation for User Story 4

- [ ] T029 [US4] تنفيذ `routeModel.listDistributionRoutes`, `getDistributionRoute`, `listDistributionRouteCustomers`, `saveDistributionRoute` في `models/routeModel.js` داخل معاملة واحدة: التحقق من الخط والنطاق، الكود الفريد داخل الخط، اليوم 0..6، والعملاء التابعين للخط (`data-model.md`: `distribution_routes.route_id`, `distribution_routes.code`, `distribution_routes.name`, `distribution_routes.weekday`, `distribution_routes.is_active`, `distribution_route_customers.distribution_route_id`, `distribution_route_customers.customer_id`, `distribution_route_customers.sort_order`, `customers.route_id`).
- [ ] T030 [US4] تنفيذ `routesController.distributionIndex`, `distributionNewForm`, `distributionCreate`, `distributionEditForm`, `distributionUpdate` في `controllers/routesController.js`، وربط مسارات `/distribution-routes*` في `routes/routesAdmin.js` بصلاحية `visit.schedule`.
- [ ] T031 [US4] إنشاء/تحديث `views/routes/distribution-index.ejs` و`views/routes/distribution-form.ejs` كواجهات عربية RTL متجاوبة: فلتر خط السير، عرض اليوم وعدد العملاء، اختيار العملاء، والحفاظ على الترتيب المُرسل.
- [ ] T032 [US4] تنفيذ استعلام جدول عملاء اليوم في `models/routeModel.js` أو `models/visitModel.js` من خطوط التوزيع النشطة المطابقة ليوم الأسبوع، وربطه بـ`visitModel.resolveVisitType` لتصنيف الزيارة `scheduled`/`unscheduled` (`data-model.md`: `distribution_routes.weekday`, `distribution_routes.is_active`, `distribution_route_customers.sort_order`, `customers.route_id`).
- [ ] T033 [US4] إضافة `route_id` إلى بيانات العملاء في `controllers/visitsApiController.js` وعقد `GET /api/visits/options` مع إبقاء `default_rep_id` للتوافق (`data-model.md`: `customers.route_id`).
- [ ] T034 [US4] فرض نطاق المشرف على خطوط التوزيع في `models/routeModel.js` و`controllers/routesController.js`: رفض أي خط أو خط توزيع أو عميل خارج نطاق مناديب الفريق من الخادم.
- [ ] T035 [US4] التحقق العملي من US4: كود مكرر داخل نفس الخط مرفوض، عميل من خط آخر مرفوض، نفس العميل في أكثر من خط توزيع مسموح، ترتيب العملاء محفوظ، وجدول اليوم يعيد خطوط اليوم فقط، ووصول المشرف محصور في فريقه.

**Checkpoint**: US1–US4 تعمل معًا، وجدول اليوم جاهز للمراحل اللاحقة.

---

## Phase 7: User Story 5 - ترحيل البيانات الحالية بأمان وقابلية للتكرار (Priority: P3)

**Goal**: تجهيز المناديب والعملاء الحاليين تلقائيًا وإنشاء خطوطهم وتعييناتهم وروابطهم دون تكرار أو فقدان بيانات.

**Independent Test**: تشغيل الترحيل على قاعدة اختبار بها مناديب وعملاء، ثم تشغيله مرة ثانية والتحقق من عدم وجود تكرار أو تغيير غير متوقع.

### Implementation for User Story 5

- [ ] T036 [US5] استكمال الجزء الخلفي من `database/migrations/2026-12-14_phase4_routes.js`: لكل مندوب حالي اختيار كود موحد (كود المخزن ثم كود الخزنة ثم بديل فريد)، إنشاء/إيجاد الخط، مزامنة كود المخزن والخزنة فقط عند عدم وجود حركات وعدم التعارض، إنشاء تعيين مفتوح، وربط العملاء (`data-model.md`: `routes.code`, `routes.rep_id`, `route_assignments.route_id`, `route_assignments.rep_id`, `customers.route_id`, `warehouses.code`, `treasuries.code`).
- [ ] T037 [US5] إضافة تمرير نهائي في الترحيل لربط أي عميل متبقٍ لديه `default_rep_id` بخط مندوبه، وتجنب أي `UPDATE` يمس أصلًا عليه حركات أو كودًا متعارضًا (`data-model.md`: `customers.route_id`, `customers.default_rep_id`, `warehouses.code`, `treasuries.code`).
- [ ] T038 [US5] التحقق من Idempotency: تشغيل الترحيل مرتين على قاعدة `van_sales_test_phase4` والتحقق من عدم وجود خطوط/تعيينات/روابط عملاء مكررة، وعدم تغيير أكواد الأصول المتحركة، وتوثيق النتيجة في `specs/006-routes-distribution/quickstart.md` عند الحاجة.
- [ ] T039 [US5] مراجعة حماية الإنتاج في `database/migrations/2026-12-14_phase4_routes.js`: رفض `van_sales_system` بدون `ALLOW_PRODUCTION_MIGRATION=1`، وعدم تشغيل أي ترحيل تجريبي على قاعدة الإنتاج.

**Checkpoint**: البيانات الحالية جاهزة، والترحيل آمن وقابل لإعادة التشغيل.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: تحسينات وفحوص نهائية تخص أكثر من قصة.

- [ ] T040 [P] إضافة مسارات `/routes`, `/routes/new`, `/routes/:id/edit`, `/routes/:id/debt`, `/distribution-routes`, `/distribution-routes/new` إلى `scripts/check-pages.js` مع فحص RTL والعربية وعدم وجود 500.
- [ ] T041 [P] مراجعة `views/routes/*.ejs` و`views/layout/header.ejs` على عرض موبايل (≤ 390px): RTL، أزرار لمس، جداول قابلة للتمرير، ورسائل عربية فقط.
- [ ] T042 مراجعة `models/routeModel.js` و`models/collectionModel.js` و`models/userModel.js` للتأكد من عدم وجود SQL خارج `models/`، وعدم استخدام `parseFloat` للمبالغ، ووجود معاملة صريحة لكل عملية متعددة الجداول.
- [ ] T043 تشغيل `npm test` و`node scripts/check-architecture.js` والتأكد من نجاحهما دون أخطاء.
- [ ] T044 تشغيل `scripts/check-pages.js` على سيرفر اختبار بمنفذ بديل وقاعدة `van_sales_test_phase4`، والتأكد من عدم وجود أخطاء 500 أو نصوص إنجليزية ظاهرة.
- [ ] T045 تنفيذ سيناريوهات `quickstart.md` على قاعدة الاختبار: كود موحد/قفل، تغيير مندوب، مديونية قديمة، تحصيل مكتبي، خطوط توزيع، ونطاق المشرف.
- [ ] T046 التحقق النهائي من توازن القيود: لكل قيد جديد `SUM(debit)=SUM(credit)`، وإجمالي `journal_lines` متوازن، ورصيد الخزنة الرئيسية زاد بالمبلغ، ولم تتأثر خزنة المندوب الجديد.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: يبدأ فورًا؛ T002/T003 قبل أي كود يعتمد على الجداول.
- **Foundational (Phase 2)**: يعتمد على Setup ويكتمل قبل أي قصة.
- **User Stories (Phase 3–7)**: تبدأ بعد Foundational. يمكن تنفيذ US1 ثم US2 ثم US3 ثم US4 ثم US5 (ترتيب الأولوية)، أو US1/US4 بالتوازي عند توفر القدرة.
- **Polish (Phase 8)**: يعتمد على القصص المطلوبة مكتملة.

### User Story Dependencies

- **US1 (P1)**: لا تعتمد على قصص أخرى؛ أساس MVP.
- **US2 (P1)**: تعتمد على US1 في وجود الخط وواجهة التعديل، وعلى T006/T009.
- **US3 (P1)**: تعتمد على US2 في وجود تعيينات المناديب السابقين، وعلى T006 وT023.
- **US4 (P2)**: تعتمد على US1 في وجود خطوط السير؛ يمكن تنفيذها بالتوازي مع US2/US3 بعد Foundational.
- **US5 (P3)**: تعتمد على T002/T003 وT009، ويمكن تنفيذها بعد استقرار US1.

### Within Each User Story

- الموديل والتحقق قبل الكنترولر والمسارات.
- المسارات قبل الواجهات التي تعتمد عليها.
- التحقق العملي في نهاية كل قصة قبل الانتقال للأولوية التالية.

### Parallel Opportunities

- **Setup**: T004 وT005 بالتوازي بعد T002.
- **Foundational**: T007 وT009 يمكن أن يتوازيا بعد T006 (ملفات مختلفة).
- **US1**: T013 وT014 بعد T010–T012 (واجهة وخيارات).
- **US2**: T019 وT020 بعد T016–T018.
- **US3**: T025 وT026 بعد T023–T024.
- **US4**: T030–T033 بعد T029، مع إمكانية توازي T031 وT033 (ملفات مختلفة).
- **US5**: T036–T039 متسلسلة على نفس ملف الترحيل.
- **Polish**: T040 وT041 بالتوازي؛ T043–T046 بعد اكتمال التنفيذ.

---

## Parallel Example: User Story 1

```text
Task: "T010 [US1] تنفيذ routeModel.create ..."
Task: "T011 [US1] تنفيذ routeModel.update ..." (بعد T010 بسبب نفس الملف)
Task: "T012 [US1] تنفيذ routesController ..."
Task: "T013 [US1] إنشاء views/routes/index.ejs و views/routes/form.ejs ..."
Task: "T014 [US1] ربط خيارات المناديب داخل النطاق ..."
```

## Parallel Example: User Story 4

```text
Task: "T029 [US4] تنفيذ دوال خطوط التوزيع في routeModel.js"
Task: "T030 [US4] تنفيذ routesController ..."
Task: "T031 [US4] إنشاء views/routes/distribution-index.ejs و distribution-form.ejs"
Task: "T032 [US4] استعلام جدول اليوم وربطه بـ visitModel.resolveVisitType"
Task: "T033 [US4] إضافة route_id إلى /api/visits/options"
Task: "T034 [US4] فرض نطاق المشرف ..."
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. إكمال Setup + Foundational.
2. إكمال US1 (خطوط السير والكود الموحد والعملاء).
3. **التوقف والتحقق**: اختبار US1 مستقلًا (كود فريد، 1:1، قفل بعد الحركة، النطاق).
4. العرض/الدمج الأولي عند الجاهزية.

### Incremental Delivery

1. Setup + Foundational → الأساس جاهز.
2. US1 → خطوط السير وإدارة العملاء (MVP).
3. US2 → تغيير المندوب وثبات المديونية.
4. US3 → التحصيل المكتبي والقيد المتوازن.
5. US4 → خطوط التوزيع وجدول اليوم.
6. US5 → ترحيل البيانات الحالية بأمان.
7. Polish → RTL والموبايل والفحوص النهائية.

### Parallel Team Strategy

1. فريق Setup + Foundational معًا.
2. بعد Foundational: مطور US1، مطور US4، ومطور US5 للترحيل (مع مراعاة الاعتماديات).
3. US2 ثم US3 بعد استقرار US1 لأنها تعتمد على الخط والتعيينات.
4. Polish بعد اكتمال القصص المطلوبة.

---

## Notes

- [P] تعني ملفات مختلفة وبلا اعتماد مباشر على مهمة غير مكتملة.
- [US1]–[US5] تربط المهمة بقصة المستخدم في `spec.md`.
- لا تُضاف اختبارات وحدات أو حزم جديدة؛ التحقق عبر السكربتات القائمة وفحوص SQL/HTTP.
- لا تُعدَّل المستندات المالية المُرحَّلة ولا `rep_id` التاريخي عند تغيير مندوب الخط.
- كل مبالغ `DECIMAL(18,4)` تُعامل كنصوص عبر `lib/money.js`، وكل كتابة متعددة الجداول داخل معاملة واحدة.
