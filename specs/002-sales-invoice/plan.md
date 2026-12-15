# Implementation Plan: فاتورة البيع في `/app` + تأسيس المحاسبة ذات القيد المزدوج

**Branch**: `002-sales-invoice` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: `/specs/002-sales-invoice/spec.md` (US1 كاش، US2 آجل، US3 بيانات الشاشة، FR-001…FR-033)

## Summary

بناء شاشة فاتورة البيع في تطبيق المبيعات (`/app`)، مع API JSON، وإعادة استخدام قواعد التسعير والعروض والمخزون والخزنة الحالية على السيرفر. تُنقل أوامر العمل متعددة الخطوات من `services/` إلى `models/` (ترحيل منظم مع facades تُبقي كل المسارات الحالية تعمل)، ثم تُضاف طبقة محاسبة ذات قيد مزدوج (`accounts`/`accounting_periods`/`journal_entries`/`journal_lines`) وترحيل قيد البيع و`COGS` داخل نفس الـ transaction، مع قيد افتتاحي محسوب للأرصدة القائمة، وإعداد طريقة تقييم يملك الأدمن تغييره (الافتراضي متوسط متحرك). الشاشات EJS الحالية تبقى كما هي في الشكل والرسائل وتُصبح هي أيضًا تُرحّل قيودًا.

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS)، JavaScript فقط (لا TypeScript)

**Primary Dependencies**: Express 4، `mysql2`، EJS، `bcryptjs`، `express-session`، `connect-flash`، `method-override`، `express-validator` (مثبّت وغير مستخدم بعد)، وفوق طبقة المبيعات: Vue 3، Quasar 2، Vue Router، Pinia، Axios، Vuelidate، Vite

**Storage**: MySQL/MariaDB واحدة. المبالغ `DECIMAL(18,4)`، الكميات `DECIMAL(12,2)`. لا `FLOAT`/`DOUBLE`.

**Testing**: لا إطار اختبار (والدستور يمنع إضافته). الفحص عبر:
- `npm test` = `node scripts/check-architecture.js`
- سكربتات نمط موجود: `node scripts/smoke-test-*.js` على سيرفر 3101 وقاعدة `van_sales_refactor`
- تحققات SQL مباشرة + `node .opencode/skills/accounting/scripts/validate-journal.js`
- `npm run app:build` ثم فحص `/app`

**Target Platform**: سيرفر Linux/Windows يشغّل Express؛ المندوب على موبايل (Chrome/Android) داخل المتصفح حاليًا (Offline/Bluetooth خارج النطاق).

**Project Type**: Web app أحادي المستودع: SSR back-office + SPA للمبيعات (طبقان كما في المبدأ II).

**Performance Goals**: بيانات شاشة الفاتورة تُجلب في ≤ 6 استعلامات مجمّعة (لا N+1)؛ قائمة اليوم محدودة `LIMIT 100`؛ معاينة الفاتورة تعيد الحساب دون كتابة.

**Constraints**:
- كل SQL في `models/` فقط؛ `routes/api/` و`routes/` بلا SQL.
- المعاملات عبر `pool.getConnection()` + `beginTransaction/commit/rollback/finally`.
- لا خصم من `services/` ولا ملفات جديدة بدون إدراجها في قائمة الملفات المعتمدة أدناه.
- لا تغيير على URLs أو رسائل الشاشات EJS الحالية.
- الاختبار على بورت 3101 وقاعدة `van_sales_refactor`، وعدم لمس سيرفر المالك على 3000.

**Scale/Scope**: مستخدم واحد لكل مندوب، عشرات الأصناف في العربية، مئات الفواتير يوميًا. الشريحة تمس 6 ملفات خدمات، 8 ملفات موديل، 3 ملفات واجهة، و7 ملفات بنية/فحص جديدة.

## Constitution Check

*GATE: مراجعة قبل البحث ثم إعادة مراجعة بعد التصميم.*

