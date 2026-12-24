# Phase 0 Research: المرتجع متعدد الأصناف وخصم المرتجع في التحصيل

**Feature**: `013-multi-item-return-collection` | **Date**: 2026-12-23

## Unknowns / Clarifications

لا توجد `NEEDS CLARIFICATION` في المواصفة. جميع القرارات مستمدة من `PROJECT_CONTEXT.md` (1.15.1، 1.15.2، 1.13.1، 1.9، 1.10) ومن الكود الحالي.

## Findings (واقع الكود الحالي)

1. `models/invoiceReturnModel.js` يدعم فعليًا تعدد السطور في `createDraft` و`updateInVisit` (يقبل `itemIds`/`qtys`)، ويستخدم `invoiceModel.itemsWithReturned` للتحقق من `qty − returned_qty`، ويحسب السعر من `line_total / qty`، ويحفظ في transaction واحدة.
2. `views/invoice_returns/new.ejs` يعرض بالفعل جدول أصناف الفاتورة مع الكميات، لكنه لا يعرض تاريخ الفاتورة في قائمة الاختيار، ولا يظهر `invoice_date` في `view.ejs`/`list.ejs` (فقط `visit_date`).
3. `frontend/src/pages/VisitDetail.vue` ما زال نموذج المرتجع فيه مفردًا (`invoiceId`, `lineId`, `qty`) ويرسل `items` بسطر واحد فقط.
4. `routes/api/visits.js` يستخدم `createReturn`/`updateReturn` وتقبل `items` مصفوفة، لكن `visitValidator` يفرض `qty > 0` على كل عنصر، ما يمنع تمرير سطور صفرية من الواجهة (يجب فلترتها في الواجهة أو السماح بالصفر وتجاهله في السيرفر).
5. `models/invoiceReturnModel.js` يدمج/يطمس السطور المكررة (`merged` عبر Map) بدلًا من رفض السطر المكرر كما ينص 1.7/1.13.1.
6. حساب المتبقي متناثر وغير متسق:
   - `postDraftsForVisit`/`cancel`/`updateInVisit` يحدّثون `invoices.returned_amount/remaining_amount/payment_status` باستخدام صيغ متقاربة.
   - `collectionModel.openInvoices` و`visitModel.detail` يطرحون أيضًا قيمة المرتجعات **المسودة** عبر subquery من `remaining_amount` المخزّن.
   - `invoiceModel.getCustomerInvoicesWithBalance` يطرح قيمة المرتجعات مرة أخرى فقط عند وجود `visitId` وباستخدام `line_total` (بدون tax) من `invoice_return_items` — أي خصم مزدوج محتمل.
   - `views/visits/view.ejs` جدول التحصيل لا يعرض الإجمالي/المرتجع/المدفوع/التاريخ.
7. `collectionModel.create`/`updateInVisit` يتحققان من السقف عبر `remaining_amount` المخزّن ناقص التحصيلات المسودة والمرتجعات المسودة (subqueries)، وهذا يجب أن يبقى لكن بعد توحيد مصدر الحقيقة.
8. `models/visitModel.js` `detail()` يعيد `openInvoices` و`returnableLines` لكنهما لا يحملان تاريخ الفاتورة/الإجمالي/المتبقي الكامل لكل سطر كما يحتاج نموذج المرتجع.
9. `views/invoice_returns/view.ejs` و`list.ejs` يستخدمان `format.formatDate` لتواريخ الزيارة/المرتجع، ولا يعرضان تاريخ الفاتورة (`invoices.invoice_date` موجود في جدول `invoices`).

## Decisions

### D1 — مصدر واحد لإعادة حساب مستحق الفاتورة
- **Decision**: إضافة/استخدام دالة model واحدة (مثل `invoiceModel.recalculateInvoiceBalance(conn, invoiceId)`) تحسب:
  - `returned = SUM(grand_total)` لكل `invoice_returns` غير ملغاة (`status IN ('draft','active')`) — أو `active` فقط مع معالجة المسودة في الاستعلامات؛ القرار: احتساب `draft` + `active` لتحديث `invoices` فورًا عند تسجيل المرتجع في زيارة مفتوحة.
  - `remaining = max(0, grand_total − returned − paid_amount)` (كل العمليات بـ `lib/money.js`).
  - `payment_status = 'paid'` إذا `remaining = 0`، وإلا `'partial'` إذا كان هناك مدفوع أو مرتجع منفّذ/مسجل، وإلا `'unpaid'`.
  - الاستدعاء يكون داخل نفس transaction لأي عملية تغيّر المرتجعات أو التحصيلات أو البنود (`createDraft`, `updateInVisit`, `postDraftsForVisit`, `cancel`, `collectionModel.create/updateInVisit/...`, تعديل/إلغاء بند الفاتورة).
