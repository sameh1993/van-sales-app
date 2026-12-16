# Implementation Plan: خطوط السير وخطوط التوزيع الأسبوعية وربط المديونية بالمندوب البائع

**Branch**: `006-routes-distribution` | **Date**: 2026-12-16 | **Spec**: [spec.md](file:///d:/task/van-sales-app/specs/006-routes-distribution/spec.md)

**Input**: Feature specification from `/specs/006-routes-distribution/spec.md`

## Summary

تنفيذ متطلبات المرحلة الرابعة (القسمان `1.12.9` و`1.12.10` من `PROJECT_CONTEXT.md`) مع قاعدة بقاء المديونية باسم المندوب البائع وقت البيع، فوق البنية القائمة للمشروع:

1. **بيانات وترحيل آمن**: إضافة `routes`, `route_assignments`, `distribution_routes`, `distribution_route_customers` وعمود `customers.route_id` في `database/schema.sql` وترحيل Idempotent (`database/migrations/2026-12-14_phase4_routes.js`) يجهّز المناديب والعملاء الحاليين دون إعادة تسمية أي أصل متحرك ودون تكرار عند إعادة التشغيل.
2. **منطق النطاق في `models/routeModel.js`**: كود موحد وفريد لخط السير/مخزن المندوب/خزنته مع توليد تلقائي وقفل بعد أول حركة؛ علاقة 1:1 بين الخط والمندوب؛ تغيير المندوب داخل معاملة ذرية مع نقل أصول الخط وتبديل أصول المندوب الجديد النظيفة وتاريخ التعيينات دون المساس بـ `rep_id` التاريخي للمستندات؛ إدارة خطوط التوزيع الأسبوعية وعملائها بترتيب محفوظ.
3. **التحصيل المكتبي والمديونية في `models/collectionModel.js`**: المندوب لا يرى/يحصّل إلا فواتير `invoices.rep_id` الخاصة به؛ شاشة المحاسب تعرض فواتير المناديب السابقين فقط؛ التحصيل المكتبي يُسجَّل باسم المندوب البائع القديم، ويُودَع في الخزنة الرئيسية، ويُحدِّث الفاتورة ورصيد العميل، ويُنشئ قيدًا محاسبيًا متوازنًا (مدين 1101 / دائن 1103) داخل معاملة واحدة مع حماية `client_uuid` من التكرار.
4. **واجهات إدارية EJS عربية RTL**: `routes/routesAdmin.js` + `controllers/routesController.js` + `views/routes/*` لإدارة الخطوط وخطوط التوزيع وشاشة مديونية المندوب السابق، بصلاحيات `visit.schedule` و`collection.review` وفرض النطاق داخل الاستعلامات.
5. **تكامل المناديب والعملاء والزيارات**: إنشاء خط وأصول للمندوب الجديد تلقائيًا (`models/userModel.js`)، إضافة `route_id` لبيانات العميل في عقد `/api/visits/options`، واشتقاق نوع الزيارة من خطوط التوزيع النشطة ليوم الأسبوع (`visitModel.resolveVisitType`).

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS) للخادم، EJS + Bootstrap 5 RTL للواجهة الإدارية، Vue 3 + Quasar 2 لتطبيق المبيعات `/app` (لا تغييرات واجهة جديدة فيه؛ يستفيد من عقد JSON المشترك فقط)

**Primary Dependencies**: Express 4، `mysql2/promise`، `express-session`، `connect-flash`، `method-override`، `bcryptjs`، `crypto.randomUUID` (مدمج)، `express-validator` (مستخدم في مسارات API القائمة) — بدون أي حزمة جديدة

**Storage**: MySQL/MariaDB عبر pool في `config/db.js`؛ المبالغ `DECIMAL(18,4)` وتُعامل كنصوص عبر `lib/money.js`؛ كل عمليات الكتابة متعددة الجداول داخل معاملة صريحة (`pool.getConnection` + `beginTransaction/commit/rollback`)

**Testing**: سكربتات Node/SQL القائمة: `npm test` / `node scripts/check-architecture.js`، `node scripts/check-pages.js`، `node scripts/schema-drift.js` (عند توفر قاعدة مرجعية)، `node scripts/reset-test-db.js`، وفحوص HTTP/سيناريوهات القبول على قاعدة اختبار مستقلة (`van_sales_test_phase4`) ومنفذ بديل (`3100`) — بدون إضافة إطار اختبار

**Target Platform**: تطبيق ويب خادم Node.js + واجهة مكتبية SSR على المتصفح (متجاوبة مع الموبايل) + تطبيق ميداني `/app` يستهلك JSON API بنفس الجلسة

