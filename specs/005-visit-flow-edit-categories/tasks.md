# Tasks: مسار الزيارة وتعديل السجلات وتصنيفات الفاتورة

**Input**: Design documents from `specs/005-visit-flow-edit-categories/`
**Prerequisites**: [plan.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/plan.md), [spec.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/spec.md), [research.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/research.md), [data-model.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/data-model.md), [api-and-ssr.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/contracts/api-and-ssr.md)

**Organization**: المهام مقسمة حسب قصص المستخدم (P1 ثم P2 ثم P3) بحيث يمكن تنفيذ كل قصة واختبارها بشكل مستقل، مع مهمة فحص في نهاية كل قصة، وعلامة `[P]` للمهام القابلة للتنفيذ بالتوازي.

---

## Phase 1: Setup & Audit Baseline

**Purpose**: التحقق من حالة قاعدة البيانات والتهيئة الأساسية قبل بدء التعديلات

- [X] T001 التحقق من تمرير فحص المعمارية وتطابق المخطط المرجعي الحالي عبر `scripts/check-architecture.js` و`scripts/schema-drift.js`

---

## Phase 2: User Story 1 - الرجوع التلقائي لصفحة الزيارة بعد الحفظ أو الإلغاء (Priority: P1) 🎯 MVP

**Goal**: بعد حفظ (إنشاء أو تعديل) أو إلغاء فاتورة أو تحصيل أو مرتجع مرتبط بزيارة، يرجع المستخدم تلقائيًا إلى `/visits/:id` مع رسالة نجاح عربية في كل من EJS و`/app`، ويبقى في النموذج عند فشل الحفظ.

**Independent Test**: إنشاء فاتورة ومرتجع وتحصيل من زيارة مفتوحة في `/app` وفي EJS، والتأكد من التوجيه التلقائي إلى `/visits/:id` عند النجاح، والبقاء في النموذج مع رسالة الخطأ عند الفشل، والرجوع للزيارة عند الضغط على «إلغاء».

- [X] T002 [P] [US1] تعديل مسار الرجوع بعد حفظ الفاتورة في `controllers/invoicesController.js` ليوجه إلى `/visits/:visit_id` عند وجود `visit_id` مع الإبقاء في النموذج عند الخطأ
- [X] T003 [P] [US1] تعديل مسار الرجوع بعد حفظ المرتجع في `controllers/invoiceReturnsController.js` ليوجه إلى `/visits/:visit_id` عند وجود `visit_id` مع الإبقاء في النموذج عند الخطأ
- [X] T004 [P] [US1] التحقق من مسار الرجوع بعد حفظ التحصيل في `routes/collections.js` وضبطه ليعيد التوجيه إلى `/visits/:id` عند النجاح والبقاء عند الخطأ
- [X] T005 [P] [US1] إضافة زر «إلغاء» يرجع إلى `/visits/<%= visit_id %>` في نماذج EJS `views/invoices/new.ejs` و`views/invoice_returns/new.ejs` (التحصيل في EJS مدمج أصلًا داخل `views/visits/view.ejs`)
- [X] T006 [US1] تعديل توجيه ما بعد إنشاء الفاتورة في `frontend/src/pages/InvoiceForm.vue` لينتقل إلى `{ name: 'visit-detail', params: { id: state.visit_id } }` مع رسالة نجاح عربية، وإضافة زر «إلغاء» صريح للرجوع للزيارة
- [X] T007 [US1] فحص قصة المستخدم 1: إضافة اختبار التوجيه إلى `/visits/:id` (معيار القبول أ) في `scripts/smoke-test-visits.js` وتشغيله للتحقق المستقل

**Checkpoint**: User Story 1 مكتملة وقابلة للاختبار بشكل مستقل (MVP).

---

## Phase 3: User Story 2 - زر التعديل في صفحة الزيارة مع القفل بعد الإقفال (Priority: P1)

**Goal**: توفير زر «تعديل» على كل سطر فاتورة وتحصيل ومرتجع داخل الزيارة المفتوحة (بتعبئة الحقول التشغيلية فقط وقفل العميل/الزيارة/رقم المستند)، وتنفيذ التعديل على المرحَّل بعكس القديم ثم تسجيل الجديد في معاملة واحدة مع `audit_log`، وإخفاء الزر ورفض الطلب بعد الإقفال. *(ملاحظة: تعديل وإلغاء مسودة الفاتورة منفّذ مسبقًا في `models/invoiceModel.js` و`routes/api/invoices.js` و`InvoiceForm.vue` و`VisitDetail.vue`).*

**Independent Test**: تعديل فاتورة وتحصيل ومرتجع داخل زيارة مفتوحة والتحقق من تحديث القيم وتسجيل `audit_log`، ثم إقفال الزيارة والتحقق من اختفاء أزرار التعديل ورفض الخادم أي محاولة `PUT`.

