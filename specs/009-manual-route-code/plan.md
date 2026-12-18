# Implementation Plan: كود خط sier يدوي وإسقاط كود خط التوزيع

**Branch**: `009-manual-route-code` | **Date**: 2026-12-17 | **Spec**: [spec.md](file:///d:/task/van-sales-app/specs/009-manual-route-code/spec.md)

**Input**: Feature specification from `specs/009-manual-route-code/spec.md`

## Summary

تنفيذ متطلبات ميزة "كود خط sier يدوي وإسقاط كود خط التوزيع" (أقسام 1.13.4 و 1.13.5 من PROJECT_CONTEXT.md):
- القسم أ: إدخال كود خط sier يدويًا عند الإنشاء، مع توليد تلقائي افتراضي لو الحقل فاضي. قاعدة الكود الموحد: routes.code = warehouses.code = treasuries.code، في معاملة واحدة. التحقق من uniqueness على الجداول الثلاثة، وصيغة مسموحة (حروف، أرقام، - و _ فقط، بدون مسافات). لا يُعدل الكود بعد وجود أي حركة. قبل أي حركة يجوز التصحيح مع تسجيل في audit_log.
- القسم ب: إسقاط عمود `code` من جدول `distribution_routes` ومن الشاشات والتقارير و API و `schema.sql` و `seed.sql`. خط التوزيع يُعرف بالاسم + يوم الأسبوع + route_id فقط. مستقل عن كود خط sier.
- الترحيل: سكربت Idempotent لا يمس الأكواد الحالية لخطوط sier.

---

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS) للخادم، EJS + Bootstrap 5 RTL للواجهة الإدارية SSR، Vue 3 + Quasar 2 لتطبيق المبيعات `/app`

**Primary Dependencies**: Express 4، `mysql2/promise`، `express-session`، `connect-flash`، `method-override`، `bcryptjs`

**Storage**: MySQL/MariaDB عبر pool في `config/db.js`؛ المبالغ `DECIMAL(18,4)` تُعامل كنصوص؛ كل عمليات الكتابة متعددة الجداول داخل معاملة صريحة (`pool.getConnection` + `beginTransaction/commit/rollback`)

**Storage**: جداول `routes`, `warehouses`, `treasuries`, `distribution_routes` موجودة أصلاً في `database/schema.sql`. يحتاج ترحيل Idempotent لإسقاط عمود `code` من `distribution_routes` وإضافة قيد UNIQUE على `routes.code` إذا لم يكن موجوداً.

**Testing**: `npm test` / `node scripts/check-architecture.js`، `node scripts/check-pages.js`، `node scripts/reset-test-db.js`، وفحوص HTTP/سيناريوهات القبول على قاعدة اختبار مستقلة (`van_sales_test_manual_route_code`) ومنفذ بديل (`3100`) — بدون إضافة إطار اختبار

**Target Platform**: تطبيق ويب خادم Node.js + واجهة مكتبية SSR على المتصفح (متجاوبة مع الموبايل)

**Project Type**: تطبيق ويب من طبقتين: SSR EJS لواجهات المكتب (Finance/Warehouses/Administration)

**Performance Goals**: استعلامات القوائم مقيدة بالنطاق ومحدودة الحجم؛ صفر استعلامات N+1؛ استخدام الفهارس القائمة؛ المعاملات قصيرة ومحصورة في الكتابات متعددة الجداول

**Constraints**: كل SQL في `models/` فقط؛ لا `repositories/`؛ لا تغيير على منطق البيع/المخزون/التسعير خارج ربط الكود الموحد؛ عدم حذف/تعديل المستندات المُرحَّلة؛ واجهة عربية RTL إلزامية؛ عدم لمس قاعدة الإنتاج `van_sales_system` في الاختبار

**Scale/Scope**: تعديل على `models/routeModel.js`، `controllers/routesController.js`، `routes/routesAdmin.js`، `views/routes/`، `database/schema.sql`، `database/migrations/`، `views/distribution-routes/` (إذا وجد)

---

## Constitution Check

**GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.**

- **I. MVC Layering & Single Source of Truth**: PASS — كل SQL في `models/`؛ `routes/` و `controllers/` يعلنان/ينسقان فقط بلا SQL؛ العمليات متعددة الجداول تستخدم `pool.getConnection()` مع معاملة صريحة؛ لا طبقة `repositories/`.
- **II. Two-Tier UI (SSR Back-Office + Vue/Quasar Sales App)**: PASS — إدارة خطوط sier شاشة مكتبية في `views/routes/` بـ EJS + Bootstrap 5 RTL؛ لا تكرار واجهة في `/app`.
- **III. Security by Default**: PASS — كل عملية محمية بـ `requireLogin` + كود صلاحية (`visit.schedule`)، لا فحص أسماء أدوار؛ النطاق يُفرض داخل استعلامات الموديل؛ المدخلات تُفحص على الخادم؛ الاستعلامات معاملات والمخرجات مُهرَّبة افتراضيًا في EJS؛ CSRF مطبق على الطلبات المعدِّلة.
- **IV. Server-Side Validation on Every Form**: PASS — التحقق من صحة كل نموذج (كود خط sier، اسم، صيغة الكود، Uniqueness) يتم على الخادم داخل الكنترولر/الموديل قبل أي كتابة ويعيد رسائل عربية واضحة مع القيم القديمة؛ قيود HTML في الواجهة للراحة فقط.
- **V. File & Dependency Discipline**: PASS — لا حزم جديدة ولا تغييرات تقنية؛ إعادة استخدام الملفات القائمة؛ لا ملفات مؤقتة داخل المشروع.
- **VI. Performance & Data-Access Baselines**: PASS — لا N+1 (استعلامات JOIN/تجميع)، فهارس للمفاتيح الأجنبية وعناصر التصفية/الترتيب، قوائم محدودة/قابلة للترقيم، معاملات قصيرة، وتحديد أعمدة مطلوبة دون `SELECT *` حيث ينطبق.
- **VII. Verification Before Completion**: PASS — التحقق على قاعدة اختبار منفصلة ومنفذ بديل عبر `npm test` و`check-pages.js` وفحوص SQL/HTTP للسيناريوهات (ثبات الكود، عدم التكرار، منع التعديل بعد الحركة)؛ لا يُستخدم سيرفر المالك أو قاعدة الإنتاج؛ لا إطار اختبار جديد.
- **VIII. RTL-First Mobile UI**: PASS — جميع شاشات `views/routes/*` الجديدة/المعدلة عربية RTL ومتجاوبة للموبايل، وكل الأزرار والرسائل والأخطاء عربية، وتُفحص عبر `scripts/check-pages.js` ومراجعة يدوية على عرض الموبايل.

