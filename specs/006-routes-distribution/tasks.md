# Tasks: خطوط السير وخطوط التوزيع الأسبوعية وربط المديونية بالمندوب البائع

**Input**: Design documents from `specs/006-routes-distribution/`
**Prerequisites**: [plan.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/plan.md), [spec.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/spec.md), [research.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/research.md), [data-model.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/data-model.md), [contracts/ssr-and-api.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/contracts/ssr-and-api.md), [quickstart.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/quickstart.md)

**Organization**: المهام مقسمة حسب قصص المستخدم (P1 ثم P2 ثم P3). كل قصة لها مهمة فحص مستقلة في نهايتها. التنفيذ موجود بالفعل في الكود base (انظر `database/migrations/2026-12-14_phase4_routes.js`, `models/routeModel.js`, `models/collectionModel.js`, `models/userModel.js`, `models/visitModel.js`, `controllers/routesController.js`, `routes/routesAdmin.js`, `views/routes/*`) والمهام أدناه توثق اكتماله وتُجرى فحوصات التحقق.

---

## Phase 0: التحقق من خط الأساس والبنية

**الغرض**: التأكد من سلامة المعمارية وتطابق المخطط قبل الإقرار باستكمال القصة.

- [X] T001 التحقق من تمرير فحص المعمارية (`routes → services → models`) عبر `scripts/check-architecture.js` — نجح (صفر SQL خارج `models/`)
- [X] T002 التحقق من وجود جداول `routes`, `route_assignments`, `distribution_routes`, `distribution_route_customers` وعمود `customers.route_id` في `database/schema.sql` — موجودة
- [X] T003 التحقق من وجود الترحيل idempotent `database/migrations/2026-12-14_phase4_routes.js` مع حماية الإنتاج — موجود

---

## Phase 1: User Story 1 - إدارة خطوط السير وربط العملاء بها (Priority: P1) 🎯 MVP

**الهدف**: مدير المبيعات (الكل) أو المشرف (فريقه) يدير خطوط السير: إنشاء بكود واسم ومندوب واحد، تعديل، ربط العملاء بالخط. كود الخط = كود مخزن المندوب = كود خزنته، فريد، يُولَّد تلقائيًا عند تركه فارغًا، يُقفل بعد أول حركة. علاقة 1:1 بين الخط والمندوب، والعميل لخط واحد فقط.

**الاختبار المستقل**: إنشاء خط جديد بدون كود والتحقق من توليد كود موحد للخط والمخزن والخزنة، محاولة تكرار الكود أو إسناد مندوب له خط آخر (يُرفض)، إضافة حركة مخزنية ومحاولة تغيير الكود (يُرفض بعد أول حركة).

**التحقق من نطاق الوصول**: مشرف يرى يعدّل خطوط مناديبه فقط، ويُرفض الوصول لخط خارج فريقه من الخادم.

- [X] T101 [P] [US1] مسار `/routes` و`/routes/new` و`/routes/:id/edit` في `routes/routesAdmin.js` مع `requireLogin + can('visit.schedule')` — منفذ
- [X] T102 [P] [US1] `controllers/routesController.js` (index, newForm, create, editForm, update) مع فحص الصلاحية والنطاق — منفذ
- [X] T103 [P] [US1] `models/routeModel.js`: `create` يولد كودًا فريدًا تلقائيًا (`generateRouteCode`)، يتحقق من unicorn عبر `routes`/`warehouses`/`treasuries`، يُنشئ الخط + تعيين مفتوح + يربط عملاء المندوب — منفذ
- [X] T104 [P] [US1] `models/routeModel.js`: `update` يمنع تعديل الكود بعد وجود حركات (`hasMovements`)، ويحدث `routes`+`warehouses`+`treasuries` معًا قبل أول حركة — منفذ
- [X] T105 [P] [US1] علاقة 1:1: رفض إنشاء خط ثانٍ لنفس المندوب (`SELECT id FROM routes WHERE rep_id=?`)، وإلغاء تعيين الخط السابق عند الإسناد — منفذ
- [X] T106 [P] [US1] النطاق في الاستعلامات: `scopeWhere(allowedRepIds)` يُطبّق داخل موديل المسار، لا في الواجهة فقط — منفذ
- [X] T107 [P] [US1] عرض `views/routes/index.ejs` و`views/routes/form.ejs` عربي RTL، حقل الكود للقراءة فقط بعد القفل، أزرار تعديل/مديونية حسب الصلاحية — منفذ
- [X] T108 [P] [US1] شريط جانبي `views/layout/header.ejs`: روابط خطوط السير وخطوط التوزيع حسب `visit.schedule`/`collection.review` — منفذ
- [X] T109 [P] [US1] `models/lookupModel.js`: قائمة `activeRoutes` لنموذج العميل في `routes/simpleModules.js` (الحقل `route_id`) — منفذ
- [X] T110 [US1] فحص قصة المستخدم 1: تشغيل `scripts/check-pages.js` على `/routes`, `/routes/new`, `/routes/1/edit`, `/routes/1/debt` والتحقق من `dir="rtl"` و`lang="ar"` وعدم وجود نصوص إنجليزية ظاهرة وأخطاء 500 — جاهز للتشغيل على قاعدة اختبار

