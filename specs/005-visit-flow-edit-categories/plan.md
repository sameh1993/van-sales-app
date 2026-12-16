# Implementation Plan: مسار الزيارة وتعديل السجلات وتصنيفات الفاتورة

**Branch**: `005-visit-flow-edit-categories` | **Date**: 2026-12-16 | **Spec**: [spec.md](file:///d:/task/van-sales-app/specs/005-visit-flow-edit-categories/spec.md)

**Input**: Feature specification from `/specs/005-visit-flow-edit-categories/spec.md`

## Summary

استكمال مسار العمل الميداني داخل الزيارة (القسم `1.12.12` و`1.12.1` و`1.12.3` من `PROJECT_CONTEXT.md`) دون إعادة بناء ما نُفّذ بالفعل (تعديل/إلغاء مسودة الفاتورة ومنع الزيارة المفتوحة المكررة في `ensureOpenVisit`):
1. توجيه المستخدم تلقائيًا إلى صفحة الزيارة (`/visits/:id`) بعد حفظ أو إلغاء الفاتورة أو التحصيل أو المرتجع في كل من EJS و`/app`، مع البقاء في النموذج عند الفشل.
2. إضافة زر «تعديل» على كل تحصيل ومرتجع (واستكمال حالة المرحَّل داخل زيارة مفتوحة للفاتورة والتحصيل والمرتجع عبر العكس ثم إعادة التسجيل في معاملة ذرية واحدة) مع القفل التام بعد إقفال الزيارة والتوثيق في `audit_log`.
3. توحيد فرض قاعدة الزيارة المفتوحة الواحدة على بدء الزيارات المجدولة وإصلاح رسائلها العربية وإظهار زر «العودة للزيارة المفتوحة».
4. إضافة جدول `item_categories` وعمود `items.category_id` بترحيل Idempotent متزامن مع `schema.sql` و`seed.sql`، وشاشة إدارة للتصنيفات بالأدمن، وشريط فلترة أفقي RTL قابل للتمرير في نموذج الفاتورة.
5. إضافة فحوص معايير القبول (أ)–(د) في `scripts/smoke-test-visits.js` و`scripts/check-pages.js`.

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS) + Vue 3 (Composition API)
**Primary Dependencies**: Express 4, `mysql2/promise`, EJS + Bootstrap 5 RTL, Quasar 2 + Vue Router 4 + Pinia + Axios + Vuelidate, `express-validator`
**Storage**: MySQL/MariaDB via `config/db.js` pool (`DECIMAL(18,4)` للمبالغ)
**Testing**: Node smoke & architecture scripts (`scripts/smoke-test-visits.js`, `scripts/check-pages.js`, `scripts/check-architecture.js`, `scripts/schema-drift.js`)
**Target Platform**: Web back-office (desktop SSR) + Mobile-first field app (`/app` & Capacitor Android)
**Project Type**: Two-tier web application (SSR EJS + Vue/Quasar SPA `/app`)
**Performance Goals**: استجابة معاينة الفاتورة وفلترة التصنيفات فورية (الفلترة على بيانات العهدة المحمّلة محليًا بدون استدعاءات إضافية للخادم)
**Constraints**: التزام تام بالستاك (القسم 2)، واجهة عربية 100% RTL، عدم وجود SQL خارج `models/`، الترحيل والعكس داخل معاملة واحدة
**Scale/Scope**: ~15 ملفًا معدلًا/مضافًا عبر `database/`, `models/`, `controllers/`, `routes/`, `views/`, `frontend/src/`, `scripts/`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. MVC Layering & Single Source of Truth**: PASS — جميع استعلامات SQL في `models/` (`invoiceModel.js`, `collectionModel.js`, `invoiceReturnModel.js`, `visitModel.js`, `lookupModel.js`). `routes/` و`controllers/` و`services/` خالية من SQL (يتحقق منه `scripts/check-architecture.js`).
- **II. Two-Tier UI Split (SSR vs Vue/Quasar)**: PASS — إدارة `item_categories` وربط `items.category_id` ومسيرات EJS الحالية في `views/` + Bootstrap 5 RTL؛ شاشات المندوب الميدانية (`VisitDetail.vue`, `InvoiceForm.vue`, `Visits.vue`) في `frontend/` + Quasar 2. لا خلط بين الإطارين.
- **III. Accounting & Immutability Rules**: PASS — أي تعديل على سجل مرحّل يتم بعكس القيد والمخزون والخزينة/العميل وإعادة التسجيل داخل معاملة واحدة عبر `pool.getConnection()`، مع رفض التعديل بعد إقفال الزيارة وتسجيل كل تعديل في `audit_log`.
- **IV. Database & Migration Discipline**: PASS — ترحيل Idempotent جديد (`2026-12-16_item_categories.js`) محمي بـ `ALLOW_PRODUCTION_MIGRATION=1` ومطابق لـ `database/schema.sql` و`database/seed.sql`.
- **V. Arabic RTL & Verification**: PASS — جميع الرسائل والواجهات عربية RTL وتُختبر عبر `scripts/check-pages.js` و`scripts/smoke-test-visits.js`.