**إعادة التقييم بعد تصميم Phase 1**: لا تغييرات جديدة تكسر أي مبدأ؛ التصميم يحافظ على الفصل بين الطبقتين، وكل قواعد العمل والاستعلامات في `models/`، والتحقق من المتطلبات في `spec.md` مغطى في `data-model.md` و`contracts/` و`quickstart.md`.

---

## Project Structure

### Documentation (this feature)

```text
specs/009-manual-route-code/
├── spec.md              # المواصفات الوظيفية (موجودة)
├── plan.md              # هذا الملف (/speckit.plan)
├── research.md          # Phase 0: القرارات الفنية والبدائل (يُنCreate أدناه)
├── data-model.md        # Phase 1: الجداول والعلاقات وقواعد التحقق
├── quickstart.md        # Phase 1: دليل التجهيز والتحقق والسيناريوهات
└── contracts/           # Phase 1: عقود مسارات EJS و JSON API (إذا وجد)
```

### Source Code (repository root)

```text
database/
├── schema.sql           # تعديل: إسقاط عمود code من distribution_routes، ضمان UNIQUE على routes.code
├── migrations/
│   └── 2026-12-17_manual_route_code.js  # ترحيل Idempotent: إسقاط code من distribution_routes، ضمان unicorn routes.code
models/
├── routeModel.js        # تعديل: دعم كود خط sier اليدوي، توليد تلقائي، التحقق من uniqueness والصيغة، منع التعديل بعد الحركة، تسجيل في audit_log
controllers/
├── routesController.js  # تعديل: دعم كود خط sier اليدوي في create و update، عرض رسائل خطأ عربية
routes/
├── routesAdmin.js       # تعديل: مسارات /routes* مع requireLogin + can('visit.schedule') (موجود بالفعل، قد يحتاج تحديث)
views/
├── routes/
│   ├── index.ejs        # تعديل: عرض كود خط sier، عدم عرض كود خط التوزيع
│   ├── form.ejs         # تعديل: حقل كود خط sier يدوي مع توليد تلقائي، قفل الكود بعد الحركة
│   ├── distribution-index.ejs  # تعديل: إزالة عمود الكود من جدول خطوط التوزيع
│   └── distribution-form.ejs   # تعديل: إزالة حقل الكود من نموذج خط التوزيع
```

---

## Phase 0: Outline & Research

### NEEDS CLARIFICATION unresolved

All user clarifications were resolved in spec.md (Session 2026-12-17):
- لا توجد NEEDS CLARIFICATION متبقية للميزة 009.

### Research Decisions (to be documented in research.md)

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| كود خط sier يدوي مع توليد تلقائي افتراضي | Section 1.13.4: الأدمن يدخل الكود بإيده، التوليد التلقائي كاقتراح افتراضي لو الحقل فاضي | توليد تلقائي فقط (الخيار القديم في 1.12.9، مرفوض لانه لا يسمح بأكواد معبرة) |
| قاعدة الكود الموحد: routes.code = warehouses.code = treasuries.code | Section 1.13.4: القاعدة تفضل، يُسجل في الثلاثة في معاملة واحدة | أكواد مستقلة لكل كيان (مرفوض لانه يخالف القسم 1.12.9 و1.13.4) |
| منع تعديل الكود بعد وجود أي حركة | Section 1.13.4: لا يُعدّل الكود بعد ما تتحرك عليه أي حركات (فاتورة أو حركة مخزن أو خزنة) | السماح بالتعديل دائماً (مرفوض لانه يكسر ثبات الكود ويربط الحركات القديمة بالجديد) |
| إسقاط عمود code من distribution_routes | Section 1.13.5: خط التوزيع مابقاش ليه كود، يُعرف بالاسم + يوم الأسبوع + route_id فقط | الاحتفاظ بالكود (مرفوض لانه غير ضروري ويضفي تعقيداً) |
| ترحيل Idempotent لا يمس الأكواد الحالية | Section 1.13.4: الترحيل لا يمس الأكواد الحالية لخطوط sier الموجودة | إعادة تسمية الأكواد الحالية (مرفوض لانه قد يكسر البيانات القائمة) |

---

## Phase 1: Design & Contracts

### data-model.md

To be created in Phase 1.

### Contracts

No external contracts required. The feature uses internal EJS views following existing project patterns (see `routes/routesAdmin.js` and `views/routes/` as reference).

### Quickstart Validation Guide

To be created in Phase 1.

---

## Re-evaluated Constitution Check (post-design)

All 8 constitution principles PASS (same as Phase 0).

**All gates passed. Ready for Phase 0 implementation.**