- [X] T008 [P] [US2] إضافة دعم تعديل الفاتورة المرحَّلة داخل زيارة مفتوحة (`updatePosted`: عكس المخزون والخزينة/العميل والقيد النشط غير المعكوس وإعادة الترحيل في معاملة واحدة، مع تحديث استعلام الإلغاء لاختيار أحدث قيد `sale` غير معكوس، وتسجيل `invoice_posted_updated` في `audit_log` مع الحفاظ على `invoices.customer_id` و`invoices.visit_id` مقفلين حسب `data-model.md`) في `models/invoiceModel.js`
- [X] T009 [P] [US2] إضافة `updateInVisit` في `models/collectionModel.js` لدعم تعديل التحصيل المسودة والمرحَّل (عكس القديم وإعادة التسجيل في معاملة واحدة + تسجيل `collection_updated` في `audit_log` وقفل التعديل إذا كانت `visits.status` ليست `'open'` حسب `data-model.md`)
- [X] T010 [P] [US2] إضافة `updateInVisit` في `models/invoiceReturnModel.js` لدعم تعديل المرتجع المسودة والمرحَّل (عكس القديم وإعادة التسجيل في معاملة واحدة + تسجيل `invoice_return_updated` في `audit_log` وقفل التعديل إذا كانت `visits.status` ليست `'open'` حسب `data-model.md`)
- [X] T011 [P] [US2] إضافة مدخلات التحقق لتعديل التحصيل وتعديل المرتجع (`updateCollection`, `updateReturn`) في `scripts/validators/visitValidator.js`
- [X] T012 [US2] تضمين تخصيصات التحصيل (`allocations`) في استعلام تفاصيل الزيارة في `models/visitModel.js` وتحديث `routes/api/invoices.js` لدعم تعديل الفاتورة المرحَّلة داخل زيارة مفتوحة (يعتمد على T008)
- [X] T013 [US2] إضافة معالجات `updateCollection` و`updateReturn` في `controllers/visitsApiController.js` وربط مساري `PUT /:id/collections/:collectionId` و`PUT /:id/returns/:returnId` في `routes/api/visits.js` (يعتمد على T009, T010, T011)
- [X] T014 [US2] إضافة زر «تعديل» على سطور التحصيلات والمرتجعات في `frontend/src/pages/VisitDetail.vue` (يظهر مع `canWork` فقط ويفتح نفس نموذج التحصيل/المرتجع معبّأً بالبيانات الحالية مع قفل العميل والزيارة) (يعتمد على T012, T013)
- [X] T015 [US2] فحص قصة المستخدم 2: إضافة اختبارات زر التعديل والقفل بعد الإقفال والتحقق من `audit_log` (معيار القبول ب) في `scripts/smoke-test-visits.js` وتشغيلها

**Checkpoint**: User Stories 1 و2 مكتملتان وقابلتان للاختبار بشكل مستقل.

---

## Phase 4: User Story 3 - زيارة مفتوحة واحدة فقط للمندوب (Priority: P2)

**Goal**: استكمال فرض قاعدة زيارة مفتوحة واحدة لكل مندوب عبر كافة نقاط الدخول (بما فيها بدء الزيارة المجدولة) وإصلاح الرسائل العربية المعطوبة وإظهار زر «العودة للزيارة المفتوحة» في الواجهة. *(ملاحظة: `findOpenByRep` منفّذ مسبقًا في `ensureOpenVisit` بـ `models/visitModel.js`).*

**Independent Test**: فتح زيارة لعميل (أ) ثم محاولة فتح زيارة جديدة أو بدء زيارة مجدولة لعميل (ب)، والتحقق من رفض الخادم برسالة عربية واضحة (`409 VISIT_ALREADY_OPEN`) وظهور زر «العودة للزيارة المفتوحة» في الواجهة.

- [ ] T016 [US3] إصلاح النصوص العربية المعطوبة في `ensureOpenVisit` وإضافة فحص `findOpenByRep(repId, conn, visit.id)` داخل `startScheduled` في `models/visitModel.js` مع إرجاع `openVisitId` و`visitNo` في خطأ `VISIT_ALREADY_OPEN`
- [ ] T017 [US3] تحديث `frontend/src/pages/Visits.vue` لعرض رسالة الخطأ العربية وزر «العودة للزيارة المفتوحة» عند استلام `VISIT_ALREADY_OPEN` من الخادم (يعتمد على T016)
- [ ] T018 [US3] فحص قصة المستخدم 3: إضافة اختبار منع فتح زيارة ثانية لأي عميل (يدويًا، ببدء زيارة مجدولة، وبالفتح التلقائي من فاتورة أو مرتجع) مع وجود زيارة مفتوحة (معيار القبول د) في `scripts/smoke-test-visits.js` وتشغيله

**Checkpoint**: User Story 3 مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 5: User Story 4 - تصنيفات الأصناف والفلترة داخل الفاتورة (Priority: P3)

**Goal**: إنشاء جدول `item_categories` وعمود `items.category_id` بترحيل Idempotent متزامن مع `schema.sql` و`seed.sql`، وتوفير شاشة إدارة التصنيفات وربط الأصناف بها للأدمن، وإضافة شريط فلترة أفقي RTL قابل للتمرير في نموذج الفاتورة للعرض فقط.

