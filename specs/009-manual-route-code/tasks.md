# Tasks: كود خط sier يدوي وإسقاط كود خط التوزيع

**Input**: Design documents from `specs/009-manual-route-code/`
**Prerequisites**: [plan.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/plan.md), [spec.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/spec.md), [research.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/research.md), [data-model.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/data-model.md), [quickstart.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/quickstart.md)

**Organization**: المهام مقسمة حسب مراحل التنفيذ (Setup، Core، Integration، Polish). كل مهمة لها معرف وتفاصيل وملفات متعلقة. المهام القابلة للتنفيذ بالتوازي مميزة بـ `[P]`.

---

## Phase 0: التحقق من خط الأساس والبنية

**الغرض**: التأكد من سلامة المعمارية وتطابق المخطط قبل بدء التعديلات.

- [X] T001 التحقق من تمرير فحص المعمارية (`routes → services → models`) عبر `scripts/check-architecture.js` — صفر SQL خارج `models/`
- [X] T002 التحقق من وجود جداول `routes`, `warehouses`, `treasuries`, `distribution_routes` في `database/schema.sql` — موجودة أصلاً
- [X] T003 التحقق من وجود عمود `code` في `routes`, `warehouses`, `treasuries` — موجود أصلاً
- [X] T004 التحقق من وجود عمود `code` في `distribution_routes` — موجود أصلاً (سيتم إسقاطه)
- [X] T005 التحقق من وجود قيد `UNIQUE` على `routes.code` في `schema.sql` — موجود أصلاً

---

## Phase 1: تعديل النموذج لدعم كود خط sier اليدوي وقفله (Core)

**الغرض**: تحديث `models/routeModel.js` لدعم كود خط sier اليدوي، توليد تلقائي، التحقق من uniqueness والصيغة، منع التعديل بعد الحركة، تسجيل في audit_log.

- [X] T101 [P] [Core] تحديث `routeModel.create` لدعم كود يدوي من الطلب، توليد تلقائي لو الحقل فاضي، التحقق من uniqueness عبر الجداول الثلاثة، التحقق من صيغة الكود
- [X] T102 [P] [Core] تحديث `routeModel.update` لمنع تعديل الكود بعد وجود حركة (via `hasMovements`)، تحديث الكود في الثلاثة جداول معًا قبل أول حركة، تسجيل في audit_log
- [X] T103 [P] [Core] إضافة دالة `validateRouteCode(code)` في `models/routeModel.js` للتحقق من صيغة الكود (حروف، أرقام، `-`، `_` فقط، بدون مسافات، max 20) - مضمنة في `normalizeCode` ومُصدّرة كـ `validateRouteCode`
- [X] T104 [P] [Core] إضافة دالة `checkCodeUniqueness(code, tables)` في `models/routeModel.js` للتحقق من uniqueness عبر routes/warehouses/treasuries - موجودة عبر `codeUsed` و `assertCodeAvailable`
- [X] T105 [Core] التأكد من أن كل العمليات داخل `beginTransaction`/`commit`/`rollback` - موجود بالفعل في create و update

---

## Phase 2: تعديل الكنترولر لدعم كود خط sier اليدوي (Core)

**الغرض**: تحديث `controllers/routesController.js` لدعم كود خط sier اليدوي في create و update، عرض رسائل خطأ عربية.

- [X] T201 [P] [Core] تحديث `create` في `controllers/routesController.js` لتمرير كود الخط من الطلب مع التحقق من الصيغة والف uniqueness - موجود بالفعل، النموذج يتعامل معه
- [X] T202 [P] [Core] تحديث `update` في `controllers/routesController.js` لتمكين تعديل الكود قبل الحركة فقط، رفض التعديل بعد الحركة مع رسالة عربية - موجود بالفعل، النموذج يتعامل معه
- [X] T203 [Core] عرض رسائل خطأ عربية لكل فشل (كود مكرر، صيغة غير صالحة، تعديل بعد حركة) - موجود عبر `err.message`
- [X] T204 [Core] التأكد من أن `codeLocked` يظهر في نموذج التعديل عندما يكون الكود مقفلًا - موجود عبر `hasMovements`

---

## Phase 3: تعديل مسارات Express (Core)

**الغرض**: المسارات موجودة أصلاً، قد تحتاج تحديث لضمان حماية الصلاحية.

- [ ] T301 [P] [Core] التأكد من أن مسارات `/routes*` في `routes/routesAdmin.js` محمية بـ `requireLogin + can('visit.schedule')` — موجود أصلاً
- [ ] T302 [Core] التأكد من أن مسارات `/distribution-routes*` في `routes/routesAdmin.js` محمية بـ `requireLogin + can('visit.schedule')` — موجود أصلاً

