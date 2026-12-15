---

description: "Task list for feature implementation"
---

# Tasks: فاتورة البيع في `/app` + المحاسبة ذات القيد المزدوج

**Input**: Design documents from `/specs/002-sales-invoice/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md), `.specify/memory/constitution.md` (v4.0.0)
**Branch**: `002-sales-invoice`

**Tests**: لا إطار اختبار جديد (الدستور v4.0.0 يمنع إضافته). التحقق عبر `npm test` + سكربتات `scripts/smoke-test-*.js` + استعلامات SQL، كما في [quickstart.md](./quickstart.md). لا تُنشأ مهام "اكتب الاختبار أولًا" لأن المواصفة لم تطلب TDD.

**Organization**: المهام مجمّعة حسب قصص المستخدم. كل مرحلة قصة = زيادة قابلة للاختبار وحدها. المرحلة 2 (الأساس) إلزامية قبل أي قصة.

**Format**: `- [ ] TNNN [P?] [Story?] وصف + مسار ملف`

**مسار التنفيذ**: كل الأوامر من جذر المستودع `D:\task\van-sales-app`. الاختبار على بورت `3101` وقاعدة `van_sales_refactor` فقط، ولا يُلمس سيرفر المالك على `3000` ولا قاعدة الإنتاج.

---

## Phase 1: Setup (البنية المشتركة)

**Purpose**: تثبيت خط الأساس ونقل الحساب العشري النقي فقط. لا منطق أعمال ولا اتصال DB هنا.

- [x] T001 تحقق من خط الأساس: شغّل `npm test` (يجب أن يخرج PASS) و`$env:TEST_DB_NAME="van_sales_refactor"; node scripts/reset-test-db.js`، وسجّل نتيجة السكربتات القائمة `node scripts/smoke-test-15.js` و`scripts/smoke-test-16.js` و`scripts/smoke-test-visits.js` على بورت `3101` قبل أي تعديل.
- [x] T002 انقل دوال `services/money.js` (BigInt بمقياس 4: `toUnits/fromUnits/add/sub/mul/mulQty/div/round/gt/...`) إلى ملف جديد `lib/money.js` بدون تغيير أي سلوك، واجعل `services/money.js` مجرد `module.exports = require('../lib/money');` (facade مؤقت، وليس منطقًا).

---

## Phase 2: Foundational (متطلبات مانعة لكل القصص)

**Purpose**: ترحيل `services/` إلى `models/` مع facades تحفظ كل المسارات الحالية، ثم تأسيس جداول المحاسبة و`postEntry` والقيد الافتتاحي. **لا تبدأ أي قصة قبل انتهاء هذه المرحلة.**

**⚠ CRITICAL**: نقل الخدمات يجب أن يحافظ على السلوك الظاهر حرفيًا (لا URLs ولا رسائل ولا أسماء دوال).

### 2.1 ترحيل الخدمات إلى الموديلات (سلوك محفوظ، بلا محاسبة بعد)

- [x] T003 [P] انقل منطق `services/stockService.js` إلى `models/stockModel.js` (`applyMove`, `transfer`, `addIn`, `takeOutUnchecked` مع كل استعلاماتها) واجعل `services/stockService.js` يعيد التصدير فقط. لا تغيّر التوقيعات ولا رسائل الأخطاء العربية.
- [x] T004 [P] انقل منطق `services/treasuryService.js` إلى `models/treasuryModel.js` (`applyTransaction`, `closeDaily`) واجعل `services/treasuryService.js` facade. حافظ على أنواع الحركة (`sale_cash`, ...) وأسماء الأعمدة.
- [x] T005 [P] انقل منطق `services/pricing.js` إلى `models/pricingModel.js` (`getDefaultPriceListId`, `resolvePriceListId`, `resolvePrices`, `priceMapByList`, `resolvePromotion`, `allocateDiscount`, `describePromotion`) واجعل `services/pricing.js` facade. لا تغيّر قواعد أفضل عرض واحد ولا توزيع الخصم.
- [x] T006 [P] انقل منطق `services/visitService.js` إلى `models/visitModel.js` (`ensureOpenVisit`, `create`, `close`, `cancel`, `formData`, `detail`) واجعل `services/visitService.js` facade. حافظ على سلوك الزيارة التلقائية (`open` لنفس العميل/التاريخ).
- [x] T007 [P] انقل `services/numbering.js` (`nextNumber`) إلى `models/documentSequenceModel.js` واجعل `services/numbering.js` facade. حافظ على صيغة الأرقام الحالية (`INV-`, `REC-`, ...).
- [x] T008 انقل `services/invoiceService.js` بالكامل إلى `models/invoiceModel.js` (`formData`, `mergeQuantities`, `create` مع التسعير/العرض/البونص/المخزون/الخزنة/الرصيد/الزيارة) واجعل `services/invoiceService.js` facade. يعتمد على T003–T007، ولا تُغيّر رسالة النجاح ولا توجيه الشاشات.
- [x] T009 [P] انقل `services/receiptService.js` إلى `models/receiptVoucherModel.js` (`create`, `linesFromBody`, `nextVoucherNo` داخليًا عبر `documentSequenceModel`) واجعل `services/receiptService.js` facade. يعتمد على T003 وT007.
- [x] T010 اجعل `controllers/invoicesController.js` يستدعي `models/invoiceModel` مباشرة بدل `services/invoiceService`، مع الإبقاء على نفس `res.render`/`res.redirect` و`req.flash` والرسائل العربية حرفيًا (FR-015).
- [x] T011 بوابة المرحلة A: شغّل `npm test` ثم على بورت `3101`/`van_sales_refactor`: `node scripts/smoke-test-15.js`، `node scripts/smoke-test-16.js`، `node scripts/smoke-test-visits.js`. يجب أن تنجح كلها قبل الانتقال للمحاسبة (إثبات أن الترحيل لم يكسر الفواتير/التحويلات/الزيارات/المرتجعات).

### 2.2 مخطط المحاسبة والبيانات الأولية

- [x] T012 أضف إلى `database/schema.sql` الجداول الستة حسب [data-model.md](./data-model.md): `accounts` (بما فيها `accounts.code` فريد، `accounts.account_type`, `accounts.normal_balance`, `accounts.is_postable`, `accounts.is_active`)، `fiscal_years` (`fiscal_years.start_date`, `fiscal_years.end_date`, `fiscal_years.status`)، `accounting_periods` (`accounting_periods.status` و`UNIQUE(fiscal_year_id, start_date)`)، `journal_entries` (`journal_entries.entry_no` فريد، `journal_entries.entry_date`, `journal_entries.source_type`, `journal_entries.source_id`, `journal_entries.event_type` وفهرسها الفريد، `journal_entries.status`), `journal_lines` (`journal_lines.debit`, `journal_lines.credit`, `journal_lines.party_type`, `journal_lines.party_id`, `UNIQUE(journal_entry_id, line_no)`), `settings` (`settings.setting_key`, `settings.setting_value`, `settings.effective_from` و`UNIQUE(setting_key, effective_from)`). وأضف `items.avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0` و`invoice_items.unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0`. كل المبالغ `DECIMAL(18,4)`؛ لا `FLOAT`/`DOUBLE`، ولا حذف/إعادة تسمية لأي عمود قائم.
- [x] T013 [P] أضف إلى `database/seed.sql` دليل الحسابات (الآباء غير قابلة للترحيل + Leaf postable: `1103`, `1104`, `1105`, `1109`, `2102`, `3102`, `4101`, `4110`, `5101` على الأقل، وباقي الحسابات المرجعية)، وسنة مالية `2026` و12 فترة شهرية مفتوحة، و`settings` بقيمة `inventory_cost_method = moving_average` بتاريخ بداية السنة. لا تضع أي قيد افتتاحي في الـ seed.
- [x] T014 أنشئ `database/migrations/2026-12-08_accounting_core.js` بنفس نمط `database/migrations/2026-11-14_visits_invoice_returns.js` (فحص `information_schema` قبل كل `CREATE TABLE`/`ALTER TABLE`، وإعادة التشغيل لا تُنشئ تكرارًا ولا تُفشل). يغطي كل ما في T012 + دليل الحسابات/السنة/الفترات/الإعداد الافتراضي في قاعدة قائمة. يعتمد على T012 وT013.
- [x] T015 [P] أنشئ `models/settingsModel.js`: `getSetting(conn, key, date)` يقرأ أحدث صف `effective_from <= date`، و`setSetting(conn, { key, value, effectiveFrom, updatedBy })` يُدرج صفًا جديدًا بتاريخ سريان. restrict `inventory_cost_method` إلى `moving_average` أو `purchase_price` حسب FR-025، وأي قيمة أخرى (`fifo` مثلًا) → خطأ عربي واضح. يعتمد على T012.
- [x] T016 [P] أنشئ `models/accountingModel.js`: `getOpenPeriod(conn, entryDate)` (يقرأ السنة والفترة `FOR UPDATE` ويرفض `closed`)، `nextEntryNo(conn, year)` بصيغة `JE-YYYY-NNNNNN`، و`postEntry(conn, payload)` حسب [contracts/journal-posting.md](./contracts/journal-posting.md): يتحقق من `SUM(debit)=SUM(credit)` بـ `lib/money`، يرفض الحساب الأب/غير المفعّل، يحذف السطور الصفرية، يتحقق من `party_type` المسموح (`customer`→`1103`, `rep_treasury`→`1109`)، يمنع التكرار عبر `SELECT ... FOR UPDATE` على `(source_type, source_id, event_type)`، ثم يُدرج الرأس والسطور. لا يبدأ/ينهي transaction بنفسه.
- [x] T017 [P] أضف `models/itemModel.js` دالة `applyInboundCost(conn, { itemId, qty, unitCost })` تُحدّث `items.avg_cost` بصيغة FR-026 اعتمادًا على مجموع مخزون الصنف في كل المخازن، واربطها في `models/receiptVoucherModel.js` بعد `applyMove(in)` في `create`. لا تُحدّث المتوسط عند التحويل بين المخازن. يعتمد على T012 وT015.
- [x] T018 أنشئ `scripts/post-opening-balances.js` حسب [research.md](./research.md) R8: يهيّئ `items.avg_cost` من `receipt_voucher_items` (وإلا `purchase_price`)، يحسب `Σ customers.balance` (مدين `1103` بالطرف `customer`)، `Σ treasuries.balance` (مدين `1109` بالطرف `rep_treasury`)، تقييم المخزون لكل نوع مخزن (`1104` رئيسي و`1105` مناديب) = `Σ qty × avg_cost`، والفرق إلى `3102`. يبني قيدًا واحدًا `source_type='opening'`, `event_type='opening'`, `source_id=fiscal_years.id` عبر `accountingModel.postEntry`، ويرفض التشغيل إن وُجد أي `journal_entries`، ويطبع تقرير مطابقة. يعتمد على T016/T017.
- [x] T019 شغّل على قاعدة الاختبار `van_sales_refactor`: `node database/migrations/2026-12-08_accounting_core.js` ثم `node scripts/post-opening-balances.js`، وتحقق بـ SQL: كل قيد متوازن، `SUM(debit)=SUM(credit)`، رصيد `1103` = `SUM(customers.balance)`، رصيد `1109` = `SUM(treasuries.balance WHERE type='rep')`، و`1104+1105` = تقييم المخزون. أعد تشغيل سكربت الترحيل للتأكد من Idempotency، وأعد تشغيل سكربت الافتتاحي للتأكد من رفضه.

**Checkpoint**: الخدمات مُرحّلة بلا كسر، وجداول المحاسبة والفترات والافتتاحي جاهزة ومُتحقق منها. يمكن بدء القصص.

---

## Phase 3: User Story 1 — بيع كاش من تطبيق المندوب (Priority: P1) 🎯 MVP

**Goal**: المندوب ينشئ فاتورة كاش من `/app`: السيرفر يحسب السعر/العرض/الخصم، ويحفظ الفاتورة **مسودة**؛ وعند **إقفال الزيارة** يخصم المخزون، يزيد خزنة المندوب، ويُرحّل قيد البيع + `COGS` في نفس الـ transaction (`PROJECT_CONTEXT.md` 1.9).

**Independent Test**: مندوب واحد، صنف برصيد 10، عميل شريحة جملة → فاتورة كاش 4 وحدات تُحفظ برقم `INV-...` بحالة `draft` وبلا أثر؛ وبعد `POST /visits/:id/close` يصبح الرصيد 6، خزنة المندوب + صافي الفاتورة، و`journal_entries` فيها قيد متوازن مرتبط بالفاتورة.

### Implementation for User Story 1

- [x] T020 [P] [US1] أنشئ `scripts/validators/invoiceValidator.js` بقواعد `express-validator`: `customer_id` عدد صحيح موجب، `payment_type` ضمن `cash|credit`، `visit_id` اختياري، `items` مصفوفة 1…50 سطرًا، كل `item_id` موجب و`qty` > 0. لا تتحقق من السعر/الخصم (FR-004).
- [x] T021 [P] [US1] أنشئ `middleware/validation.js`: يقرأ `validationResult` ويعيد للمسار JSON `{ error, errors }` بحالة 400، وللمسار SSR `req.flash('error', ...)` + إعادة توجيه. رسالة `error` الأولى عربية جاهزة للعرض (FR-013).
- [x] T022 [US1] عدّل `models/invoiceModel.js` بعد الترحيل ليعمل بنمط إقفال الزيارة (`PROJECT_CONTEXT.md` 1.9): احسب `unit_cost` لكل سطر من `settingsModel.getSetting(conn,'inventory_cost_method',today)` (`items.avg_cost` للمتوسط المتحرك أو `items.purchase_price` احتياطيًا)، واحفظ Snapshot في `invoice_items.unit_cost`، ثم احفظ الفاتورة والسطور بحالة `draft` **بدون أي حركة مخزون/خزنة/رصيد/قيد**. أنشئ `postDraftsForVisit(conn, visit, userId)` التي تبني سطور القيد عبر `buildSaleLines` (كاش: Debit `1109` بالطرف `rep_treasury` = `grand_total`، Debit `4110` = `discount_total` إذا > 0، Credit `4101` = `subtotal`، Credit `2102` = `tax_total` فقط إذا > 0، Debit `5101`/Credit `1105` = `COGS` على الكمية المدفوعة + البونص)، وتستدعي `invoicePostingModel.applyInventoryAndPayment` + `accountingModel.postEntry` داخل transaction الإقفال، ثم `invoices.status='active'`. أعد من `create` `{ invoiceId, invoiceNo, visitId, status:'draft', promoNote, totals }`. يعتمد على T016/T017، ويطبّق FR-019/020/021/022/023.
- [x] T023 [US1] أنشئ `routes/api/invoices.js` وربطه في `routes/api/index.js` عبر `router.use('/invoices', ...)`: `router.use(requireApiRole('rep'))`، ثم `GET /meta` (يعيد `user` من الجلسة + `invoiceModel.formData(repId)` حسب [contracts/sales-invoices-api.md](./contracts/sales-invoices-api.md))، `POST /preview` (نفس حساب `create` بلا كتابة)، و`POST /` (إنشاء مسودة + 201 مع `status='draft'` و`visit_id`، **بلا `journal_entry_no`**). كل `repId/warehouseId/treasuryId` من `req.session.user` فقط. يعتمد على T020/T021/T022.
- [x] T024 [P] [US1] أنشئ `frontend/src/pages/InvoiceForm.vue`: تحميل `GET /api/invoices/meta`، اختيار عميل/نوع دفع/زيارة، إدخال كميات (بدون إدخال سعر)، معاينة عبر `POST /api/invoices/preview` عند أي تغيير، عرض الإجماليات كما يعيدها السيرفر، تعطيل زر الحفظ أثناء الطلب، ورسائل عربية من `error`. لا تحسب أي إجمالي محليًا (FR-016).
- [x] T025 [P] [US1] أضف مسار `invoices/new` في `frontend/src/router/index.js`، وعنصر تنقّل «فاتورة بيع» في `frontend/src/layouts/AppLayout.vue`، وgetter `canCreateInvoice` في `frontend/src/stores/auth.js` (يعتمد على `role === 'rep'` انتقاليًا).
- [x] T026 [US1] أنشئ `scripts/smoke-test-invoices.js` بنمط `scripts/smoke-test-visits.js` لتغطية سيناريوهات US1: تسجيل دخول مندوب، `GET /meta`، معاينة كاش، إنشاء فاتورة كاش مع `unit_price`/`discount`/`promotion_id` مزيفة في الجسم، **ثم إقفال زيارة الفاتورة** (لأن الترحيل مؤجل إلى `visitModel.close`)، ثم فحوص SQL: السعر المحفوظ = سعر الشريحة، نقص المخزون بالكمية، زيادة خزنة المندوب بالصافي، قيد واحد متوازن `source_type='invoice'`, `event_type='sale'`, `invoice_items.unit_cost` محفوظ، و`5101 = Σ(qty+bonus) × unit_cost`. غطِّ أيضًا البونص والخصم والرصيد غير الكافي (لا صفوف جديدة عند الرفض) مع تأكيد أن المسودة وحدها لا تُحدث أثرًا قبل الإقفال.
- [x] T027 [US1] شغّل `npm run app:build` ثم السيرفر على `3101`/`van_sales_refactor` ونفّذ `node scripts/smoke-test-invoices.js`، وافتح `/app/` بحساب `sayed.rep` للتأكد من عمل شاشة الكاش ومعاينتها ومنع الإرسال المزدوج، وأن رسالة النجاح تقول «مسودة تُرحّل عند إقفال الزيارة». لا أخطاء 500 في طرفية السيرفر.

**Checkpoint**: US1 تعمل وحدها (API + شاشة + قيد محاسبي).

---

## Phase 4: User Story 2 — بيع آجل وتحديث رصيد العميل (Priority: P1)

**Goal**: نفس مسار البيع لكن الفاتورة تُنشأ مسودة، وعند إقفال الزيارة يذهب الأثر المالي إلى مديونية العميل (`1103`), مع احترام `credit_limit` وعدم لمس خزنة المندوب.

**Independent Test**: عميل برصيد افتتاحي وحد ائتمان كافٍ → فاتورة آجل مسودة بلا أثر؛ وبعد إقفال زيارتها يزيد `customers.balance` بالصافي، خزنة المندوب ثابتة، والقيد مدين `1103` بالطرف `customer`. تجاوز الحد → 400 ولا أثر في أي جدول.

### Implementation for User Story 2

- [x] T028 [US2] عدّل `buildSaleLines` في `models/invoiceModel.js`: عند `payment_type='credit'` استخدم Debit `1103` بالطرف `customer`/`customer_id` بدل `1109`، ولا تُنشئ أي حركة خزنة. أبقِ فحص حد الائتمان الحالي على `grand_total` مع رسالة «العميل تجاوز حد الائتمان. الحد ... والمستحق بعد الفاتورة ...» و`credit_limit = NULL` يعني بلا فحص (FR-009). يعتمد على T022.
- [x] T029 [US2] وسّع `scripts/smoke-test-invoices.js` بسيناريوهات الآجل: الفاتورة تُنشأ مسودة بلا أثر، وبعد إقفال الزيارة يزيد رصيد العميل بالصافي، خزنة المندوب لا تتغير، سطر القيد على `1103` بالطرف الصحيح، رفض تجاوز الحد برسالة عربية مع بقاء `invoices`/`invoice_items`/`journal_entries`/`customers.balance` بلا تغيير، وقبول عميل بلا حد ائتمان.
- [x] T030 [US2] تحقق من مسار EJS للآجل: أنشئ فاتورة آجل من `/invoices/new` (POST `/invoices`) ثم أغلق زيارتها عبر `/visits/:id/close`، وتأكد أن `invoicesController` ما زال بنفس الرسائل/التوجيه وأن القيد أُنشئ عبر نفس `invoiceModel.postDraftsForVisit` (FR-033). لا تعديل تصميمي على الشاشة.

**Checkpoint**: US1 وUS2 تعملان؛ الكاش والآجل يفصلان الأثر المالي بشكل صحيح.

---

## Phase 5: User Story 3 — بيانات الشاشة وفواتير اليوم (Priority: P2)

**Goal**: قائمة فواتير اليوم/تاريخ محدد للمندوب نفسه فقط، مع تأكيد نطاق بيانات الشاشة (مخزنه، عملاؤه، زياراته) وأن غير المندوب يُرفض 403.

**Independent Test**: تسجيل دخول مندوب → `GET /api/invoices?date=...` يعيد فواتيره فقط (حد 100، الأحدث أولًا)، و`GET /meta` يعيد مخزنه/زياراته فقط، ومستخدم غير مندوب يحصل على 403 JSON.

### Implementation for User Story 3

- [x] T031 [US3] أضف `listByDate(repId, date, conn)` في `models/invoiceModel.js` (`WHERE rep_id=? AND invoice_date=? ... ORDER BY id DESC LIMIT 100`) وأضف `GET /` في `routes/api/invoices.js` يقرأ `date` (افتراضي اليوم) ويتحقق من صيغة `YYYY-MM-DD` ويعيد `{ date, rows }` حسب العقد. يعتمد على T023.
- [x] T032 [US3] أنشئ `frontend/src/pages/InvoiceList.vue` (تاريخ + جدول: رقم الفاتورة، العميل، نوع الدفع «كاش/آجل»، الإجمالي، الحالة) وأضف مسار `/invoices` في `frontend/src/router/index.js`، مع تعطيل/إخفاء شاشة الإنشاء لغير المندوب.
- [x] T033 [US3] وسّع `scripts/smoke-test-invoices.js`: فواتير اليوم تعيد فواتير المندوب فقط ولا تتأثر بطلب مندوب آخر، `date` غير صحيح → 400، مستخدم غير مندوب → 403 JSON، بلا جلسة → 401، و`meta` لا يحتوي أصنافًا بكمية صفر أو زيارات مندوب آخر.

**Checkpoint**: القصص الثلاث تعمل، وكل قصة قابلة للاختبار وحدها.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: تحقق نهائي شامل، مطابقات محاسبية، وتوثيق الدين المعلن.

- [ ] T034 شغّل الحزمة الكاملة على `3101`/`van_sales_refactor` بعد reset + migration + قيد افتتاحي: `npm test` + `node scripts/smoke-test-15.js` + `scripts/smoke-test-16.js` + `scripts/smoke-test-visits.js` + `scripts/smoke-test-invoices.js` + `npm run app:build`، وتأكد من عدم وجود أي 500 في طرفية السيرفر. كل سكربت يفحص الآثار **بعد إقفال الزيارة**.
- [ ] T035 نفّذ فحوص المطابقة المحاسبية النهائية بـ SQL (مقارنة رقمية عبر `lib/money` لا مقارنة نصية): توازن كل قيد، `SUM(debit)=SUM(credit)` على الدفتر كله، `1103 = SUM(customers.balance)`, `1109 = SUM(treasuries.balance WHERE type='rep')`, `4101 = SUM(invoices.subtotal)` للفواتير المرحّلة، `4110 = SUM(invoices.discount_total)`, `5101 = SUM(invoice_items.(qty+bonus)*unit_cost)`، ولا قيد مكرر لنفس المصدر. لتقييم المخزون: `1104/1105` يغطيان الحركات المرحّلة فقط، ويُضاف أثر الحركات غير المرحّلة (تزويد/تحويل/تسوية) بتكلفتها الحالية للمقارنة مع التقييم، مع تسجيل دين `TODO(PURCHASE_POSTING)` صراحة. أي فرق غير مفسّر يوقف الإعلان عن الاكتمال.
- [x] T036 [P] حدّث `specs/002-sales-invoice/plan.md` بقسم «Debt Register / Outside Scope» يوثّق `TODO(RBAC)` (الفحص بالدور الانتقالي في `routes/api/invoices.js`)، `TODO(PURCHASE_POSTING)` (المشتريات لا تُرحّل، أثرها على مطابقة المخزون)، `TODO(RETURN_COST)` (تحديث المتوسط عند المرتجع)، و`TODO(OFFLINE_PRICING)` إن ظهر خلال التنفيذ.
- [ ] T037 [P] راجع الانحدارات الظاهرة: صفحات `/invoices` و`/invoices/new` و`/visits` و`/receipt-vouchers` و`/transfers` EJS بنفس الشكل والرسائل، `/app/` لا يحمّل Bootstrap، وEJS لا يحمّل Quasar، و`routes/` و`services/` بلا SQL (facades فقط). سجّل النتيجة في تقرير الإنجاز.

---

## Phase 7: Clarifications 2026-12-09

**Purpose**: تنفيذ ما أضافته جلسة التوضيح من نطاق عملاء المندوب واحتياطي تكلفة الشراء، مع تثبيت سياسة التسعير اليدوي وصلاحية إدارة الأسعار.

- [x] T038 [US3] طبّق نطاق عملاء المندوب حسب FR-012 وUS3: اجعل `customerModel.findActiveForSale(repId)` تُرجع النشطين `default_rep_id = repId` فقط، و`findActiveById(id, repId, conn)` ترفض عميل مندوب آخر أو `NULL`، ومرّر `repId` من `invoiceModel.formData` و`visitModel.formData`، وأضف تحققًا صريحًا في `prepareInvoice` يرجع 404 قبل أي كتابة. غطِّ EJS و`/app`، وأضف سيناريو «عميل مندوب آخر/غير مسند» في `scripts/smoke-test-invoices.js`. يعتمد على T023/T031.
- [x] T039 [US1] في `models/invoiceModel.js` عند `inventory_cost_method = moving_average` استخدم `items.purchase_price` كتكلفة احتياطية عندما `items.avg_cost = 0` بدلًا من الصفر (FR-025)، وأضف تحققًا في `scripts/smoke-test-invoices.js` لصنف بهذه الحالة. يعتمد على T022.
- [x] T040 [US1] أضف دور «مدير مالي» (`finance_manager`) إلى `users.role` في `database/schema.sql` مع ترحيل `2026-12-09_finance_manager_role.js`، وأضف مستخدمًا تجريبيًا في `database/seed.sql` وخيار الدور في `controllers/usersController.js`. اجعل إدارة شرائح الأسعار للأدمن ومدير المالي عبر `pricingManagers` في `routes/pricing.js`، وأظهر «شرائح الأسعار» لمدير المالي في `views/layout/header.ejs` مع إبقاء العروض للأدمن. أضف شريحة «نصف جملة» (`half_wholesale`) إلى `database/seed.sql` والترحيل مع أسعارها، وامنح مدير المالي وصول المحاسب للتقارير والعملاء والموردين والخزائن والتوريدات، وحدّث `scripts/smoke-test-16.js` ووثائق 1.6/FR-046. (منفّذ ومُختبر)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: فورًا، بلا تبعيات.
- **Foundational (Phase 2)**: يعتمد على Setup، ويُغلق كل القصص. الترتيب الداخلي: T003–T007 بالتوازي → T008 → T009/T010 → T011 (بوابة) → T012/T013 بالتوازي → T014 → T015/T016 بالتوازي → T017 → T018 → T019.
- **US1 (Phase 3)**: بعد T019. T020/T021 بالتوازي → T022 → T023 → T024/T025 بالتوازي → T026 → T027.
- **US2 (Phase 4)**: بعد T022 (نقطة القيد) ويفضّل بعد T027؛ T028 → T029 → T030.
- **US3 (Phase 5)**: بعد T023 (يحتاج `meta`) ويفضّل بعد T029؛ T031 → T032 → T033.
- **Polish (Phase 6)**: بعد كل القصص المطلوبة.
- **Clarifications (Phase 7)**: T038 بعد T023/T031، وT039 بعد T022؛ ويمكن تنفيذهما قبل إغلاق T034/T035.

### User Story Dependencies

- **US1**: لا تعتمد على US2/US3 لاختبار API/القيد؛ شاشتها تعتمد على `GET /meta` الذي تُنفّذه T023.
- **US2**: تعتمد على T022 (نقطة بناء القيد) وعلى مسار الإنشاء من T023.
- **US3**: تعتمد على T023 (لوجود `meta` وملف الراوتر)؛ لا تعتمد على قيد محاسبي جديد.

### Within Each Story

- التحقق (validator/معالج) قبل نقطة الـ API.
- الموديل/القيد قبل الـ API.
- الـ API قبل الواجهة.
- سكربت الفحص بعد اكتمال المسار.
- لا تعديل على `services/` بعد أن تصبح facades.

### Parallel Opportunities

- T003/T004/T005/T006/T007 (ملفات موديلات/خدمات مختلفة).
- T012/T013 (schema وseed).
- T015/T016 (settings/accounting موديلان مستقلان).
- T020/T021 (validator ومعالج التحقق).
- T024/T025 (صفحة الفاتورة ومسارات/تخطيط الواجهة).
- T036/T037 (توثيق ومراجعة).

---

## Parallel Example: Foundational Service Migration

```text
Task T003: stockService → stockModel + facade
Task T004: treasuryService → treasuryModel + facade
Task T005: pricing → pricingModel + facade
Task T006: visitService → visitModel + facade
Task T007: numbering → documentSequenceModel + facade
```

## Parallel Example: US1 UI

```text
Task T024: frontend/src/pages/InvoiceForm.vue
Task T025: frontend/src/router/index.js + layouts/AppLayout.vue + stores/auth.js
```

---

## Implementation Strategy

### MVP First (US1 فقط)

1. Phase 1 + Phase 2 كاملتان.
2. Phase 3 (US1) حتى T027.
3. **توقف وتحقق**: سيناريو الكاش + القيد المتوازن + لا 500.
4. عرض/تسليم أولي.

### Incremental Delivery

1. الأساس (ترحيل الخدمات + المحاسبة + الافتتاحي) → لا كسر للمسارات القائمة.
2. US1 كاش → فحص مستقل → تسليم.
3. US2 آجل → فحص مستقل → تسليم.
4. US3 قائمة/بيانات → فحص مستقل → تسليم.
5. Polish → مطابقات نهائية + توثيق الدين.

### قواعد إلزامية أثناء التنفيذ

- كل SQL في `models/` فقط. `routes/` و`controllers/` بلا SQL، و`services/` بلا SQL (facades).
- كل كتابة متعددة الجداول داخل `beginTransaction/commit/rollback/finally` عبر `pool.getConnection()`.
- المبالغ نصوص `DECIMAL(18,4)` و`lib/money` فقط؛ لا `parseFloat` على دفتر أو إجمالي.
- لا تعديل/حذف لقيد مرحّل؛ التصحيح بقيد عكسي لاحقًا.
- لا ملفات أو اعتماديات خارج القائمة أعلاه. `public/app/` يُبنى بـ `npm run app:build` ولا يُلتزم في Git.
- أي فشل في فترة مقفولة/توازن/ترحيل مكرر يرجّع كل الـ transaction.

---

## Notes

- `[P]` = ملفات مختلفة وبلا تبعية على مهمة غير مكتملة.
- `[USn]` يربط المهمة بقصة المستخدم من [spec.md](./spec.md).
- لا إطار اختبار جديد؛ التحقق عبر السكربتات وSQL فقط.
- المهام T036/T037 لا تغيّر سلوكًا، فقط توثيق ومراجعة.
- لا تُشغّل أي شيء على قاعدة/بورت المالك (`3000`). الاختبار دائمًا `3101`/`van_sales_refactor`.

## Rebase Note 2026-12-11 (اعتماد 1.9)

قرار المستخدم: «اعتماد 1.9 وإعادة تأسيس 002». الترحيل المحاسبي والتشغيلي **مؤجل إلى إقفال الزيارة** (`visitModel.close`)، وليس لحظة إنشاء الفاتورة. لذلك:

- `POST /api/invoices` و`POST /invoices` يحفظان `draft` فقط، ولا يعيدان `journal_entry_no`.
- سكربتات `smoke-test-15/16/visits/invoices` تُقفل زيارة كل مستند قبل فحص المخزون/الخزنة/الرصيد/القيد.
- `collectionModel.openInvoices` و`visitModel.detail` يعرضان مسودات فواتير الآجل لنفس الزيارة المفتوحة.
- المرتجع مربوط بالزيارة، ويشترط أن تكون الفاتورة الأصلية ضمن نفس الزيارة عند كونها مسودة.
