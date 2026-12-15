# Research: فاتورة البيع + المحاسبة ذات القيد المزدوج (002)

**Input**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-08

الغرض: حل كل نقاط `NEEDS CLARIFICATION` وإثبات القرارات التقنية قبل التصميم. كل قرار مأخوذ من الكود الحالي، أو من `.specify/memory/constitution.md` v4.0.0، أو من مراجع مهارة المحاسبة في `.opencode/skills/accounting/references/`.

---

## R1. ترحيل `services/` إلى `models/` مع facades

**Decision**: تُنقل دوال العمل إلى موديلاتها، وتبقى ملفات الخدمات كـ facades تعيد التصدير بنفس التوقيع.

| الملف الحالي | الوجهة | الدوال |
|---|---|---|
| `services/money.js` | `lib/money.js` | كل الدوال (نقل حرفي) |
| `services/stockService.js` | `models/stockModel.js` | `applyMove`, `transfer`, `addIn`, `takeOutUnchecked` |
| `services/treasuryService.js` | `models/treasuryModel.js` | `applyTransaction`, `closeDaily` |
| `services/pricing.js` | `models/pricingModel.js` | `getDefaultPriceListId`, `resolvePriceListId`, `resolvePrices`, `priceMapByList`, `resolvePromotion`, `allocateDiscount`, `describePromotion` |
| `services/visitService.js` | `models/visitModel.js` | `ensureOpenVisit`, `create`, `close`, `cancel`, `formData`, `detail` |
| `services/numbering.js` | `models/documentSequenceModel.js` | `nextNumber` |
| `services/invoiceService.js` | `models/invoiceModel.js` | `formData`, `mergeQuantities`, `create` |
| `services/receiptService.js` | `models/receiptVoucherModel.js` | `create`, `linesFromBody` |

**Rationale**: المبدأ I يمنع الخدمات، والمالك اختار الترحيل المنظم مع facades. كل المستدعين الحاليين (`invoiceReturnService`, `settlementService`, `transferService`, `cashRemittanceService`, `issueService`, `returnService`, `forecastService`, `pricingAdminService`, وحدات التحكم) يستمرون بلا تعديل.

**Alternatives considered**: (a) جسر مؤقت يستدعي الخدمة من الـ API — مرفوض لأنه يخالف المبدأ I؛ (b) حذف `services/` بالكامل — مرفوض لأن باقي الخدمات (`invoiceReturnService` وغيره) تعتمد عليها.

**الملفات التي تبقى دينًا (لم تُلمس)**: `invoiceReturnService`, `settlementService`, `cashRemittanceService`, `transferService`, `issueService`, `returnService`, `forecastService`, `pricingAdminService`, `userService`, `repAssets`, `genericCrudService`.

---

## R2. الحساب العشري

**Decision**: يُنقل `services/money.js` كما هو إلى `lib/money.js` (BigInt بمقياس `10000`)، و`services/money.js` يصبح `module.exports = require('../lib/money');`. كل بناء قيد وتوزيع خصم يستخدمه، ولا يُستخدم `parseFloat` على مبلغ.

**Rationale**: الكود الحالي مختبر ويضمن `DECIMAL(18,4)`، ونقله حرفيًا يقلل المخاطرة. الملف نقي بلا DB وبلا منطق أعمال، لذلك لا يخالف المبدأ I.

**Alternatives considered**: `decimal.js` — اعتمادية جديدة مرفوضة بلا موافقة؛ `Number` — مرفوض (خطأ تقريب في القيود).

---

## R3. تصميم جداول المحاسبة

**Decision**: ستة جداول:

1. `accounts` — دليل الحسابات: `code` فريد، `parent_id`, `account_type`, `normal_balance`, `is_postable`, `is_active`.
2. `fiscal_years` — `name`, `start_date`, `end_date`, `status` (`open`/`closed`).
3. `accounting_periods` — `fiscal_year_id`, `start_date`, `end_date`, `status`, `closed_at`, `UNIQUE(fiscal_year_id, start_date)`.
4. `journal_entries` — `entry_no` فريد، `entry_date`, `fiscal_year_id`, `period_id`, `description`, `source_type`, `source_id`, `event_type`, `status` (`posted`/`reversed`), `reversed_entry_id`, `created_by`, `UNIQUE(source_type, source_id, event_type)`.
5. `journal_lines` — `journal_entry_id`, `line_no`, `account_id`, `debit`, `credit`, `party_type`, `party_id`, `description`؛ قيد فحص `(debit = 0 OR credit = 0) AND (debit + credit > 0)`.
6. `settings` — `setting_key`, `setting_value`, `effective_from`, `updated_by`, `UNIQUE(setting_key, effective_from)`.