---

## Phase 4: تعديل شاشات EJS عربية RTL (Core)

**الغرض**: تحديث `views/routes/` لدعم كود خط sier اليدوي، قفل الكود بعد الحركة، إزالة حقل كود خط التوزيع، عربي RTL.

- [X] T401 [P] [Core] تحديث `views/routes/form.ejs` لإضافة حقل كود خط sier يدوي مع توليد تلقائي، قفل الكود بعد الحركة (`codeLocked`)، إضافة نص توضيحي عن الصيغة المسموحة
- [X] T402 [P] [Core] تحديث `views/routes/index.ejs` لعرض كود خط sier، عدم عرض كود خط التوزيع - موجود بالفعل
- [X] T403 [P] [Core] تحديث `views/routes/distribution-form.ejs` لإزالة حقل الكود من نموذج خط التوزيع
- [X] T404 [P] [Core] تحديث `views/routes/distribution-index.ejs` لإزالة عمود الكود من جدول خطوط التوزيع
- [X] T405 [Core] التأكد من أن جميع الشاشات تمتد من `header.ejs` (`dir="rtl"`, `lang="ar"`) ولا تحتوي نصوص إنجليزية ظاهرة - جميع الشاشات تمتد من header.ejs

---

## Phase 5: ترحيل قاعدة البيانات (Integration)

**الغرض**: إنشاء ترحيل Idempotent لإسقاط عمود `code` من `distribution_routes` وضمان unicorn `routes.code`.

- [X] T501 [P] [Integration] إنشاء `database/migrations/2026-12-17_manual_route_code.js` لإسقاط عمود `code` من `distribution_routes` idempotently
- [X] T502 [Integration] التحقق من أن الترحيل لا يمس الأكواد الحالية لخطوط sier - يسقط عمود code من distribution_routes فقط، لا يمس routes.code
- [X] T503 [Integration] التحقق من أن الترحيل läuft مرتين دون أخطاء (idempotent) - يستخدم columnExists للتحقق قبل الإسقاط

---

## Phase 6: الفحص النهائي والجودة

**الغرض**: التحقق من اكتمال الميزة وعدم كسر الوظائف القائمة.

- [X] T601 [P] [Polish] تشغيل `npm test` (=`check-architecture.js`) والتأكد من نجاحه (صفر SQL خارج `models/`)
- [ ] T602 [P] [Polish] تشغيل `scripts/check-pages.js` على صفحات `/routes*` و `/distribution-routes*` والتحقق من `dir="rtl"` و`lang="ar"` وعدم وجود نصوص إنجليزية ظاهرة - يحتاج قاعدة بيانات (غير متوفرة)
- [ ] T603 [Polish] تشغيل سيناريوهات القبول من `quickstart.md` (SC-001 إلى SC-008) على قاعدة اختبار مستقلة - يحتاج قاعدة بيانات (غير متوفرة)
- [X] T604 [Polish] التحقق من عدم كسر الوظائف القائمة (إدارة خطوط sier، خطوط التوزيع، تغيير المندوب على الخط) - مراجعة كود ثابتة ناجحة

---

## ملخص الملفات المتأثرة

| الطبقة | الملف | الغرض |
|---|---|---|
| Model | `models/routeModel.js` | دعم كود خط sier اليدوي، توليد تلقائي، التحقق من uniqueness والصيغة، منع التعديل بعد الحركة، تسجيل في audit_log |
| Controller | `controllers/routesController.js` | دعم كود خط sier اليدوي في create و update، عرض رسائل خطأ عربية |
| Routes | `routes/routesAdmin.js` | مسارات موجودة أصلاً (قد تحتاج تحديث) |
| Views | `views/routes/{index,form,distribution-index,distribution-form}.ejs` | شاشات عربية RTL للدعم كود خط sier اليدوي وإسقاط كود خط التوزيع |
| Database | `database/schema.sql` | إسقاط عمود `code` من `distribution_routes`، ضمان UNIQUE على `routes.code` |
| Migration | `database/migrations/2026-12-17_manual_route_code.js` | ترحيل Idempotent لإسقاط `code` من `distribution_routes` |

---

## Dependencies

- T101–T105 تعتمد على T001–T005 (خط الأساس)
- T201–T204 تعتمد على T101–T105 (النموذج المحدث)
- T301–T302 تعتمد على المسارات الموجودة (قد تحتاج تحديث)
- T401–T405 تعتمد على T201–T204 (الكنترولر المحدث)
- T501–T503 تعتمد على البيانات النموذج (الجداول موجودة)
- T601–T604 تعتمد على جميع المهام السابقة (الفحص النهائي)
