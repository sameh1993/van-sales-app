# Tasks: مرتجع العميل بأكتر من صنف

**Input**: Design documents from `specs/007-multi-item-return/`
**Prerequisites**: [plan.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/plan.md), [spec.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/spec.md), [research.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/research.md), [data-model.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/data-model.md), [quickstart.md](file:///d:/task/van-sales-app/specs/007-multi-item-return/quickstart.md)

**Organization**: المهام مقسمة حسب مراحل التنفيذ (Setup، Core، Integration، Polish). كل مهمة لها معرف وتفاصيل وملفات متعلقة. المهام القابلة للتنفيذ بالتوازي مميزة بـ `[P]`.

---

## Phase 0: التحقق من خط الأساس والبنية

**الغرض**: التأكد من سلامة المعمارية وتطابق المخطط قبل بدء التعديلات.

- [X] T001 التحقق من تمرير فحص المعمارية (`routes → services → models`) عبر `scripts/check-architecture.js` — صفر SQL خارج `models/`
- [X] T002 التحقق من وجود جداول `invoice_returns` و `invoice_return_items` في `database/schema.sql` — موجودة أصلاً، لا تحتاج ترحيل
- [X] T003 التحقق من وجود القيد الفريد `UNIQUE (invoice_return_id, invoice_item_id)` في جدول `invoice_return_items` — تمت إضافته إلى `schema.sql` + ترحيل Idempotent جديد

---

## Phase 1: تعديل النموذج لدعم حالات الدورة الحياتية ونطاق الصلاحية (Core)

**الغرض**: تحديث `models/invoiceReturnModel.js` لدعم حالات draft/active/cancelled، التحقق من نطاق الصلاحية (own للمندوب، all/team للإدارة)، ومنع تكرار سطر الفاتورة داخل المرتجع.

- [X] T101 [P] [Core] إضافة دالة `findForUpdate(id, conn)` في `models/invoiceReturnModel.js` لقفل صف المرتجع أثناء التعديل/الإلغاء
- [X] T102 [P] [Core] تحديث `insert` لدعم حالة `status` dinámica (draft/active) وليس draft ثابتاً فقط
- [X] T103 [P] [Core] إضافة التحقق من UNIQUE على `(invoice_return_id, invoice_item_id)` في `insertItem` لمنع تكرار سطر الفاتورة داخل المرتجع
- [X] T104 [P] [Core] إضافة دالة `listByScope(repIds, conn)` في `models/invoiceReturnModel.js` لجلب المرتاجعات حسب نطاق الصلاحية
- [X] T105 [Core] التحقق من أن `createDraft` يرفض إنشاء مرتجع لفاتورة لا تخص المندوب المنشئ (نطاق own)
- [X] T106 [Core] التحقق من أن `updateInVisit` يسمح بالتعديل فقط عندما `status = 'draft'` قبل الترحيل

---

## Phase 2: تعديل الكنترولر لمسارات التعديل والتفاصيل (Core)

**الغرض**: تحديث `controllers/invoiceReturnsController.js` لإضافة مسارات التعديل، التفاصيل مع حالة الدورة الحياتية، ونطاق الصلاحية.

- [X] T201 [P] [Core] إضافة `editForm` في `controllers/invoiceReturnsController.js` لعرض نموذج تعديل المرتجع المسودة
- [X] T202 [P] [Core] إضافة `update` في `controllers/invoiceReturnsController.js` لمعالجة تعديل المرتجع (عكس السطور القديمة ثم تسجيل الجديدة)
- [X] T203 [Core] تحديث `view` لعرض حالة المرتجع (draft/active/cancelled) مع شارة عربية مناسبة
- [X] T204 [Core] تحديث `index` لعرض جميع المرتاجعات للمشرف/الأدمن (read-only) ومرتجعات المندوب فقط للمندوب
- [X] T205 [Core] إضافة فحص الصلاحية `canEditReturn` ليشمل `invoice_return.update` للتعديل و `invoice_return.view` للعرض

---

## Phase 3: تعديل مسارات Express (Core)

**الغرض**: تحديث `routes/invoiceReturns.js` لإضافة مسارات التعديل والإلغاء والتفاصيل مع الحماية بالصلاحية.

- [X] T301 [P] [Core] إضافة مسار `GET /invoice-returns/:id/edit` مع `requireLogin + can('invoice_return.update')`
- [X] T302 [P] [Core] إضافة مسار `PUT /invoice-returns/:id` مع `requireLogin + can('invoice_return.update')`
- [X] T303 [P] [Core] تحديث مسار `POST /invoice-returns/:id/cancel` لدعم إلغاء المرتجع المسودة والنشط
- [X] T304 [Core] تحديث مسار `GET /invoice-returns/:id` لعرض تفاصيل المرتجع مع حالة الدورة الحياتية

---

## Phase 4: تعديل شاشات EJS عربية RTL (Core)

**الغرض**: تحديث `views/invoice_returns/` لدعم متعدد الأصناف، حالات الدورة الحياتية، ونطاق الصلاحية، Arabi RTL.

- [X] T401 [P] [Core] تحديث `views/invoice_returns/new.ejs` لدعم إضافة عدة أصناف من نفس الفاتورة مع التحقق من الكمية المتاحة والسعر من snapshot
- [X] T402 [P] [Core] تحديث `views/invoice_returns/list.ejs` لعرض جميع المرتاجعات مع فلتر حسب النطاق (المندوب يرى seines، المشرف يرى الجميع)
- [X] T403 [P] [Core] تحديث `views/invoice_returns/view.ejs` لعرض حالة المرتجع (draft/active/cancelled) مع شارة عربية وأزرار تعديل/إلغاء حسب الحالة والصلاحية
- [X] T404 [Core] إنشاء `views/invoice_returns/edit.ejs` لنموذج تعديل المرتجع المسودة مع تعبئة البيانات الحالية
- [X] T405 [Core] التأكد من أن جميع الشاشات تمتد من `header.ejs` (`dir="rtl"`, `lang="ar"`) ولا تحتوي نصوص إنجليزية ظاهرة

---

## Phase 5: تعديل خدمة المرتجع وواجهة API (إذا وجد)

**الغرض**: تحديث `services/invoiceReturnService.js` و `routes/api/invoiceReturns.js` إذا وجد لدعم متعدد الأصناف ونطاق الصلاحية.

- [X] T501 [P] [Core] تحديث `services/invoiceReturnService.js` لدعم إنشاء وتعديل متعدد الأصناف مع معاملة ذرية
- [X] T502 [Core] تحديث `routes/api/invoiceReturns.js` إذا وجد لدعم مسارات التعديل والتفاصيل مع نطاق الصلاحية — غير موجود (لا حاجة)

---

## Phase 6: الفحص النهائي والجودة

**الغرض**: التحقق من اكتمال الميزة وعدم كسر الوظائف القائمة.

- [X] T601 [P] [Polish] تشغيل `npm test` (=`check-architecture.js`) والتأكد من نجاحه (صفر SQL خارج `models/`)
- [ ] T602 [P] [Polish] تشغيل `scripts/check-pages.js` على صفحات `/invoice-returns*` والتحقق من `dir="rtl"` و`lang="ar"` وعدم وجود نصوص إنجليزية ظاهرة — يحتاج قاعدة بيانات (غير متوفرة)
- [ ] T603 [Polish] تشغيل سيناريوهات القبول من `quickstart.md` (SC-001 إلى SC-009) على قاعدة اختبار مستقلة — يحتاج قاعدة بيانات (غير متوفرة)
- [X] T604 [Polish] التحقق من عدم كسر الوظائف القائمة (المرتجع المفرد، الإلغاء، الترحيل عند إقفال الزيارة) — مراجعة كود ثابتة ناجحة

---

## ملخص الملفات المتأثرة

| الطبقة | الملف | الغرض |
|---|---|---|
| Model | `models/invoiceReturnModel.js` | دعم حالات الدورة الحياتية، نطاق الصلاحية، منع تكرار السطر، معاملة ذرية |
| Controller | `controllers/invoiceReturnsController.js` | إضافة editForm و update، تحديث view و index |
| Routes | `routes/invoiceReturns.js` | إضافة مسارات التعديل والإلغاء والتفاصيل |
| Service | `services/invoiceReturnService.js` | تحديث create و formData و detail لدعم متعدد الأصناف |
| Views | `views/invoice_returns/{list,new,view,edit}.ejs` | شاشات عربية RTL للدعم متعدد الأصناف وحالات الدورة الحياتية |
| Routes API | `routes/api/invoiceReturns.js` | (إذا وجد) تحديث لدعم التعديل والتفاصيل |

---

## Dependencies

- T101–T106 تعتمد على T001–T003 (خط الأساس)
- T201–T205 تعتمد على T101–T106 (النموذج المحدث)
- T301–T304 تعتمد على T201–T205 (الكنترولر المحدث)
- T401–T405 تعتمد على T301–T304 (المسارات المحدثة)
- T501–T502 تعتمد على T101–T106 (النموذج المحدث)
- T601–T604 تعتمد على جميع المهام السابقة (الفحص النهائي)