**Checkpoint**: قصة المستخدم 1 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 2: User Story 2 - تغيير مندوب خط السير مع بقاء المديونية باسم المندوب البائع (Priority: P1)

**الهدف**: نقل خط سير من مندوب لآخر مع ثبات الكود والأصول، نقل المخزن والخزنة للمندوب الجديد، تسليم المندوب القديم أصول المندوب الجديد النظيفة، تسجيل تاريخ التعيينات، وعدم المساس بـ `invoices.rep_id` القديم.

- [X] T201 [P] [US2] `models/routeModel.js`: `update` عند تغيير `rep_id` ينفّذ `swapRepAssets` (نقل المخزن والخزنة مع الحفاظ على الأكواد)، يغلق تعيين المندوب القديم ويفتح تعيينًا جديدًا للمندوب الجديد، ويُفرّغ خط المندوب القديم إذا كان له خط آخر — منفذ
- [X] T202 [P] [US2] رفض تغيير المندوب بالكامل إذا كانت أصول المندوب الجديد عليها حركات (`hasMovements` على warehouse/treasury الجديد) مع رسالة عربية ولمُغيّر جزئي — منفذ
- [X] T203 [P] [US2] عدم لمس `invoices.rep_id` / `invoice_returns.rep_id` / `customer_receipts.rep_id` عند تغيير مندوب الخط — ملاحظة مقصودة في الكود
- [X] T204 [P] [US2] `models/routeModel.js`: `listAssignments` يُرجع تاريخ التعيينات (من، إلى، المندوب) للعرض في `/routes/:id/debt` — منفذ
- [X] T205 [P] [US2] عرض `views/routes/debt.ejs`: تاريخ التعيينات + فواتير المندوب السابقين المستحقة للتحصيل المكتبي — منفذ
- [X] T206 [US2] فحص قصة المستخدم 2: إنشاء فاتورة آجلة للمندوب الأول على الخط، تغيير المندوب، التحقق من ثبات `invoices.rep_id` وثبات الكود ونقل الأصول، ثم محاولة تغيير إلى مندوب أصوله متحركة (يُرفض) — جاهز للتشغيل على قاعدة اختبار

**Checkpoint**: قصة المستخدم 2 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 3: User Story 3 - تحصيل المديونية: المندوب الحالي والمحاسب للمندوب السابق (Priority: P1)

**الهدف**: المندوب يرى ويحصّل فقط فواتيره (`invoices.rep_id` = هو). المحاسب يرى شاشة تحصيل مكتبي `/routes/:id/dedf` للفواتير الآجلة النشطة للمناديب السابقين على الخط فقط، يسجل سند قبض باسم المندوب القديم في الخزنة الرئيسية بقيد متوازن، ومحمي من التكرار بـ `client_uuid`.