**Independent Test**: إضافة تصنيفات نشطة ومعطلة وربط أصناف بها، والتحقق من عدد الأزرار في نموذج الفاتورة، وإضافة كمية من تصنيف ثم التبديل لتصنيف آخر والتأكد من بقاء الكمية في الحساب والمعاينة.

- [ ] T019 [P] [US4] إنشاء سكربت الترحيل Idempotent `database/migrations/2026-12-16_item_categories.js` لإنشاء جدول `item_categories` (`name` فريد غير فارغ، `sort_order`، `is_active`) وإضافة عمود `items.category_id` (يقبل `NULL` مع `ON DELETE SET NULL`) حسب `data-model.md`
- [ ] T020 [P] [US4] تحديث `database/schema.sql` و`database/seed.sql` بتعريف `item_categories` و`items.category_id` وبذور التصنيفات الافتراضية المطابقة لـ `data-model.md`
- [ ] T021 [P] [US4] إضافة دالة `activeCategories` في `models/lookupModel.js` لقراءة التصنيفات النشطة مرتبة بـ `sort_order, name`
- [ ] T022 [US4] إضافة وحدة CRUD لإدارة تصنيفات الأصناف `/item-categories` وإضافة حقل `category_id` الاختياري في CRUD الأصناف بـ `routes/simpleModules.js` وربطه في `server.js` وقائمة التنقل الجانبية `views/layout/header.ejs` (يعتمد على T019, T021)
- [ ] T023 [P] [US4] تحديث `formData` في `models/invoiceModel.js` ومسار `GET /api/invoices/meta` في `routes/api/invoices.js` لإرجاع `categories` النشطة (`sort_order`) و`category_id` على كل صنف في `custody` (يعتمد على T019)
- [ ] T024 [US4] إضافة شريط أزرار التصنيفات الأفقي القابل للتمرير (RTL) فوق قائمة الأصناف في `frontend/src/pages/InvoiceForm.vue` (زر «الكل» افتراضيًا + التصنيفات النشطة + «غير مصنّف» عند وجود أصناف بلا تصنيف، مع إلغاء التحديد بالضغط الثاني، وعدم مسح الكميات أو التأثير على المعاينة) (يعتمد على T023)
- [ ] T025 [US4] فحص قصة المستخدم 4: تشغيل الترحيل `node database/migrations/2026-12-16_item_categories.js` وإضافة اختبار تصنيفات الفاتورة (معيار القبول ج) في `scripts/smoke-test-visits.js` وتشغيله

**Checkpoint**: جميع قصص المستخدم (US1–US4) مكتملة وقابلة للاختبار بشكل مستقل.

---

## Phase 6: Polish & Cross-Cutting Verification

**Purpose**: البناء النهائي والتحقق الشامل من RTL والمعمارية ومطابقة المخطط

- [ ] T026 [P] تحديث `scripts/check-pages.js` للتحقق من `dir="rtl"` وخلو النصوص الإنجليزية الظاهرة في الصفحات الجديدة والمعدّلة (`/item-categories` وشاشات الزيارة والفاتورة)
- [ ] T027 بناء تطبيق المبيعات عبر `npm run app:build` وتشغيل التحقق الشامل: `npm run check:architecture` و`node scripts/schema-drift.js` و`node scripts/check-pages.js` و`node scripts/smoke-test-visits.js`

---

## Dependencies & Execution Order

### Phase Dependencies
- **Setup (Phase 1)**: تبدأ فورًا.
- **US1 (Phase 2 - P1)** و**US2 (Phase 3 - P1)** و**US3 (Phase 4 - P2)** و**US4 (Phase 5 - P3)**: مستقلة وظيفيًا عن بعضها ويمكن تنفيذها بالتسلسل `US1 → US2 → US3 → US4` أو بالتوازي من فرق مختلفة (مع مراعاة عدم تعارض التعديلات في `VisitDetail.vue` و`InvoiceForm.vue` و`smoke-test-visits.js`).
- **Polish (Phase 6)**: بعد اكتمال جميع القصص.

### Parallel Opportunities
- **داخل US1**: المهام `T002, T003, T004, T005` تعمل على ملفات مستقلة بالكامل ويمكن تنفيذها بالتوازي `[P]`.
- **داخل US2**: المهام `T008, T009, T010, T011` تعمل على `models/` و`validators/` مختلفة ويمكن تنفيذها بالتوازي `[P]`.
- **داخل US4**: المهام `T019, T020, T021, T023` تعمل على ملفات مستقلة ويمكن تنفيذها بالتوازي `[P]`.

## Implementation Strategy

1. **MVP أولًا**: إتمام Phase 1 + Phase 2 (US1) للتحقق من مسار الرجوع التلقائي للزيارة في EJS و`/app`.
2. **استكمال P1**: تنفيذ Phase 3 (US2) لتغطية تعديل التحصيلات والمرتجعات والمرحَّل مع `audit_log` والقفل بعد الإقفال.
3. **تنفيذ P2 ثم P3**: تنفيذ Phase 4 (US3) ثم Phase 5 (US4) تباعًا مع اختبار كل قصة عند نقطة التحقق الخاصة بها، ثم تشغيل Phase 6 النهائي.