| المبدأ | الحالة | كيف تتحقق |
|---|---|---|
| I. MVC + مصدر واحد للحقيقة | PASS | نقل `applyMove`/`applyTransaction`/التسعير/الزيارة/الفاتورة إلى `models/`؛ `services/*` تبقى facades تعيد التصدير فقط، والـ API يستدعي الموديل مباشرة. حارس `npm test` يبقى أخضر. |
| II. طبقتان UI | PASS | شاشات الفاتورة الجديدة في `frontend/` فقط، ولا Bootstrap في `/app`؛ شاشات EJS لم تُعدّل تصميميًا. |
| III. أمان | PASS مع دين مُعلن | الـ API يستخدم `requireApiLogin` + فحص دور `rep` الانتقالي (نفس ترتيب المالك: RBAC في الشريحة التالية). `rep_id`/`warehouse_id`/`treasury_id` من الجلسة. **دين**: `TODO(RBAC)`، مذكور صراحة في `spec.md` Assumptions. |
| IV. تحقق سيرفر | PASS (لهذه الشريحة) | إضافة `scripts/validators/invoiceValidator.js` + `middleware/validation.js`، تُستخدم في `POST /api/invoices` و`POST /invoices` EJS. باقي النماذج تبقى دينًا سابقًا لم يُزد. |
| V. انضباط الملفات/الاعتماديات | PASS | الملفات الجديدة مذكورة بالاسم والغرض أدناه؛ لا اعتماديات جديدة (كل ما نحتاجه مثبّت). |
| VI. الأداء | PASS | استعلامات مجمّعة (`IN (?)`)، فهارس على `journal_entries(entry_date)` و`journal_lines(journal_entry_id)` و`source_type/source_id`، لا N+1، `LIMIT` على القوائم. |
| VII. التحقق قبل الإعلان | PASS | `npm test` + سكربت فحص متعدد السيناريوهات على 3101 + مطابقات SQL + بناء `/app`. |

**بوابة النتيجة (قبل البحث)**: لا انتهاكات تحتاج تعديل تصميم. الدين الوحيد المعروف هو الفحص بالدور الانتقالي، وهو مُعلن في المواصفة ومقبول بترتيب التنفيذ الذي اختاره المالك.

## Project Structure

### Documentation (this feature)

```text
specs/002-sales-invoice/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    ├── sales-invoices-api.md
    └── journal-posting.md
```

### Source Code (touch map)

```text
lib/money.js                              جديد: حساب عشري آمن (نقل من services/money.js)
services/money.js                          facade يعيد التصدير من lib/money.js
models/invoiceModel.js                     + formData / create (الترحيل الكامل) + listByDate
models/stockModel.js                       + applyMove / transfer / addIn / takeOutUnchecked
models/treasuryModel.js                    + applyTransaction / closeDaily
models/pricingModel.js                     + resolve*/allocateDiscount/describePromotion
models/visitModel.js                       + ensureOpenVisit / create / close / cancel / formData / detail
models/documentSequenceModel.js            + nextNumber
models/receiptVoucherModel.js              + create (ومعها تحديث المتوسط المتحرك)
models/itemModel.js                        + applyInboundCost / costMethod snapshot helpers
models/accountingModel.js                  جديد: الفترات + بناء القيد + الترحيل + فحص التوازن
models/settingsModel.js                    جديد: قراءة/كتابة الإعدادات بتاريخ سريان
services/{invoice,stock,treasury,visit,receipt}Service.js  facades فقط
services/{pricing,numbering}.js                           facades فقط
controllers/invoicesController.js          يستدعي invoiceModel (نفس الرسائل/التوجيه)
routes/api/invoices.js                     جديد: meta / list / preview / create
routes/api/index.js                        + router.use('/api/invoices')
database/schema.sql                        + 6 جداول محاسبية + items.avg_cost + invoice_items.unit_cost
database/seed.sql                          + دليل الحسابات + السنة/الفترات + إعداد التكلفة
database/migrations/2026-12-08_accounting_core.js   جديد: ترحيل Idempotent
scripts/post-opening-balances.js           جديد: القيد الافتتاحي المحسوب
scripts/validators/invoiceValidator.js     جديد: قواعد express-validator
middleware/validation.js                   جديد: معالج أخطاء التحقق (JSON + SSR)
scripts/smoke-test-invoices.js             جديد: فحص شامل (فواتير + قيود + مطابقات)
frontend/src/pages/InvoiceForm.vue         جديد: شاشة الفاتورة
frontend/src/pages/InvoiceList.vue         جديد: فواتير اليوم
frontend/src/router/index.js               + مسارات invoices
frontend/src/layouts/AppLayout.vue         + عنصر تنقل «فاتورة بيع»
frontend/src/stores/auth.js                + getter canCreateInvoice
```

**Structure Decision**: تبقى البنية الحالية كما هي (`routes/` → `controllers/` → `models/`، و`routes/api/` → `models/`). لا `services/` جديدة ولا `repositories/`. طبقة `lib/` تُضاف فقط لحساب الأرقام العشرية النقي (بلا DB وبلا منطق أعمال).

## Complexity Tracking