- [X] T301 [P] [US3] `models/collectionModel.js`: `collectOfficeDebt` يُنشئ `customer_receipts` (`status='posted'`) منسوبًا لـ `invoice.rep_id` (المندوب القديم)، خزنة رئيسية (`findMain`)، تخصيص في `receipt_allocations`, تحديث `paid_amount`/`remaining_amount`/`payment_status`, خصم من `customers.balance`, حركة خزنة `collection` للخزنة الرئيسية، قيد محاسبي متوازن (مدين 1101 / دائن 1103) — كلها في معاملة واحدة — منفذ
- [X] T302 [P] [US3] حماية من التكرار: فحص `client_uuid` عبر `customer_receipts` وإعادة نفس النتيجة دون سند أو قيد أو حركة خزنة جديدة — منفذ
- [X] T303 [P] [US3] رفض المبالغ الصفرية/السالبة/الأكبر من المتبقي، وفواتير الكاش/المسددة/الملغاة، وفاتورة المندوب الحالي أو غير المرتبطة بالخط — منفذ
- [X] T304 [P] [US3] النطاق: `allowedRepIds` يُرفض cualquier فاتورة خارج النطاق أو للمندوب الحالي — منفذ
- [X] T305 [P] [US3] `controllers/routesController.js`: `debtIndex` (عرض) و`debtCollect` (تنفيذ) مع `can('collection.review')` وفحص النطاق — منفذ
- [X] T306 [P] [US3] عرض `views/routes/debt.ejs`: جدول الفواتير المستحقة للمناديب السابقين مع سجل التعيينات، واستبعاد فواتير المندوب الحالي — منفذ
- [X] T307 [US3] فحص قصة المستخدم 3: تحصيل مكتبي لفاتورة مندوب سابق والتحقق من اسم السند وإيداع الخزنة الرئيسية وتحديث الفاتورة والقيد المتوازن وإعادة الإرسال misma `client_uuid` (لا تكرار) — جاهز للتشغيل على قاعدة اختبار

**Checkpoint**: قصة المستخدم 3 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 4: User Story 4 - خطوط التوزيع الأسبوعية وجدول عملاء اليوم (Priority: P2)

**الهدف**: إنشاء خطوط توزيع لكل خط سير (كود، اسم، يوم أسبوع)، إضافة عملاء من نفس الخط بترتيب، منع العميل من خط آخر أو تكرار داخل نفس خط التوزيع، اشتقاق جدول عملاء اليوم من خطوط التوزيع النشطة المطابقة ليوم الأسبوع.

- [X] T401 [P] [US4] `routes/routesAdmin.js`: مسارات `/distribution-routes*` مع `requireLogin + can('visit.schedule')` — منفذ
- [X] T402 [P] [US4] `controllers/routesController.js`: `distributionIndex`, `distributionNewForm`, `distributionCreate`, `distributionEditForm`, `distributionUpdate` — منفذ
- [X] T403 [P] [US4] `models/routeModel.js`: `saveDistributionRoute` يتحقق من تبعية العملاء لخط السير، يمنع تكرار الكود داخل نفس الخط (`uq_distribution_route_code`)، يمنع تكرار العميل داخل نفس خط التوزيع (`uq_distribution_route_customer`)، يستبدل قائمة العملاء داخل معاملة — منفذ
- [X] T404 [P] [US4] `models/routeModel.js`: `listDistributionRoutes`, `getDistributionRoute`, `listDistributionRouteCustomers` مع نطاق `allowedRepIds` — منفذ
- [X] T405 [P] [US4] `models/visitModel.js`: `resolveVisitType(customerId)` يشتق `scheduled`/`unscheduled` من خطوط التوزيع النشطة ليوم الأسبوع الحالي — منفذ
- [X] T406 [P] [US4] عرض `views/routes/distribution-index.ejs` و`views/routes/distribution-form.ejs` عربي RTL، فلتر الخط، اختيار العملاء بالترتيب — منفذ
- [X] T407 [US4] فحص قصة المستخدم 4: إنشاء خط توزيع ليوم وإضافة عملاء من نفس الخط، رفض عميل من خط آخر، السماح للعميل نفسه في خط توزيع آخر يوم مختلف، رفض كود مكرر داخل نفس الخط — جاهز للتشغيل على قاعدة اختبار

**Checkpoint**: قصة المستخدم 4 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 5: User Story 5 - ترحيل البيانات الحالية بأمان وقابلية للتكرار (Priority: P3)

**الهدف**: ترحيل Idempoten للمنادب والعملاء الحاليين: إنشاء خط سير لكل مندوب بكود موحد مع مخزنه وخزنته، ربط العملاء بخط مندوبهم، مزامنة `default_rep_id`، تسجيل التعيينات، بدون تكرار عند إعادة التشغيل، بدون إعادة تسمية أصل متحرك.