**Project Type**: تطبيق ويب من طبقتين: SSR EJS لواجهات المكتب (Finance/Warehouses/Administration) + Vue/Quasar لتطبيق المبيعات فقط

**Performance Goals**: استعلامات القوائم مقيدة بالنطاق ومحدودة الحجم (بحد أقصى معقول للخيارات والفواتير، مع دعم الترقيم عند الحاجة)؛ صفر استعلامات N+1؛ استخدام الفهارس `idx_customers_route`, `idx_route_assignments_route`, `idx_route_assignments_rep`, `idx_distribution_route_day`, `idx_distribution_route_customer`؛ المعاملات قصيرة ومحصورة في الكتابات متعددة الجداول

**Constraints**: كل SQL في `models/` فقط؛ لا `repositories/`؛ لا تغيير على منطق البيع/المخزون/التسعير خارج ربط `route_id` ونسبة المديونية والتحصيل المكتبي؛ عدم حذف/تعديل المستندات المُرحَّلة؛ واجهة عربية RTL إلزامية؛ عدم لمس قاعدة الإنتاج `van_sales_system` في الاختبار

**Scale/Scope**: 4 جداول جديدة + عمود واحد + ترحيل واحد؛ مسارات `/routes*` و`/distribution-routes*` و`/api/visits/options`؛ شاشات EJS في `views/routes/`؛ عشرات الخطوط ومئات العملاء وآلاف الفواتير في الاستخدام الفعلي

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. MVC Layering & Single Source of Truth**: PASS — كل استعلامات SQL في `models/routeModel.js`, `models/collectionModel.js`, `models/userModel.js`, `models/visitModel.js`؛ `routes/routesAdmin.js` و`controllers/routesController.js` يعلنان/ينسقان فقط بلا SQL؛ العمليات متعددة الجداول تستخدم `pool.getConnection()` مع معاملة صريحة واستعلامات معاملات؛ لا طبقة `repositories/`.
- **II. Two-Tier UI (SSR Back-Office + Vue/Quasar Sales App)**: PASS — إدارة الخطوط وخطوط التوزيع وشاشة مديونية المحاسب شاشات مكتبية في `views/routes/` بـ EJS + Bootstrap 5 RTL؛ لا تُضاف شاشة مكررة في `/app`؛ عقد `/api/visits/options` المشترك يضيف `route_id` فقط دون خلط أطر العمل أو منطق الأعمال في الواجهة.
- **III. Security by Default**: PASS — كل عملية محمية بـ `requireLogin` + كود صلاحية (`visit.schedule` / `collection.review` / `canAny`)، لا فحص أسماء أدوار؛ النطاق (`all` / `team` / `own`) يُفرض داخل استعلامات الموديل عبر `allowedRepIds` ويُرفض الوصول خارج النطاق من الخادم؛ المدخلات تُفحص على الخادم؛ الاستعلامات معاملات والمخرجات مُهرَّبة افتراضيًا في EJS؛ CSRF مطبق على الطلبات المعدِّلة عبر middleware القائم.
- **IV. Server-Side Validation on Every Form**: PASS — التحقق من صحة كل نموذج (اسم/كود/يوم أسبوع/عملاء/مبالغ/UUID/نطاق) يتم على الخادم داخل الكنترولر/الموديل قبل أي كتابة ويعيد رسائل عربية واضحة مع القيم القديمة؛ قيود HTML في الواجهة للراحة فقط.
- **V. File & Dependency Discipline**: PASS — لا حزم جديدة ولا تغييرات تقنية؛ إعادة استخدام الملفات القائمة والحد الأدنى من ملفات الواجهة في `views/routes/`؛ لا ملفات مؤقتة داخل المشروع.
- **VI. Performance & Data-Access Baselines**: PASS — لا N+1 (استعلامات JOIN/تجميع، و`Promise.all` للاستعلامات المستقلة)، فهارس للمفاتيح الأجنبية وعناصر التصفية/الترتيب، قوائم محدودة/قابلة للترقيم، معاملات قصيرة، وتحديد أعمدة مطلوبة دون `SELECT *` حيث ينطبق.
- **VII. Verification Before Completion**: PASS — التحقق على قاعدة اختبار منفصلة ومنفذ بديل عبر `npm test` و`check-pages.js` وفحوص SQL/HTTP للسيناريوهات المحاسبية (توازن القيود، عدم التكرار، ثبات `rep_id`)؛ لا يُستخدم سيرفر المالك أو قاعدة الإنتاج؛ لا إطار اختبار جديد.
- **VIII. RTL-First Mobile UI**: PASS — جميع شاشات `views/routes/*` الجديدة/المعدلة عربية RTL ومتجاوبة للموبايل، وكل الأزرار والرسائل والأخطاء عربية، وتُفحص عبر `scripts/check-pages.js` ومراجعة يدوية على عرض الموبايل.

