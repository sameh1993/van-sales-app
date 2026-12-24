# Implementation Plan: المرتجع متعدد الأصناف وخصم المرتجع من مستحق الفاتورة في التحصيل

**Branch**: `013-multi-item-return-collection` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/013-multi-item-return-collection/spec.md`

## Summary

الميزة تُكمل وتضبط ثلاثة مسارات مترابطة في شاشتين: EJS للـ Back-office وVue/Quasar لتطبيق المندوب `/app`:

1. **مرتجع متعدد الأصناف في إشعار واحد**: نموذج EJS موجود بالفعل متعدد السطور، لكن تطبيق `/app` ما زال يرسل سطرًا واحدًا وشكل الـ API يقبل مصفوفة `items`. المطلوب توحيد السلوك: جدول أصناف الفاتورة، تجاهل السطور الصفرية، رفض أي سطر يتجاوز المتاح، منع تكرار سطر الفاتورة، أخذ السعر من الفاتورة فقط، وكل شيء داخل transaction واحدة مع rollback كامل.
2. **حساب واحد لمستحق الفاتورة**: إزالة الحسابات المتناثرة والمتناقضة (`remaining_amount` المخزّن، خصم المرتجعات مرة أخرى في `getCustomerInvoicesWithBalance`، وطرح المرتجعات المسودة في `collectionModel.openInvoices` و`visitModel.detail`) واستبدالها بدالة إعادة حساب واحدة في طبقة الـ model تُستدعى عند تسجيل/تعديل/إلغاء/ترحيل أي مرتجع وعند تسجيل/تعديل/إلغاء/ترحيل أي تحصيل.
3. **عرض تاريخ الفاتورة بجانب رقمها** في قائمة الاختيار، عنوان النموذج، تفاصيل المرتجع، قائمة المرتجعات، الطباعة، وشاشة/نافذة التحصيل، مع الإجمالي والمرتجع والمدفوع والمتبقي في التحصيل.

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS)، Express 4، EJS + Bootstrap 5 RTL، Vue 3 + Quasar 2 في `frontend/` (بناء Vite إلى `public/app/`)

**Primary Dependencies**: `mysql2/promise`، `express-session`، `connect-flash`، `method-override`، `bcryptjs`، `express-validator` (المستخدم فعليًا في `scripts/validators`)، `lib/money.js`/`lib/format.js`. لا توجد dependency جديدة.

**Storage**: MySQL/MariaDB عبر pool واحد في `config/db.js`. المبالغ `DECIMAL(18,4)` وتُعالج عبر `lib/money.js` بدون `parseFloat` للتجميعات المحاسبية. الجداول `invoices` (بها `returned_amount`, `paid_amount`, `remaining_amount`, `payment_status`)، `invoice_returns`، `invoice_return_items`، `customer_receipts`، `receipt_allocations` موجودة أصلًا وتدعم تعدد السطور. **لا حاجة لتغيير schema**.

**Testing**: لا يوجد test framework (قاعدة الدستور). التحقق عبر `npm test` (`scripts/check-architecture.js`)، `node scripts/check-pages.js`، و`scripts/smoke-test-visits.js`، وفحوص Node/SQL/HTTP يدوية على قاعدة اختبار منفصلة (`van_sales_test_*`) ومنفذ بديل.

**Target Platform**: خادم Node.js، شاشات مكتب SSR، وتطبيق ميداني `/app` يعمل على الهاتف.

**Project Type**: تطبيق ويب من طبقتين (SSR + SPA للبيع الميداني) مع API في `routes/api/`.

**Performance Goals**: لا N+1 في قوائم الفواتير/المرتجعات/التحصيل؛ جلب كل الأصناف بسطر أو استعلام واحد؛ إعادة حساب الرصيد داخل نفس الـ transaction بدون استعلامات إضافية لكل سطر.

**Constraints**: كل SQL داخل `models/` فقط؛ `services/` و`routes/` بدون SQL؛ multi-table writes عبر `pool.getConnection()` + `beginTransaction/commit/rollback`؛ كل الرسائل والشاشات بالعربية RTL؛ عدم لمس إقفال اليوم أو PWA/الأوفلاين؛ الحفاظ على سلوك الفواتير النقدية (رد الكاش من خزنة المندوب).

**Scale/Scope**: المرتجع والتحصيل والفاتورة والزيارة؛ ملفات رئيسية: `models/invoiceReturnModel.js`، `models/invoiceModel.js`، `models/collectionModel.js`، `models/visitModel.js`، `controllers/invoiceReturnsController.js`، `controllers/visitsApiController.js`، `routes/invoiceReturns.js`، `routes/api/visits.js`، `routes/api/invoices.js`، `views/invoice_returns/*`، `views/visits/view.ejs`، `frontend/src/pages/VisitDetail.vue`، `scripts/validators/visitValidator.js`، `scripts/validators/invoiceValidator.js`.

## Constitution Check

**GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.**

- **I. MVC Layering & Single Source of Truth**: PASS — منطق إعادة الحساب والتحقق من الأسطر والكميات يوضع في `models/` (`invoiceModel`/`invoiceReturnModel`)، والـ routes/controllers تنسّق فقط. لا SQL في الخدمات أو الواجهات.
- **II. Two-Tier UI**: PASS — شاشة المرتجع والتحصيل في EJS تبقى SSR وفق الحالة القائمة، وتطبيق `/app` (Vue/Quasar) يُعدّل في `frontend/src/pages/VisitDetail.vue` مع نفس قواعد الـ API المشتركة. لا تكرار للقواعد في الواجهة.
- **III. Security by Default**: PASS — كل المسارات محمية بصلاحيات (`visit.create`، `invoice_return.create/update/view`) مع نطاق `own`/`team`/`all` مفروض في الاستعلامات. الـ API يعيد 400/403/404 JSON. لا يُقبل سعر أو مبلغ متبقٍ من الواجهة.
- **IV. Server-Side Validation**: PASS — تحديث قواعد `visitValidator.createReturn/updateReturn` لتقبل مصفوفة `items` (مع تجاهل/رفض الكميات غير الصالحة)، والتحقق النهائي من `qty ≤ qty − already_returned` ومن وجود سطر واحد على الأقل داخل الـ model.
- **V. File & Dependency Discipline**: لا dependency جديدة، لا تغيير schema، ونعدّل الملفات القائمة فقط. أي تعديل على views يلتزم بفصل CSS/JS إن أضيف سلوك جديد (يمكن الإبقاء على أسلوب الصفحات الحالي أو نقل السكربت لملف مخصص حسب الممارسة القائمة).
- **VI. Performance & Data-Access**: PASS — استعلامات `JOIN` لجلب `invoice_date` و`grand_total` و`remained`؛ إعادة حساب الرصيد بـ `UPDATE ... SET` واحد؛ فهارس `idx_return_item` و`idx_invoice_return_visit` موجودة.
- **VII. Verification Before Completion**: PASS — سيُشغّل `npm test`، وفحوص الصفحات والسيناريوهات المحاسبية (تحديث المخزون والخزنة/رصيد العميل، رفض السطر الزائد، فاتورة 1000 بمرتجع 200 ومتبقي 800 ورفض تحصيل 900).
- **VIII. RTL-First Mobile UI**: PASS — كل التغييرات في EJS وVue بالعربية RTL ومتوافقة مع الهاتف؛ جدول المرتجع في `/app` قابل للتمرير أفقيًا على الهاتف، ويُراجع بصريًا.

**إعادة التقييم بعد Phase 1**: لا توجد مخالفات؛ التصميم لا يضيف طبقات أو ملفات معمارية جديدة. `Complexity Tracking` غير مطلوب.

## Project Structure

### Documentation (this feature)

```text
specs/013-multi-item-return-collection/
├── spec.md              # المواصفة (مكتملة)
├── plan.md              # هذا الملف (/speckit.plan)
├── research.md          # Phase 0: القرارات الفنية
├── data-model.md        # Phase 1: الكيانات والقواعد والعلاقات
├── quickstart.md        # Phase 1: دليل التحقق من السيناريوهات
├── checklists/
│   └── requirements.md
└── contracts/
    ├── return-api.md
    ├── collection-invoice-api.md
    └── ejs-ui-contracts.md
```

### Source Code (repository root)

```text
models/
├── invoiceModel.js          # إعادة حساب مستحق الفاتورة مركزيًا + استعلامات الفواتير المتاحة للتحصيل/المرتجع
├── invoiceReturnModel.js    # createDraft/updateInVisit/cancel/postDraftsForVisit + تجميع السطور والتحقق
├── collectionModel.js       # openInvoices/create/updateInVisit/التحقق من السقف بعد المرتجع
└── visitModel.js            # detail: openInvoices + returnableLines + بيانات تاريخ الفاتورة

controllers/
├── invoiceReturnsController.js   # EJS: عرض/إنشاء/تعديل/إلغاء المرتجع
└── visitsApiController.js        # API: createReturn/updateReturn/createCollection/updateCollection/detail

routes/
├── invoiceReturns.js        # EJS routes
├── api/visits.js            # JSON API for returns/collections/detail
└── api/invoices.js          # with-balance endpoints

scripts/validators/
├── visitValidator.js        # createReturn/updateReturn/createCollection/updateCollection
└── invoiceValidator.js      # (إن لزم) قواعد الأسعار/الكميات

views/
├── invoice_returns/
│   ├── new.ejs              # قائمة اختيار الفاتورة + عنوان + جدول الأصناف + إجمالي المرتجع
│   ├── edit.ejs             # تعديل سطور المرتجع
│   ├── view.ejs             # تفاصيل المرتجع + الطباعة + بيانات الفاتورة
│   └── list.ejs             # قائمة المرتجعات مع تاريخ الفاتورة
└── visits/view.ejs          # جدول التحصيل: الإجمالي/المرتجع/المدفوع/المتبقي/التاريخ + معاينة

frontend/src/pages/
└── VisitDetail.vue          # نموذج المرتجع متعدد الأصناف + جدول الفواتير والتحصيل + التاريخ

public/ (بعد البناء فقط عبر npm run app:build)
```

> ملاحظات تصميمية: لا ننشئ ملفات models/services جديدة إلا إذا لزم؛ يمكن إضافة دالة واحدة داخل `invoiceModel.js` (مثل `recalculateInvoiceBalance`) كمرجع واحد للحساب. أي تعديل في `frontend/` يتطلب `npm run app:build`.

## Phase 0: Outline & Research

الأبحاث والقرارات مفصّلة في `research.md`. لا توجد `NEEDS CLARIFICATION` متبقية من المواصفة.

**أهم القرارات**:

1. **مصدر واحد للحقيقة في حساب المتبقي**: `remaining_amount = max(0, grand_total - Σ returns non-cancelled - paid_amount)` مع وجود دالة model واحدة تستدعى من كل نقاط التغيير (Merتجع create/update/cancel/post، تحصيل create/update/cancel/post، تعديل/إلغاء بند فاتورة). وإزالة أي خصم إضافي في الاستعلامات (`getCustomerInvoicesWithBalance`, `visitModel.detail`, `collectionModel.openInvoices`) بعد أن تصبح الحقول المخزنة محدّثة.
2. **المرتجعات المسودة والمنفّذة**: في زيارة مفتوحة ينشئ `createDraft` مرتجعًا `draft` ثم يترحّل عند إقفال الزيارة (`postDraftsForVisit`). لتلبية «المتبقي يتحدّث عند تسجيل/تعديل/إلغاء المرتجع»، تُحسب إعادة الحساب على كل المرتجعات غير الملغاة (`draft` + `active`) في نفس transaction، ويبقى أثر المخزون والخزنة/رصيد العميل المحاسبي كما هو عند الترحيل (نفس transaction) مع عدم ازدواج الحساب عند تحويل `draft → active`.
3. **التحصيل**: `openInvoices` يعرض `grand_total`, `returned_amount`, `paid_amount`, `remaining_amount`, `invoice_date`؛ والتحقق من `amount ≤ remaining بعد خصم كل المرتجعات والتحصيلات المسودة` داخل الـ transaction مع `FOR UPDATE`.
4. **السعر**: يُشتق من `invoice_items.line_total / qty` والـ tax من `tax_total / qty` كما هو قائم، ويتجاهل أي سعر/إجمالي قادم من الطلب.
5. **العرض والتواريخ**: استخدام `lib/format.js` (`formatDate`) في EJS، و`Intl`/تنسيق موحد في Vue، مع إضافة `invoice_date` إلى استعلامات القوائم والتفاصيل.
6. **تعدد الأصناف في `/app`**: تحويل نموذج المرتجع في `VisitDetail.vue` من اختيار `lineId`/`qty` مفرد إلى جدول أصناف الفاتورة مع كميات لكل سطر، وإرسال `items: [{invoice_item_id, qty}]` فقط للسطور ذات الكمية > 0؛ تحديث/تحرير المرتجع عبر نفس الصيغة.

## Phase 1: Design & Contracts

### Data Model

التفاصيل في `data-model.md`: عرض الجداول القائمة (بدون تغيير schema)، ودورة حياة المرتجع (`draft → active → cancelled`)، وقواعد الاحتساب، وقواعد التحقق لكل سطر، ومصادر بيانات شاشة التحصيل.

### Contracts

- `contracts/return-api.md`: عقد `POST/PUT /api/visits/:id/returns` و`GET /api/visits/:id` (شكل `items`, الاستجابة، الأخطاء العربية، حالات zero-qty، السقف، token price).
- `contracts/collection-invoice-api.md`: عقد `GET /api/visits/:id` (openInvoices), `POST/PUT /api/visits/:id/collections`, و`GET /api/invoices/customer/:customerId/with-balance` (الحقول الجديدة، قاعدة الخصم، رفض التجاوز).
- `contracts/ejs-ui-contracts.md`: عقد شاشات EJS: `views/invoice_returns/*` و`views/visits/view.ejs` (الحقول والعناوين ورسائل الأخطاء العربية وتنسيق التاريخ).

### Quickstart

`quickstart.md` يشرح التحقق خطوة بخطوة: تشغيل قاعدة اختبار، `npm test`، `npm run app:build`، سيناريوهات القبول الثلاثة، وفحص التزامن والـ rollback.

**Output**: `research.md`, `data-model.md`, `contracts/*`, `quickstart.md` (و`plan.md` محدّث).

## Complexity Tracking

لا توجد مخالفات للدستور تستدعي تبريرًا.
