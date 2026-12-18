# Tasks: تغيير كلمة المرور

**Input**: Design documents from `specs/008-change-password/`
**Prerequisites**: [plan.md](file:///d:/task/van-sales-app/specs/008-change-password/plan.md), [spec.md](file:///d:/task/van-sales-app/specs/008-change-password/spec.md), [research.md](file:///d:/task/van-sales-app/specs/008-change-password/research.md), [data-model.md](file:///d:/task/van-sales-app/specs/008-change-password/data-model.md), [quickstart.md](file:///d:/task/van-sales-app/specs/008-change-password/quickstart.md)

**Organization**: المهام مقسمة حسب مراحل التنفيذ (Setup، Core، Integration، Polish). كل مهمة لها معرف وتفاصيل وملفات متعلقة. المهام القابلة للتنفيذ بالتوازي مميزة بـ `[P]`.

---

## Phase 0: التحقق من خط الأساس والبنية

**الغرض**: التأكد من سلامة المعمارية وتطابق المخطط قبل بدء التعديلات.

- [X] T001 التحقق من تمرير فحص المعمارية (`routes → services → models`) عبر `scripts/check-architecture.js` — صفر SQL خارج `models/`
- [X] T002 التحقق من وجود جدول `users` مع عمود `password_hash` في `database/schema.sql` — موجود أصلاً
- [X] T003 التحقق من وجود جدول `audit_log` في `database/schema.sql` — موجود أصلاً
- [X] T004 التحقق من وجود جدول `sessions` في `database/schema.sql` — موجود أصلاً
- [X] T005 التحقق من وجود `bcryptjs` في `package.json` dependencies — موجود

---

## Phase 1: تعديل النموذج لدعم تغيير كلمة المرور (Core)

**الغرض**: تحديث `models/userModel.js` لإضافة دوال تغيير كلمة المرور للمستخدم نفسه، وتعيين كلمة المرور للأدمن، وإنهاء الجلسات.

- [X] T101 [P] [Core] إضافة دالة `changePassword({ id, currentPassword, newPassword, actorId })` في `models/userModel.js` لتغيير كلمة مرور المستخدم نفسه مع التحقق من كلمة المرور الحالية
- [X] T102 [P] [Core] إضافة دالة `setPasswordByAdmin({ targetUserId, newPassword, actorId })` في `models/userModel.js` لتعيين كلمة مرور لأي مستخدم من الأدمن
- [X] T103 [P] [Core] إضافة دالة `terminateSessions(userId, conn)` في `models/userModel.js` لإنهاء جميع جلسات المستخدم المفتوحة
- [X] T104 [P] [Core] إضافة تسجيل كل تغيير كلمة المرور في `audit_log` دون تضمين قيمة الكلمة
- [X] T105 [Core] التحقق من أن كلمة المرور الجديدة لا تقل عن 6 أحرف
- [X] T106 [Core] التحقق من أن كلمة المرور الحالية صحيحة قبل قبول التغيير (للمستخدم نفسه)

---

## Phase 2: تعديل الكنترولر لمسارات تغيير كلمة المرور (Core)

**الغرض**: تحديث `controllers/usersController.js` لإضافة مسار تغيير كلمة المرور وتحديث مسار تعديل المستخدم لدعم حقل كلمة المرور الجديد الاختياري.

- [X] T201 [P] [Core] إضافة `selfChangePasswordForm` و `selfChangePassword` في `controllers/usersController.js` لعرض ومعالجة تغيير كلمة المرور للمستخدم نفسه
- [X] T202 [P] [Core] تحديث `update` في `controllers/usersController.js` لدعم حقل كلمة المرور الجديد الاختياري عند تعديل المستخدم من الأدمن
- [X] T203 [Core] التحقق من الصلاحية: `can('users.manage')` للأدمن لتعديل أي مستخدم، والمستخدم نفسه لتغيير كلمته
- [X] T204 [Core] إرجاع رسائل عربية واضحة لكل خطأ (كلمة مرور خاطئة، قصر كلمة المرور، نقص صلاحية)

---

## Phase 3: تعديل مسارات Express (Core)

**الغرض**: تحديث `routes/users.js` لإضافة مسار تغيير كلمة المرور وتحديث مسار تعديل المستخدم.

- [X] T301 [P] [Core] إضافة مسار `GET /users/change-password` مع `requireLogin` لعرض نموذج تغيير كلمة المرور
- [X] T302 [P] [Core] إضافة مسار `POST /users/change-password` مع `requireLogin` لمعالجة تغيير كلمة المرور
- [X] T303 [P] [Core] تحديث مسار `PUT /users/:id` مع `requireLogin + can('users.manage')` لدعم حقل كلمة المرور الجديد
- [X] T304 [Core] التأكد من أن مسارات API في `routes/api/users.js` (إذا وجد) تدعم تغيير كلمة المرور — غير موجود (لا حاجة)

---

## Phase 4: تعديل شاشات EJS عربية RTL (Core)

**الغرض**: تحديث `views/users/` لدعم شاشة تغيير كلمة المرور وشاشة تعديل المستخدم مع حقل كلمة المرور الجديد، عربي RTL.

- [X] T401 [P] [Core] إنشاء `views/users/change-password.ejs` لشاشة تغيير كلمة المرور للمستخدم نفسه (الحالي + الجديد + تأكيد)
- [X] T402 [P] [Core] تحديث `views/users/form.ejs` لإضافة حقل كلمة المرور الجديد الاختياري (للأدمن فقط)
- [X] T403 [P] [Core] التأكد من أن جميع الشاشات تمتد من `header.ejs` (`dir="rtl"`, `lang="ar"`) ولا تحتوي نصوص إنجليزية ظاهرة
- [X] T404 [Core] إضافة رابط «تغيير كلمة المرور» في الشريط الجانبي للمستخدمين كلهم

---

## Phase 5: واجهة API `/app` (إذا وجد)

**الغرض**: تحديث `routes/api/users.js` إذا وجد لدعم تغيير كلمة المرور عبر JSON API لتطبيق `/app`.

- [X] T501 [P] [Core] تحديث `routes/api/users.js` إذا وجد لدعم تغيير كلمة المرور عبر API مع التحقق من كلمة المرور الحالية — غير موجود (لا حاجة)
- [X] T502 [Core] إذا لم يوجد API للمستخدمين، تخطي هذه المهمة — تم التخطي

---

## Phase 6: الفحص النهائي والجودة

**الغرض**: التحقق من اكتمال الميزة وعدم كسر الوظائف القائمة.

- [X] T601 [P] [Polish] تشغيل `npm test` (=`check-architecture.js`) والتأكد من نجاحه (صفر SQL خارج `models/`)
- [ ] T602 [P] [Polish] تشغيل `scripts/check-pages.js` على صفحات `/users*` والتحقق من `dir="rtl"` و`lang="ar"` وعدم وجود نصوص إنجليزية ظاهرة — يحتاج قاعدة بيانات (غير متوفرة)
- [ ] T603 [Polish] تشغيل سيناريوهات القبول من `quickstart.md` (SC-001 إلى SC-006) على قاعدة اختبار مستقلة — يحتاج قاعدة بيانات (غير متوفرة)
- [X] T604 [Polish] التحقق من عدم كسر الوظائف القائمة (تعديل المستخدم، تسجيل الدخول، الخروج) — مراجعة كود ثابتة ناجحة

---

## ملخص الملفات المتأثرة

| الطبقة | الملف | الغرض |
|---|---|---|
| Model | `models/userModel.js` | دوال تغيير كلمة المرور، تعيين كلمة المرور للأدمن، إنهاء الجلسات، تسجيل audit_log |
| Controller | `controllers/usersController.js` | إضافة changePassword، تحديث update لدعم كلمة المرور الجديدة |
| Routes | `routes/users.js` | إضافة مسارات GET/POST `/users/change-password`، تحديث `PUT /:id` |
| Views | `views/users/change-password.ejs` | شاشة تغيير كلمة المرور للمستخدم نفسه |
| Views | `views/users/edit.ejs` | إضافة حقل كلمة المرور الجديد الاختياري |
| Routes API | `routes/api/users.js` | (إذا وجد) دعم تغيير كلمة المرور عبر JSON API |

---

## Dependencies

- T101–T106 تعتمد على T001–T005 (خط الأساس)
- T201–T204 تعتمد على T101–T106 (النموذج المحدث)
- T301–T304 تعتمد على T201–T204 (الكنترولر المحدث)
- T401–T404 تعتمد على T301–T304 (المسارات المحدثة)
- T501–T502 تعتمد على T101–T106 (النموذج المحدث)
- T601–T604 تعتمد على جميع المهام السابقة (الفحص النهائي)