- **Rationale**: يمنع الخصم المزدوج ويضمن تطابق كل الشاشات (التحصيل، مديونية العميل، التقارير) مع «المتبقي = الإجمالي − المرتجعات المنفّذة − المدفوع».
- **Alternatives considered**:
  - استمرار الحساب في كل استعلام على حدة: مرفوض لأن الأخطاء الحالية ناتجة عن تعدد الصيغ.
  - إضافة triggers في قاعدة البيانات: مرفوض لأن منطق العمل يجب أن يبقى في `models/` ويسهل اختباره/مراجعته محاسبيًا.

### D2 — التعامل مع المرتجع المسودة (داخل زيارة مفتوحة)
- **Decision**: يبقى إنشاء المرتجع في الزيارة المفتوحة `draft` (كما في 1.9/1.12)، لكن إعادة حساب الفاتورة تشمل المرتجعات غير الملغاة فورًا حتى يظهر المتبقي الصحيح في التحصيل. عند ترحيل الزيارة (`postDraftsForVisit`) تنتقل الحالة إلى `active` وتُنفَّذ حركات المخزون والخزنة/رصيد العميل والقيد المحاسبي في نفس الـ transaction؛ إعادة الحساب بعد الترحيل تكون idempotent (نفس المجموع).
- **Rationale**: يحقق شرط «يتحدّث المتبقي عند تسجيل أو تعديل أو إلغاء أي مرتجع» دون كسر دورة الترحيل عند إقفال الزيارة.
- **Alternatives considered**:
  - ترحيل المخزون/الخزنة عند الحفظ مباشرة: يخالف 1.9 (الزيارة وحدة الترحيل) ويسبب ازدواجًا عند الإقفال.
  - إبقاء المسودة خارج حساب المتبقي مع حسابها في الواجهة فقط: يخالف «السيرفر يعيد الحساب ولا يثق بالواجهة».

### D3 — السطور الصفرية والمكررة والسقف
- **Decision**: في الـ model (`createDraft`/`updateInVisit`) تُتجاهل الكميات `<= 0` أو الفارغة عند التجميع، ويُرفض الطلب إذا لم يتبقَّ سطر بكمية > 0. يُمنع تكرار `invoice_item_id` داخل نفس الطلب برسالة عربية بدل الدمج الصامت. كل سطر يتحقق مقابل `qty − already_returned` (حيث `already_returned` من المرتجعات `active` و`draft` غير الملغاة، مع استثناء المرتجع نفسه عند التعديل). السعر من `line_total / qty` والـ tax من `tax_total / qty` فقط.
- **Rationale**: يطابق 1.13.1/1.15.1 ومعيار القبول (سطر زائد يرفض المرتجع كله).
- **Alternatives considered**: السماح بتكرار السطر وجمعه (الكود الحالي) — مرفوض لأنه يخفي خطأ إدخال وقد يخالف قاعدة «منع تكرار نفس السطر».
- **Note**: الـ validator `visitValidator.createReturn/updateReturn` يُحدَّث ليقبل `qty >= 0` (أو يظل `> 0` مع فلترة الواجهة)؛ الأفضل السماح بـ `>= 0` وترك رفض «لا يوجد سطر بكمية» للـ model مع رسالة موحدة للـ EJS/API.

### D4 — نموذج المرتجع في `/app`
- **Decision**: تعديل `frontend/src/pages/VisitDetail.vue` ليبنى نموذج المرتجع على `returnableLines` لكل أصناف الفاتورة المختارة (نفس بيانات `invoice_items` مع `returned_qty`/`remaining_qty`، السعر، و`invoice_date`/`grand_total`/`remaining_amount`). يعرض جدولًا بأعمدة: الصنف، الكمية المباعة، المرتجع سابقًا، المتاح للإرجاع، كمية المرتجع، سعر الوحدة، إجمالي السطر؛ ويجمع الإجمالي محليًا للعرض فقط ثم يرسل `items` للسطور ذات الكمية > 0. عند التعديل تُحمَّل كميات المرتجع الحالية وتُعرض السطور القابلة للتعديل مع استثناء المرتجع نفسه من «المرتجع سابقًا».
- **Rationale**: يطابق تجربة EJS ويضمن استخدام نفس عقد الـ API.
- **Alternatives considered**: الاحتفاظ باختيار سطر واحد وتكرار الطلب عدة مرات: مرفوض لأنه يخالف «إشعار واحد/حفظ مرة واحدة» ويفتح باب الفشل الجزئي.