**إعادة التقييم بعد تصميم Phase 1**: لا تغييرات جديدة تكسر أي مبدأ؛ التصميم يحافظ على الفصل بين الطبقتين، وكل قواعد العمل والاستعلامات في `models/`، والتحقق من المتطلبات في `spec.md` مغطى في `data-model.md` و`contracts/ssr-and-api.md` و`quickstart.md`.

## Project Structure

### Documentation (this feature)

```text
specs/006-routes-distribution/
├── plan.md              # هذا الملف (/speckit.plan)
├── research.md          # Phase 0: القرارات الفنية والبدائل
├── data-model.md        # Phase 1: الجداول والعلاقات وقواعد التحقق والترحيل
├── quickstart.md        # Phase 1: دليل التجهيز والتحقق والسيناريوهات
├── contracts/
│   └── ssr-and-api.md   # Phase 1: عقود مسارات EJS و JSON API والتحصيل المكتبي
└── tasks.md             # Phase 2 output (/speckit.tasks — لا يُنشأ بواسطة /speckit.plan)
```

### Source Code (repository root)

```text
database/
├── schema.sql                                      # جداول routes/route_assignments/distribution_routes/distribution_route_customers + customers.route_id
└── migrations/2026-12-14_phase4_routes.js          # ترحيل Idempotent مع حماية الإنتاج وترحيل البيانات القائمة

models/
├── routeModel.js                                   # خطوط السير، توحيد الكود وقفله، تغيير المندوب وتبديل الأصول، خطوط التوزيع، تاريخ التعيينات، فواتير المناديب السابقين
├── collectionModel.js                              # تحصيل المندوب (فواتيره فقط) + collectOfficeDebt للتحصيل المكتبي داخل معاملة
├── userModel.js                                    # إنشاء خط/أصول/تعيين تلقائي للمندوب الجديد وتجهيز المناديب القدامى
├── visitModel.js                                   # resolveVisitType من خطوط التوزيع + مرجعية route_id للعميل
├── customerModel.js                                # إظهار route_id مع الحفاظ على default_rep_id المتزامن
└── lookupModel.js                                  # خيارات activeRoutes لنماذج العملاء

controllers/
└── routesController.js                             # إدارة الخطوط وخطوط التوزيع وشاشة/تنفيذ التحصيل المكتبي مع فحص النطاق

routes/
├── routesAdmin.js                                  # مسارات /routes* و /distribution-routes* مع requireLogin + can/canAny
└── api/visits.js                                   # عقد /api/visits/options (يُرجع route_id عبر الكنترولر)

views/
├── layout/header.ejs                               # روابط خطوط السير وخطوط التوزيع حسب الصلاحية
└── routes/
    ├── index.ejs                                   # قائمة خطوط السير
    ├── form.ejs                                    # إنشاء/تعديل خط سير (قفل الكود بعد الحركة)
    ├── debt.ejs                                    # تاريخ التعيينات + تحصيل مديونية المناديب السابقين
    ├── distribution-index.ejs                      # قائمة خطوط التوزيع مع فلتر الخط
    └── distribution-form.ejs                       # إنشاء/تعديل خط توزيع وعملائه

scripts/
├── check-architecture.js                           # حارس عدم وجود SQL خارج models/
├── check-pages.js                                  # فحص RTL/العربية/عدم وجود 500 لصفحات /routes* و /distribution-routes*
├── schema-drift.js                                 # مقارنة المخطط بقاعدة مرجعية عند توفرها
└── reset-test-db.js                                # إعادة بناء قاعدة الاختبار المستقلة

frontend/
└── (لا تغييرات واجهة مطلوبة؛ عقد /api/visits/options يضيف route_id فقط ولا يتغير منطق العميل)
```

**Structure Decision**: الإبقاء على البنية القائمة (MVC في جذر المشروع + `frontend/` لتطبيق المبيعات فقط). شاشات الإدارة في هذه المرحلة مكتبية (EJS + Bootstrap 5 RTL)؛ ومنطق خطوط السير والتحصيل المكتبي بالكامل في `models/` ليشترك فيه EJS و`/api` دون تكرار. لا تُنشأ طبقات أو مجلدات جديدة (لا repositories ولا خدمات تحتاج SQL).

## Complexity Tracking

> لا توجد أي مخالفات لدستور المشروع (Constitution v4.2.0).

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