## Project Structure

### Documentation (this feature)

```text
specs/005-visit-flow-edit-categories/
├── plan.md              # This file
├── research.md          # Phase 0: Audit of existing code & design decisions
├── data-model.md        # Phase 1: item_categories + items.category_id + audit actions
├── quickstart.md        # Phase 1: Migration & verification commands
├── contracts/
│   └── api-and-ssr.md   # Phase 1: API & SSR endpoints contract
└── tasks.md             # Phase 2 output (/speckit.tasks)
```

### Source Code (repository root)

```text
database/
├── schema.sql                                   # Add item_categories + items.category_id
├── seed.sql                                     # Seed default categories
└── migrations/2026-12-16_item_categories.js     # Idempotent migration

models/
├── lookupModel.js                               # activeCategories lookup for items CRUD
├── visitModel.js                                # Fix Arabic messages, enforce in startScheduled, include collection allocations in detail
├── invoiceModel.js                              # Extend meta with categories + category_id; support updatePosted in open visit
├── collectionModel.js                           # Add updateDraft / updatePosted + audit_log
└── invoiceReturnModel.js                        # Add updateDraft / updatePosted + audit_log

controllers/
├── invoicesController.js                        # Redirect to /visits/:id on save when visit_id present
├── invoiceReturnsController.js                  # Redirect to /visits/:id on save when visit_id present
└── visitsApiController.js                       # Handlers for PUT collections/:collectionId & PUT returns/:returnId

routes/
├── simpleModules.js                             # Admin CRUD /item-categories + category_id in items
├── collections.js                               # Verify redirect to /visits/:id
├── api/invoices.js                              # Include categories in /meta
└── api/visits.js                                # PUT /:id/collections/:collectionId, PUT /:id/returns/:returnId

views/
├── layouts/sidebar.ejs (or nav)                 # Link to /item-categories
├── invoices/new.ejs                             # Cancel button back to /visits/:id
└── invoice_returns/new.ejs                      # Cancel button back to /visits/:id

frontend/src/pages/
├── VisitDetail.vue                              # Edit buttons & dialogs for collections & returns (open visit only)
├── InvoiceForm.vue                              # Redirect to visit-detail after create; RTL scrollable category filter bar
└── Visits.vue                                   # "العودة للزيارة المفتوحة" button on VISIT_ALREADY_OPEN

scripts/
├── validators/visitValidator.js                 # Validators for collection & return updates
├── check-pages.js                               # RTL/Arabic checks for new/updated pages
└── smoke-test-visits.js                         # Acceptance tests (أ)–(د) for 1.12.12
```

**Structure Decision**: استخدام نفس بنية MVC القائمة للـ SSR في الجذر وتطبيق المبيعات في `frontend/` دون إضافة أي طبقات أو أطر عمل جديدة.

## Complexity Tracking

> لا توجد أي مخالفات لدستور المشروع (Constitution v4.1.0).