**Rationale**: يغطي FR-017…FR-033 بلا تعقيد زائد؛ الفترات الشهرية هي الأدق عمليًا وتسمح بإقفال شهري. المعرّف الفريد للمصدر يمنع الترحيل المزدوج على مستوى قاعدة البيانات لا الكود فقط.

**Alternatives considered**: قيد واحد بأربع حالات (`draft/posted/...`) — مرفوض، لا حاجة لمسودة داخلية؛ جدول `journal_entry_events` منفصل — زيادة بلا فائدة؛ فترات سنوية فقط — تمنع الإقفال الشهري.

**Period strategy**: الترحيل يهيّئ السنة الحالية + 12 شهرًا مفتوحة. أي تاريخ لا توجد له فترة مفتوحة → خطأ عربي «الفترة المحاسبية غير مفتوحة».

---

## R4. متوسط التكلفة المتحرك وإعداد الطريقة

**Decision**:
- `items.avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0` على مستوى الشركة.
- دالة `itemModel.applyInboundCost(conn, itemId, qty, unitCost)`: تقرأ المخزون الكلي الحالي للصنف من كل المخازن (`SUM(warehouse_current_stock.qty)`) وتحدّث المتوسط بصيغة FR-026. تُنادى من `receiptVoucherModel.create` **بعد** `applyMove(in)`.
- طريقة التقييم تُقرأ من `settings.inventory_cost_method` بأحدث `effective_from <= invoice_date`؛ الافتراضي `moving_average`، والبديل `purchase_price` (يستخدم `items.purchase_price`). في وضع `moving_average`، إذا كان `items.avg_cost = 0` لصنف له كمية يُستخدم `items.purchase_price` كتكلفة احتياطية. أي قيمة أخرى (بما فيها `fifo`) → خطأ عربي.
- تغيير الإعداد بأثر مستقبلي فقط: صف جديد بتاريخ سريان، ولا إعادة حساب.

**Rationale**: FR-025…FR-028. المتوسط على مستوى الشركة لأن المخزون ملك الشركة حتى وهو في مخزن المندوب/السيارة (المبدأ 10 في `AGENTS.md`).

**Alternatives considered**: متوسط لكل مخزن — يجعل تكلفة البيع تعتمد على موقع البضاعة ويخالف مبدأ أن المخزون ملك الشركة؛ FIFO — يحتاج جداول دفعات/صلاحية، خارج النطاق.

**حدود معلنة**: تحديث المتوسط عند **مرتجع** البيع يؤجل لشريحة المرتجعات (المرتجعات خارج نطاق 002)، ويُسجل ذلك كدين `TODO(RETURN_COST)`.

---

## R5. الأكواد المحاسبية المستخدمة

**Decision** (على مستوى Leaf فقط):

| الاستخدام | الكود |
|---|---|
| مديونية العملاء | `1103` |
| المخزون الرئيسي | `1104` |
| مخزون مخازن المناديب | `1105` |
| النقدية - خزائن المناديب | `1109` |
| ضريبة المخرجات (تُضاف عند > 0) | `2102` |
| الأرباح المحتجزة (طرف الافتتاحي) | `3102` |
| إيرادات المبيعات | `4101` |
| خصومات المبيعات (Contra-revenue) | `4110` |
| تكلفة المبيعات | `5101` |

**Rationale**: مرجع `chart-of-accounts.md` و`journal-entry-rules.md` (مثال 7، 8، 9، 22، 23). الكود `4103` في المرجع مكرر المعنى مع `4110`؛ يُهمل لتجنّب حسابين لنفس الغرض.

**Alternatives considered**: حساب فرعي لكل عميل كحساب leaf — ينفجر العدد؛ لذلك يُستخدم حساب مراقبة + `party_type/party_id` على السطر (FR-029).

---

## R6. بناء قيد البيع

**Decision**: قيد واحد لكل فاتورة (`source_type='invoice'`, `event_type='sale'`)، بسطور لا تُكتب إذا كانت صفرًا:

- **كاش**: Debit `1109` = `grand_total` (party `rep_treasury`)؛ Debit `4110` = `discount_total` إذا > 0؛ Credit `4101` = `subtotal`؛ Credit `2102` = `tax_total` إذا > 0.
- **آجل**: Debit `1103` = `grand_total` (party `customer`)؛ Debit `4110` = `discount_total` إذا > 0؛ Credit `4101` = `subtotal`؛ Credit `2102` عند وجود ضريبة.
- **التكلفة** في نفس القيد: Debit `5101` + Credit `1105` = `Σ(qty + bonus_qty) × unit_cost` لكل سطر.
- التوازن: `grand_total + discount_total = subtotal + tax_total` (بما أن `grand_total = subtotal − discount_total`)، و`COGS` يضيف مدين/دائن متساويين.
- تُحذف السطور الصفرية قبل التحقق لأن مدقق القيود يرفض سطرًا بـ 0/0.

**Rationale**: FR-019/FR-020 + أمثلة المراجع 7، 8، 9، 22، 23. قيد واحد مع `COGS` يقلل عدد القيود ويُبقي الفاتورة وحدة محاسبية واحدة، مع حفظ تكلفة الوحدة على السطر لدعم العكس لاحقًا.

**Alternatives considered**: قيدان (بيع + تكلفة) — يفيد التقارير لكنه يضاعف نقاط الفشل؛ لا حاجة داخل نفس الـ transaction.

**Snapshot**: `invoice_items.unit_cost DECIMAL(18,4)` يُحفظ وقت البيع لتقرير هامش الربح وعكس المرتجعات لاحقًا بالتكلفة الأصلية.

---

## R7. الترحيل المكرر والفترات

**Decision**:
- قبل الإدراج: `SELECT id FROM journal_entries WHERE source_type=? AND source_id=? AND event_type=? FOR UPDATE`؛ وُجد → خطأ «تم ترحيل هذه الفاتورة بالفعل» (لا إرجاع صامت).
- `postEntry` يتحقق من `SUM(debit) = SUM(credit)` بـ BigInt قبل الإدراج.
- الفترة تُقرأ `FOR UPDATE` على `accounting_periods` وتُرفض إن كانت `closed` أو السنة `closed`.
- `entry_no` بصيغة `JE-YYYY-NNNNNN` من `document_sequence` القائم.

**Rationale**: FR-021…FR-023 + قاعدة 14 في `AGENTS.md`. الفهرس الفريد هو خط الدفاع الأخير تحت التزامن.

**Alternatives considered**: `INSERT ... ON DUPLICATE KEY UPDATE` — يخفي الخطأ ويجعل التشخيص أصعب؛ `client_uuid` الآن — خارج نطاق الـ Offline (عمود `invoices.client_uuid` غير موجود).

---

## R8. القيد الافتتاحي

**Decision**: سكربت `scripts/post-opening-balances.js`:

1. يهيّئ `items.avg_cost` = متوسط مرجّح من `receipt_voucher_items` (`Σ qty×unit_cost ÷ Σ qty`)، وإلا `purchase_price`.
2. يحسب: `Σ customers.balance` (موجب مدين/سالب دائن بالطرف `customer`)، `Σ treasuries.balance` (`rep_treasury`), تقييم المخزون لكل نوع مخزن (`1104` للرئيسي، `1105` للمندوبين) = `Σ qty × avg_cost`.
3. يبني قيدًا واحدًا `source_type='opening'`, `source_id = fiscal_year.id`، والفرق إلى `3102` (دائن إن كانت الأصول أكبر).
4. يرفض التشغيل إذا وُجد أي `journal_entries`؛ ويطبع جدول مطابقة (تشغيلي مقابل قيد) بعد النجاح.

**Rationale**: FR-031/FR-032 وطلب المالك. لا حساب وسيط: الفرق يمثل صافي أصول/حقوق ملكية الشركة عند بداية الترحيل، ومصدره موثق في الوصف.

**Alternatives considered**: تصفير الأرصدة — يفقد بيانات تاريخية؛ تركها خارج الدفتر — يجعل حساب المراقبة لا يطابق الأرصدة الفرعية (SC-013/014).

**ملاحظة**: تشغيل السكربت يكون على قاعدة نظيفة (اختبار) قبل فواتير الاختبار؛ التشغيل على قاعدة فيها فواتير مرفوض بحكم الفحص.

---

## R9. الـ API والمصادقة

**Decision**:
- `router.use(requireApiLogin)` في `routes/api/index.js` قائم بالفعل؛ ملف الفواتير يضيف `requireApiRole('rep')` على مستوى الراوتر.
- `repId`/`warehouseId`/`treasuryId` من `req.session.user` فقط.
- `GET /meta`, `GET /?date=`, `POST /preview`, `POST /`.
- التحقق عبر `express-validator` + معالج موحّد: JSON يرد `{ error, errors }` بحالة 400، وSSR يعيد flash + redirect بنفس رسائل اليوم.
- `GET /` محدود `LIMIT 100` مع `date` (افتراضي اليوم) — لا نطاق تواريخ مفتوح.