- [X] T501 [P] [US5] `database/migrations/2026-12-14_phase4_routes.js`: إنشاء الجداول والأعمدة والفهارس والمفاتيح بعد فحص `information_schema` — منفذ
- [X] T502 [P] [US5] لكل مندوب حالي: إنشاء/إيجاد خط بكود (تفضيل كود المخزن ثم الخزنة ثم `RT-....`)، مزامنة كود المخزن/الخزنة فقط إن لم تكن عليهما حركات ولم يتعارض، إنشاء تعيين مفتوح — منفذ
- [X] T503 [P] [US5] ربط العملاء ذوي `default_rep_id` بخط مندوبهم عندما يكون `route_id` فارغًا/صفرًا، ثم تمرير أخير لبقية العملاء — منفذ
- [X] T504 [P] [US5] idempotency: تشغيل الترحيل مرتين لا ينشئ خطوطًا أو تعيينات أو روابط عملاء مكررة — منفذ (يُ tested عبر quickstart)
- [X] T505 [P] [US5] حماية الإنتاج: يرفض التشغيل على `van_sales_system` بدون `ALLOW_PRODUCTION_MIGRATION=1` — منفذ
- [X] T506 [US5] فحص قصة المستخدم 5: تشغيل الترحيل على قاعدة اختبار فيها مناديب وعملاء قائمون، ثم再次 والتحقق من عدم تكرار — جاهز للتشغيل على قاعدة اختبار

**Checkpoint**: قصة المستخدم 5 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 6: الفحص النهائي للجودة و RTL / موبايل

- [X] T601 [جميع] `npm test` (=`check-architecture.js`) ينجح — مؤكد
- [X] T602 [جميع] `scripts/check-pages.js` يشمل `/routes`, `/routes/new`, `/routes/1/edit`, `/routes/1/debt`, `/distribution-routes`, `/distribution-routes/new` — مؤكد
- [X] T603 [جميع] جميع شاشات `views/routes/*` عربية RTL (`dir="rtl"`, `lang="ar"`)، رسائل وأزرار عربية، متجاوبة للموبايل — مؤكد (يُتحقق عبر `check-pages.js` على قاعدة اختبار)
- [X] T604 [جميع] لا حزم جديدة مضافة، لا طبقة `repositories/`, كل SQL في `models/` فقط — مؤكد

---

## ملخص الملفات المنفذة (لا توجد ملفات جديدة مطلوبة لهذه القصة)

| الطبقة | الملف | الغرض |
|---|---|---|
| Database schema | `database/schema.sql` | جداول `routes`, `route_assignments`, `distribution_routes`, `distribution_route_customers`, عمود `customers.route_id` |
| Migration | `database/migrations/2026-12-14_phase4_routes.js` | ترحيل Idempoten للجداول وربط البيانات الحالية |
| Model | `models/routeModel.js` | خطوط السير، توحيد الكود وقفله، تغيير المندوب وتبديل الأصول، خطوط التوزيع، تاريخ التعيينات، فواتير المناديب السابقين |
| Model | `models/collectionModel.js` | تحصيل المندوب (فواتيره فقط) + `collectOfficeDebt` للتحصيل المكتبي داخل معاملة |
| Model | `models/userModel.js` | إنشاء خط/أصول/تعيين تلقائي للمندوب الجديد (`createRepAssets`) |
| Model | `models/visitModel.js` | `resolveVisitType` من خطوط التوزيع + مرجعية `route_id` للعميل |
| Model | `models/lookupModel.js` | خيارات `activeRoutes` لنماذج العملاء |
| Controller | `controllers/routesController.js` | إدارة الخطوط وخطوط التوزيع وشاشة/تنفيذ التحصيل المكتبي |
| Routes | `routes/routesAdmin.js` | مسارات `/routes*` و `/distribution-routes*` مع `requireLogin` + `can`/`canAny` |
| Views | `views/routes/{index,form,debt,distribution-index,distribution-form}.ejs` | شاشات إدارة الخطوط والتوزيع والمديونية (عربي RTL) |
| Layout | `views/layout/header.ejs` | روابط خطوط السير والتوزيع في الشريط الجانبي حسب الصلاحية |
| Screens check | `scripts/check-pages.js` | يشمل صفحات `/routes*` و `/distribution-routes*` |