### D5 — عرض تاريخ الفاتورة والإجماليات
- **Decision**: إضافة `invoice_date`, `invoice_grand_total`, `invoice_returned_amount`, `invoice_paid_amount`, `invoice_remaining_amount` (المتبقي بعد المرتجع) إلى:
  - استعلام `invoiceReturnModel.LIST_SQL` (قائمة/تفاصيل المرتجع).
  - `invoiceModel.listActiveForRep` (قائمة اختيار الفاتورة في EJS) أو استعلام جديد في service.
  - `visitModel.detail` (`openInvoices`, `returnableLines`, `returns`).
  - استجابة API لتفاصيل الزيارة ونموذج المرتجع.
  - شاشة التحصيل: `views/visits/view.ejs` و`VisitDetail.vue` (قائمة الفواتير في نافذة التحصيل).
  ثم استخدام `format.formatDate` في EJS وتنسيق التاريخ الموحد في Vue، مع عرض رقم الفاتورة والتاريخ والإجمالي/المتبقي في العناوين والقوائم والطباعة.
- **Rationale**: يلبي 1.15.1/1.15.2 ويوحّد التنسيق.
- **Alternatives considered**: تمرير التاريخ من الواجهة: مرفوض لأن البيانات يجب أن تأتي من السيرفر.

### D6 — معاينة التحصيل ومنع التجاوز
- **Decision**: `openInvoices` يعيد لكل فاتورة: `id`, `invoice_no`, `invoice_date`, `grand_total`, `returned_amount`, `paid_amount`, `remaining_amount` (بعد خصم المرتجع)، و`payment_status`. `collectionModel.create`/`updateInVisit` يعيدان حساب السقف داخل `FOR UPDATE` من نفس القيم (ناقص أي تحصيلات مسودة أخرى) ويرفضان أي مبلغ يتجاوز المتبقي برسالة عربية. الواجهة تعرض معاينة «قبل/بعد» بناءً على هذه القيم، لكن السيرفر هو المرجع.
- **Rationale**: معيار القبول فاتورة 1000 عليها مرتجع 200 → متبقي 800 ورفض تحصيل 900.
- **Alternatives considered**: الاعتماد على `remaining_amount` المرسل من الواجهة: مرفوض أمنيًا/محاسبيًا.

### D7 — عدم تغيير schema أو إضافة dependency
- **Decision**: استخدام الجداول القائمة (`invoices` بها `returned_amount` و`payment_status`، و`invoice_returns`/`invoice_return_items` تدعمان تعدد السطور). لا migration جديدة مطلوبة.
- **Rationale**: يطابق 1.13.1 («التعديل في الفورم والـ service لا في schema») ويقلل المخاطر.
- **Alternatives considered**: إضافة عمود `remaining_after_returns` — مرفوض لأنه يكرر مصدر الحقيقة.

## Risks / Edge Cases to cover in tasks

- **الخصم المزدوج**: إزالة طرح المرتجعات من `getCustomerInvoicesWithBalance`/`visitModel.detail`/`collectionModel.openInvoices` بعد تحديث `invoices` مركزيًا، مع التأكد من أن التحصيلات المسودة لا تُخصم مرتين عند الترحيل.
- **تعديل مرتجع نشط**: `updateInVisit` يعكس القديم ثم يسجل الجديد في نفس transaction؛ يجب إعادة حساب الفاتورة بعد كل خطوة وبعد الانتهاء، وعدم ترك `returned_amount` عالقًا.
- **الإلغاء**: `cancel` يعيد المخزون/الخزنة/رصيد العميل والقيد ثم يعيد حساب `invoices` من مجموع المرتجعات غير الملغاة.
- **فاتورة كاش**: لا متبقي لها في التحصيل؛ المرتجع يخرج كاش من خزنة المندوب كما هو.
- **زيادة المرتجع عن المتبقي**: `remaining = max(0, ...)` والزيادة تصبح رصيدًا دائنًا للعميل (كما في القيد الحالي `2104`).
- **RTL/Mobile**: جداول المرتجع والتحصيل في `/app` يجب أن تكون داخل حاوية قابلة للتمرير أفقيًا وبعناوين عربية.
- **Idempotency**: الحفاظ على `client_uuid` في المرتجع والتحصيل وعدم إنشاء سجلين عند إعادة الإرسال.