**Rationale**: FR-001…FR-003/FR-012/FR-013، المبدأ III/IV. `requireApiRole` انتقالي مذكور في المواصفة ويُستبدل في شريحة RBAC (`TODO(RBAC)`).

**Alternatives considered**: تمرير `rep_id` ضمن الطلب — مرفوض (تصعيد صلاحيات)؛ JWT — مرفوض (نفس session cookie المعتمد).

---

## R10. إجماليات الشاشة

**Decision**: `POST /api/invoices/preview` يعيد `{ lines, promotion, subtotal, discount_total, tax_total, grand_total }` كنصوص `DECIMAL` دون أي كتابة. الواجهة تعرض ما يعيده السيرفر فقط، وتعيد الطلب عند تغيير العميل/الأصناف/الكميات.

**Rationale**: المبدأ II («لا يعيد العميل حساب الإجمالي المعتمد») + FR-016. التسعير والعروض والكميات تُحسب في نفس دالة الموديل التي يستخدمها الحفظ، فلا يوجد تنفيذ مزدوج للقواعد.

**Alternatives considered**: حساب في Vue — مرفوض (تكرار قواعد + ثقة في العميل)؛ إرسال السعر من الواجهة — مرفوض بقاعدة 15.

**ملاحظة تصميمية**: `preview` يقبل نفس حقول الإنشاء، ويعيد 400 بنفس رسائل فحص المخزون/الحد/الأصناف حتى يراها المندوب قبل الحفظ. لا يُتحقق فيه من الترحيل المحاسبي ولا يُنشئ أرقامًا.

---

## R11. مسار EJS

**Decision**: `invoicesController.create` يستدعي `invoiceModel.create` بنفس المدخلات؛ لا تغيير في الرسائل (`تم حفظ الفاتورة ... بنجاح`) ولا في التوجيه (`/invoices`, `/invoices/new`). الاختلاف الوحيد أن الحفظ يُرحّل قيدًا.

**Rationale**: FR-015 + قرار المالك (سؤال التوضيح الخامس). يضمن ألا توجد فاتورة بيع بلا قيد.

**Alternatives considered**: ترك EJS بلا ترحيل — مرفوض (كتب غير مكتملة + ازدواج منطق لاحقًا).

---

## R12. الفحص والتحقق

**Decision**: لا إطار اختبار. `scripts/smoke-test-invoices.js` بنمط `smoke-test-visits.js`:

1. فحص معماري: `npm test`.
2. على قاعدة اختبار: فاتورة كاش + آجل + بونص + خصم، ثم تحققات SQL:
   - كل قيد متوازن، ومجموع مدين الدفتر = مجموع دائنه.
   - `1103` = `SUM(customers.balance)` و`1109` = `SUM(treasuries.balance)`.
   - `1105` (بعد الافتتاحي) = تقييم مخزون المناديب.
   - لا قيد مكرر بعد محاولة إعادة الترحيل.
   - `invoice_items.unit_cost` محفوظ و`COGS` = `Σ(qty+bonus) × unit_cost`.
3. `npm run app:build` + فحص `/app` و`/invoices` و`/api/invoices/meta` بحساب مندوب على 3101.

**Rationale**: المبدأ VII + `AGENTS.md` Verification. لا اعتمادية جديدة.

**Alternatives considered**: إضافة Jest — مرفوض بلا موافقة.

---

## Unknowns Resolved

| بند | الحالة |
|---|---|
| شكل القيد للكاش/الآجل مع خصم وبونص | محسوم (R6) |
| أكواد الحسابات | محسوم (R5) |
| طريقة التقييم الافتراضية والتبديل | محسوم (R4) |
| مصدر التكلفة وقت البيع | `items.avg_cost` (R4) |
| سلوك الضريبة صفر | لا سطر قيد صفري (R6) |
| الترحيل المزدوج | فهرس فريد + فحص (R7) |
| الأرصدة الافتتاحية | سكربت محسوب (R8) |
| مسار EJS | نفس الموديل (R11) |
| طرق العرض في الواجهة | معاينة سيرفر (R10) |

**Outstanding (مقصود، خارج النطاق)**: ترحيل المشتريات، المرتجعات، التحصيل، التسوية، التوريد، العكس، تقارير القوائم المالية، الـ Offline، الطباعة، RBAC الكامل.