| المخاطرة / القيد | القرار والبديل المرفوض | لماذا |
|---|---|---|
| نقل 7 ملفات خدمات في نفس شريحة الشاشة | نقلها الآن مع facades (بديل: جسر مؤقت) | الجسر المؤقت يخالف المبدأ I ويجعل الترحيل لاحقًا أصعب؛ اختار المالك الترحيل المنظم. |
| ترحيل EJS و`/app` لنفس القيد | مسار واحد في `invoiceModel.create` (بديل: API فقط) | إبقاء EJS بلا قيود يُنتج كتبًا غير مكتملة ويفسد مطابقة المخزون. |
| شراء/إذن إضافة بلا قيد محاسبي | **خارج النطاق** ومُعلن: ترحيل المشتريات شريحة لاحقة | إدخال قيد الشراء يفتح باب الموردين والنقد/VAT؛ الشريحة تبقى قابلة للاختبار معزولة. النتيجة: مطابقة `1104/1105` مع التقييم مضمونة في سيناريوهات الافتتاح + البيع فقط، وتُسجّل كدين `TODO(PURCHASE_POSTING)` في تقرير الشريحة. |
| الضريبة صفر | لا سطر قيد صفري (المدقّق يرفضه) | يبقى `tax_total=0`، ويُضاف سطر `2102` فقط عندما يصبح > 0. |
| 4110 أم 4103 | **4110 فقط** | المرجع يحتوي الكودين لنفس المعنى؛ التكرار مرفوض، والحساب لا يُعاد تسميته بعد الترحيل. |

## Phase 0: Research (منجز)

النتائج الكاملة في [research.md](./research.md). أهم القرارات:

1. نقل منطق الخدمات إلى الموديلات مع facades تحفظ التواقيع.
2. حساب المبالغ عبر `lib/money.js` (BigInt) ونقل الملف بلا تغيير سلوك.
3. جداول محاسبية بسيطة: سنة مالية + فترات شهرية بحالة `open/closed`، وقيد بمعرّف مصدر فريد `(source_type, source_id, event_type)`.
4. متوسط متحرك على مستوى الشركة في `items.avg_cost`، يُحدَّث عند الاستلام، ولا يتأثر بالتحويل.
5. ترحيل قيد واحد للفاتورة يشمل الإيراد/الخصم/الخزنة أو العميل + `COGS`؛ حذف السطور الصفرية.
6. افتتاحي محسوب: أرصدة العملاء + الخزائن + تقييم المخزون مقابل `3102`.
7. معاينة الفاتورة عبر endpoint على السيرفر (لا حساب إجماليات في الواجهة).

## Phase 1: Design & Contracts (منجز)

- [data-model.md](./data-model.md): الجداول والأعمدة والعلاقات وقواعد التحقق والانتقالات.
- [contracts/sales-invoices-api.md](./contracts/sales-invoices-api.md): شكل الطلبات والردود والأخطاء.
- [contracts/journal-posting.md](./contracts/journal-posting.md): عقد `accountingModel.postEntry` وأكواد الحسابات وبناء القيد.
- [quickstart.md](./quickstart.md): سيناريوهات تشغيل/تحقق قابلة للتنفيذ.

**إعادة فحص الدستور بعد التصميم**: PASS — التصميم لا يضيف SQL خارج `models/`، ولا منطقًا في الواجهة، ولا اعتمادية جديدة.

## Phase 2+: خطة التنفيذ المرحلية

### A. ترحيل `services/` إلى `models/` مع facades
1. `lib/money.js` + `services/money.js` facade.
2. `stockModel`/`treasuryModel`/`pricingModel`/`visitModel` تستقبل الدوال، وملفات الخدمات تصبح re-export.
3. `documentSequenceModel.nextNumber`، و`services/numbering.js` facade.
4. تحويل `invoiceService` إلى `invoiceModel.create/formData`، و`receiptService` إلى `receiptVoucherModel.create` (بدون تغيير السلوك الظاهر).
5. تحويل `invoicesController` إلى الموديل مباشرة.
6. البوابة: `npm test` + تشغيل يدوي لصفحات `/invoices`، `/visits`، `/receipt-vouchers`، `/transfers` وسكربتات 15/16/visits قبل أي إضافة محاسبية.

### B. مخطط المحاسبة والبيانات الأولية
1. `schema.sql` + `seed.sql`: الجداول الستة، `items.avg_cost`, `invoice_items.unit_cost`, دليل الحسابات، السنة المالية والفترات، `inventory_cost_method`.
2. `database/migrations/2026-12-08_accounting_core.js` Idempotent بنفس نمط 2026-11-14.
3. `settingsModel` + `accountingModel` (الفترات، الحسابات، بناء القيد، الترحيل، التوازن، idempotency).

### C. مسودات الفاتورة ثم الترحيل عند إقفال الزيارة
1. `invoiceModel.create` يحسب التكلفة (طريقة الإعداد) ويحفظ `invoice_items.unit_cost`، ويحفظ الفاتورة والسطور بحالة `draft` فقط (`PROJECT_CONTEXT.md` 1.9).
2. `invoiceModel.create` يعيد `{ invoiceId, invoiceNo, visitId, status:'draft', promoNote, totals }`.
3. `invoiceModel.postDraftsForVisit` (يستدعيها `visitModel.close`): يبني سطور القيد ويستدعي `accountingModel.postEntry`، يطبّق المخزون/الخزنة/رصيد العميل، ثم `invoices.status='active'` داخل transaction الإقفال.
4. فشل أي خطوة (فترة مقفولة، قيد غير متوازن، ترحيل مكرر، مخزون غير كافٍ) يرجّع الزيارة كلها `open` مع كل مستنداتها.

### D. الـ API والتحقق
1. `routes/api/invoices.js`: `GET /meta`, `GET /`, `POST /preview`, `POST /`.
2. `scripts/validators/invoiceValidator.js` + `middleware/validation.js` (JSON: `{error, errors}`, SSR: flash + redirect).
3. ربط `routes/api/index.js`.

### E. الواجهة
1. `InvoiceForm.vue`: عميل + نوع دفع + زيارة + أصناف/كميات + معاينة من السيرفر + منع الإرسال المزدوج + رسائل عربية.
2. `InvoiceList.vue`: فواتير اليوم/تاريخ محدد مع نوع الدفع والإجمالي.
3. Router + AppLayout + `canCreateInvoice`.

### F. القيد الافتتاحي
`scripts/post-opening-balances.js`: يهيّئ `avg_cost` ثم يبني القيد، يطبع تقرير مطابقة، ويوقف نفسه لو توجد قيود.

### G. التحقق
`scripts/smoke-test-invoices.js` (المسار الكامل + فحوص SQL للقيود والمطابقات) + `npm test` + `npm run app:build` + فحص `/app` و`/invoices` EJS على 3101.

## Dependencies بين المراحل

`A → B → C → D/E → F → G`؛ لا يمكن بدء C قبل B، ولا F قبل B+C (يحتاج قيودًا موجودة، ويُشغَّل على قاعدة نظيفة قبل أي فاتورة اختبار).

## Risks & Mitigations

- **كسر مسارات قائمة أثناء النقل**: facades + تشغيل سكربتات 15/16/visits بعد المرحلة A قبل المتابعة.
- **اختلال قيد بسبب التقريب**: حساب بمقياس 4 عبر `lib/money`، والتحقق قبل الإدراج، ورفض أي فرق.
- **فترات محاسبية غير موجودة**: يُرفض الترحيل برسالة عربية إذا لم توجد فترة مفتوحة لهذا التاريخ أو كانت مقفولة؛ إنشاء السنة والفترات يتم من الـ seed/سكربت الترحيل فقط، وليس تلقائيًا أثناء الترحيل.
- **بيانات قديمة غير متسقة**: سكربت الافتتاحي يوقف نفسه ويطبع الفروق بدل استخدام حساب وسيط.
- **الترحيل المزدوج**: فهرس فريد `(source_type, source_id, event_type)` + فحص داخل الـ transaction.
- **`requireRole` انتقالي**: مذكور كدين معلن؛ يُستبدل كليًا في شريحة RBAC.

## Debt Register / Outside Scope

- `TODO(RBAC)`: نقاط `/api/invoices/*` و`/invoices/*` ما زالت تستخدم `requireApiRole('rep')` / `requireRole('rep')` (والواجهة `auth.canCreateInvoice` تفحص `role === 'rep'`) حتى ترحيل RBAC المخطط في `PROJECT_CONTEXT.md` 1.11.
- `TODO(PURCHASE_POSTING)`: أذون الإضافة من الموردين (`receiptVoucherModel.create`) تحدّث `items.avg_cost` والمخزون ورصيد المورد تشغيليًا، لكنها لا تُرحّل قيودًا محاسبية بعد؛ لذا مطابقة `1104 + 1105` مع تقييم المخزون مضمونة في سيناريوهات الافتتاح + البيع فقط لحين ترحيل المشتريات.
- `TODO(RETURN_COST)`: مرتجعات العملاء والموردين لم تُرحّل قيودًا بعد ولا تعيد احتساب متوسط التكلفة أو تعكس `COGS` بعد.
- `TODO(OFFLINE_PRICING)`: وضع الـ Offline (`client_uuid`، IndexedDB، وحسم التحقق من أسعار الـ Offline) خارج نطاق هذه الشريحة.
