# Tasks: المرتجع متعدد الأصناف وخصم المرتجع من مستحق الفاتورة في التحصيل

**Input**: Design documents from `specs/013-multi-item-return-collection/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: لا توجد مهام اختبار إطارية جديدة (لا يُسمح بإضافة test framework). التحقق يكون عبر `scripts/check-architecture.js` و`scripts/check-pages.js` وسيناريوهات `quickstart.md` على قاعدة اختبار منفصلة.

**Organization**: المهام مجمّعة حسب قصص المستخدم (US1/US2/US3) لتمكين التنفيذ والاختبار المستقل لكل قصة.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: يمكن التنفيذ بالتوازي (ملفات مختلفة بدون تبعيات مكتملة)
- **[Story]**: قصة المستخدم (US1, US2, US3)
- كل مهمة تتضمن مسار ملف صريح

## Path Conventions

- خادم/نماذج: `models/`, `controllers/`, `routes/`, `services/`, `scripts/validators/`
- واجهة EJS: `views/`
- تطبيق المندوب: `frontend/src/pages/`
- وثائق الميزة: `specs/013-multi-item-return-collection/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: التأكد من الجاهزية وعدم الحاجة لتغيير schema أو dependency

- [x] T001 تأكيد أن `database/schema.sql` يحتوي بالفعل على `invoices.returned_amount` و`invoices.remaining_amount` و`invoices.payment_status` و`invoice_return_items` متعدد السطور وفق `data-model.md` — لا migration ولا تغيير schema مطلوب، وسجّل ذلك في ملاحظات التنفيذ.
- [x] T002 [P] تشغيل خط الأساس قبل التعديل: `npm test` (`scripts/check-architecture.js`) و`node scripts/check-pages.js` على قاعدة اختبار، وحفظ الملاحظات لرصد أي أخطاء سابقة قبل بدء التغييرات.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: مصدر الحقيقة الواحد لحساب مستحق الفاتورة وتوسيع عقد تفاصيل الزيارة

**⚠️ CRITICAL**: لا تبدأ أي قصة مستخدم قبل إكمال هذه المرحلة.

- [x] T003 إضافة/تصدير دالة `recalculateInvoiceBalance(conn, invoiceId)` في `models/invoiceModel.js` باستخدام `lib/money.js` بحيث تحسب من `data-model.md`: `invoices.returned_amount` (مجموع `invoice_returns.grand_total` للمرتجعات غير الملغاة `draft`/`active`)، و`invoices.remaining_amount` (`max(0, grand_total − returned_amount − paid_amount)`)، و`invoices.payment_status` (`paid` عند صفر متبقي، `partial` عند وجود مدفوع أو مرتجع غير ملغى، وإلا `unpaid`).
- [x] T004 [P] تحديث استعلامات `models/visitModel.js` داخل `detail()` (`openInvoices`, `returnableLines`, `returns`) لتُعيد الحقول المطلوبة في `contracts/collection-invoice-api.md` و`contracts/return-api.md`: من `data-model.md` حقول `invoices.invoice_date`، `invoices.grand_total`، `invoices.returned_amount`، `invoices.paid_amount`، `invoices.remaining_amount`، `invoices.payment_status`، وحقول `invoice_items.qty` و`invoice_return_items.qty` للعرض (`returned_qty`, `remaining_qty`, `unit_price`, `line_total`, `sale_unit`, `is_bonus`)، مع إزالة أي خصم إضافي للمرتجعات المسودة بعد أن يصبح `invoices.remaining_amount` محدّثًا مركزيًا.
- [x] T005 [P] تحديث قواعد `scripts/validators/visitValidator.js` لـ `createReturn` و`updateReturn` وفق `contracts/return-api.md`: قبول `items` مصفوفة 1..50، `invoice_item_id` int ≥ 1، `qty` ≥ 0 (السطور الصفرية يتجاهلها السيرفر)، مع عدم قبول `unit_price`/`line_total` من الطلب، ورسائل عربية.

**Checkpoint**: دالة إعادة الحساب وعقد تفاصيل الزيارة والـ validators جاهزون.

---

## Phase 3: User Story 1 - مرتجع العميل بعدة أصناف من فاتورة واحدة (Priority: P1) 🎯 MVP

**Goal**: حفظ مرتجع واحد بعدة أصناف من نفس الفاتورة في EJS و`/app` مع تحقق/rollback كامل وتحديث المخزون والخزنة/رصيد العميل ومستحق الفاتورة.

**Independent Test**: إنشاء مرتجع بثلاثة أصناف من فاتورة واحدة ثم التحقق من المخزون والخزنة/رصيد العميل، ثم رفض مرتجع بسطر زائد عن المتاح بالكامل دون أي أثر.

- [x] T006 [US1] تحديث `models/invoiceReturnModel.js` (`createDraft` و`updateInVisit`) لتطبيق قواعد `data-model.md`: تجاهل السطور صفرية/الفارغة، رفض الطلب إن لم يبقَ سطر بكمية > 0، رفض تكرار نفس `invoice_item_id`، التحقق لكل سطر من `invoice_return_items.qty` ≤ (`invoice_items.qty` − المرتجع سابقًا)، أخذ `invoice_return_items.unit_price` و`line_total` و`tax_total` و`stock_qty` من `invoice_items.line_total`/`tax_total`/`units_per_sale` فقط، ثم استدعاء `recalculateInvoiceBalance` داخل نفس الـ transaction.
- [x] T007 [US1] تحديث `models/invoiceReturnModel.js` (`postDraftsForVisit` و`cancel`) لاستدعاء `recalculateInvoiceBalance` داخل نفس الـ transaction مع الحفاظ على حركات المخزون (`sale_return`/`sale_return_cancel`)، ورد الكاش من خزنة المندوب (`sale_return_cash`) لفواتير الكاش، وتحديث رصيد العميل/الذمم للآجل (مع تسجيل الزيادة كرصيد دائن)، والقيد المحاسبي/العكسي — دون حساب مزدوج عند تحويل `draft → active`.
- [x] T008 [US1] تحديث `controllers/visitsApiController.js` (`createReturn` و`updateReturn`) لتمرير `items` كما في `contracts/return-api.md` وإرجاع `{ returnId, returnNo, grandTotal, status }` مع أخطاء عربية/رموز حالة صحيحة، والتأكد من أن `client_uuid` يعيد نفس الإشعار عند التكرار.
- [x] T009 [US1] مواءمة مسار EJS في `services/invoiceReturnService.js` و`controllers/invoiceReturnsController.js` (إنشاء/تعديل/إلغاء) مع قواعد `models/invoiceReturnModel.js` الجديدة: إعادة التوجيه/العرض مع flash عربي واضح عند فشل أي سطر، والحفاظ على اختيار الفاتورة والزيارة، وفرض النطاق (`own`/`team`/`all`) في السيرفر.
- [x] T010 [P] [US1] تحويل نموذج المرتجع في `frontend/src/pages/VisitDetail.vue` من سطر واحد إلى جدول كل أصناف الفاتورة المختارة (الصنف، الكمية المباعة، المرتجع سابقًا، المتاح للإرجاع، كمية المرتجع، سعر الوحدة، إجمالي السطر) مع إرسال `items` للسطور ذات الكمية > 0 فقط، وفلترة الصفر في الواجهة، وعرض إجمالي المرتجع، وتعبئة الكميات عند التعديل مع استثناء المرتجع الحالي، وتصميم عربي RTL متوافق مع الهاتف.
- [x] T011 [P] [US1] تحديث `views/invoice_returns/new.ejs` و`views/invoice_returns/edit.ejs` لضمان جدول الأصناف الكامل بالأعمدة المطلوبة، تعطيل الأصناف غير المتاحة، تجاهل الكميات الصفرية، منع الحفظ بكل الكميات صفرًا برسالة عربية، وإرسال `invoice_item_id[]`/`qty[]`، وتعريف كميات المرتجع الحالية عند التعديل.

**Checkpoint**: US1 جاهزة للاختبار المستقل (مرتجع 3 أصناف + رفض سطر زائد + rollback).

---

## Phase 4: User Story 2 - خصم قيمة المرتجع من مستحق الفاتورة في التحصيل (Priority: P1)

**Goal**: المتبقي = الإجمالي − المرتجعات − المدفوع (بحد أدنى صفر)، ومنع أي تحصيل يتجاوز المتبقي بعد المرتجع، وعرض الأعمدة المطلوبة في التحصيل.

**Independent Test**: فاتورة آجل 1000 عليها مرتجع 200 → المتبقي 800، ورفض تحصيل 900، وقبول 800 وإغلاقها «مسددة».

- [x] T012 [US2] تحديث `models/collectionModel.js` (`openInvoices`) ليعتمد على `invoices.remaining_amount`/`returned_amount` المحدّثين مركزيًا (بدون طرح المرتجعات المسودة عبر subquery مرة أخرى) وإرجاع `data-model.md` حقول `invoices.id`/`invoice_no`/`invoice_date`/`grand_total`/`returned_amount`/`paid_amount`/`remaining_amount`/`payment_status` وفق `contracts/collection-invoice-api.md` للفواتير الآجلة التي عليها متبقي > 0.
- [x] T013 [US2] تحديث `models/collectionModel.js` (`create` و`updateInVisit` و`postDraftsForVisit` و`collectOfficeDebt`) للتحقق داخل transaction مع `FOR UPDATE` من أن كل تخصيص ≤ `remaining_amount` بعد المرتجع ناقص التحصيلات المسودة الأخرى، ورفض أي تجاوز برسالة عربية دون حفظ جزئي، واستدعاء `recalculateInvoiceBalance` بعد الترحيل/التعديل/الإلغاء وفرض `payment_type = 'credit'` وحفظ idempotency.
- [x] T014 [US2] إصلاح `models/invoiceModel.js` (`getCustomerInvoicesWithBalance`) بإزالة الخصم الإضافي لقيمة المرتجعات (الخصم المزدوج الحالي عند `visit_id`) وإرجاع الحقول `invoices.invoice_date`/`grand_total`/`returned_amount`/`paid_amount`/`remaining_amount`/`payment_status` من القيم المخزنة بعد المرتجع وفق `contracts/collection-invoice-api.md`.
- [x] T015 [US2] تحديث واجهة التحصيل في `views/visits/view.ejs` و`controllers/visitsController.js` لتعرض لكل فاتورة: رقم الفاتورة، التاريخ، الإجمالي، المرتجع، المدفوع، المتبقي، خانة مبلغ التحصيل، والمتبقي بعد التحصيل، مع معاينة مديونية قبل/بعد محسوبة من `remaining_amount` بعد المرتجع، ورسائل عربية RTL.
- [x] T016 [P] [US2] تحديث واجهة التحصيل في `frontend/src/pages/VisitDetail.vue` لعرض الإجمالي/المرتجع/المدفوع/المتبقي/التاريخ لكل فاتورة في نافذة التحصيل، وحساب معاينة قبل/بعد بعد خصم المرتجع، وعرض رفض السيرفر العربي عند تجاوز المبلغ، مع تصميم RTL متوافق مع الهاتف.

**Checkpoint**: US2 جاهزة للاختبار المستقل (فاتورة 1000/مرتجع 200/متبقي 800/رفض 900/قبول 800).

---

## Phase 5: User Story 3 - تاريخ الفاتورة جنب رقمها في المرتجع والتحصيل (Priority: P2)

**Goal**: عرض رقم الفاتورة وتاريخها بالتنسيق الموحد (يوم/شهر/سنة) في قائمة الاختيار وعنوان النموذج وتفاصيل/قائمة/طباعة المرتجع وشاشة التحصيل، مع الإجمالي والمتبقي حيث يلزم.

**Independent Test**: فتح كل المواضع المذكورة والتأكد من ظهور `INV-2026-000123 — 14/12/2026` مع الإجمالي/المتبقي في الاختيار ومواضع المرتجع والتحصيل.

- [x] T017 [US3] تحديث `models/invoiceReturnModel.js` (`LIST_SQL` و`findDetail`) لتضمين حقول الفاتورة المشتقة المطلوبة في `data-model.md` و`contracts/ejs-ui-contracts.md`: `invoices.invoice_date`، `invoices.grand_total`، `invoices.remaining_amount` (بعد المرتجع) بالإضافة إلى `invoice_no` وبيانات المرتجع الحالية.
- [x] T018 [US3] تحديث `models/invoiceModel.js` (`listActiveForRep`) و`services/invoiceReturnService.js` (`formData`) لتوفير `invoice_date` و`grand_total` و`remaining_amount` و`returned_amount` لكل فاتورة في قائمة الاختيار، وفق `data-model.md`.
- [x] T019 [P] [US3] تحديث `views/invoice_returns/new.ejs` و`views/invoice_returns/edit.ejs` لعرض `رقم الفاتورة — formatDate(invoice_date)` مع الإجمالي والمتبقي في قائمة اختيار الفاتورة، وفي عنوان النموذج بعد الاختيار، بالتنسيق العربي RTL.
- [x] T020 [P] [US3] تحديث `views/invoice_returns/view.ejs` و`views/invoice_returns/list.ejs` و`views/visits/view.ejs` لعرض تاريخ الفاتورة بجانب رقمها في تفاصيل المرتجع وقائمته وقسم مرتجعات الزيارة، وإضافة/ضبط رأس الطباعة في تفاصيل المرتجع بحيث يحتوي رقم الفاتورة وتاريخها والإجمالي/المتبقي وإجمالي المرتجع.
- [x] T021 [P] [US3] تحديث `frontend/src/pages/VisitDetail.vue` لعرض `invoice_no — invoice_date` مع الإجمالي/المتبقي في خيارات اختيار الفاتورة للمرتجع، وفي عرض تفاصيل المرتجع، وفي قائمة فواتير التحصيل، بتنسيق تاريخ موحد وعربي RTL.

**Checkpoint**: US3 جاهزة وقابلة للاختبار المستقل بعد اكتمال US1/US2 (تعتمد على الحقول المضافة في T004/T017/T018).

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: التحقق النهائي عبر كل القصص وضمان عدم كسر المعمارية أو الواجهتين.

- [x] T022 تشغيل `npm test` (`scripts/check-architecture.js`) و`node scripts/check-pages.js` بعد كل التعديلات وإصلاح أي أخطاء معمارية أو صفحات 500، مع التأكد من عدم وجود SQL خارج `models/`.
- [x] T023 [P] تشغيل `npm run app:build` بعد تعديلات `frontend/` والتحقق من صفحات `/app` ذات الصلة (تفاصيل الزيارة، المرتجع، التحصيل) بمستخدم مندوب مصادق عليه، وعدم وجود 500، وسلامة RTL على الهاتف.
- [x] T024 تنفيذ سيناريوهات القبول في `quickstart.md` على قاعدة اختبار منفصلة ومنفذ بديل: مرتجع 3 أصناف (مخزون + خزنة/رصيد عميل)، رفض سطر زائد بالكامل، فاتورة آجل 1000 عليها مرتجع 200 → متبقي 800 ورفض تحصيل 900 وقبول 800، فاتورة كاش، تعديل/إلغاء مرتجع، منع الخصم المزدوج، idempotency عبر `client_uuid`، والنطاق. تسجيل النتائج.
- [x] T025 [P] مراجعة RTL والعربية لكل الشاشات المعدلة (EJS و`/app`) والتأكد من عدم تحميل Bootstrap داخل `/app` أو Quasar داخل EJS، وعدم إضافة ملفات مؤقتة أو dependencies أو تغييرات schema غير مبررة.
- [x] T026 [P] مراجعة تغطية الحقول المقيّدة في `data-model.md` و`contracts/` مقابل المهام المنفذة (خاصة `invoices.returned_amount` و`invoices.remaining_amount` و`invoices.payment_status` و`invoice_return_items.qty`/`unit_price`/`stock_qty`/`line_total` و`invoice_items.line_total`/`tax_total`/`units_per_sale`) وتحديث أي فجوة قبل الإعلان عن الاكتمال.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: يبدأ فورًا.
- **Phase 2 (Foundational)**: يعتمد على Phase 1 ويحجب كل قصص المستخدم.
- **Phase 3 (US1)**: يعتمد على Phase 2 — لا يعتمد على US2/US3.
- **Phase 4 (US2)**: يعتمد على Phase 2 + T003/T004 — قد يتكامل مع US1 لكنه قابل للاختبار المستقل بفاتورة ومرتجع مُعدّين مسبقًا.
- **Phase 5 (US3)**: يعتمد على Phase 2 + T004 + T017/T018؛ يمكن تنفيذه بعد US1 (لأن شاشات المرتجع تستخدم بياناتها) وبالتوازي مع US2 في الملفات المختلفة.
- **Phase 6 (Polish)**: يعتمد على اكتمال القصص المطلوبة.

### User Story Dependencies

- **US1 (P1 - MVP)**: بعد Phase 2 مباشرة.
- **US2 (P1)**: بعد Phase 2؛ تحقق السقف يعتمد على `recalculateInvoiceBalance` (T003) وعلى تحديث `invoices` من US1 (T006/T007) لتكامل البيانات، ولكن يمكن اختباره بمرتجع موجود/مُنشأ عبر US1.
- **US3 (P2)**: بعد Phase 2؛ يعتمد على حقول العرض من T004 وT017/T018، ويمكن تنفيذ تنسيقات EJS/Vue بالتوازي مع US2.

### Within Each User Story

- Models قبل الـ controllers/الواجهات.
- US1: T006 → T007 → T008 → T009، ثم T010/T011 بالتوازي (ملفات مختلفة).
- US2: T012 → T013 → T014، ثم T015/T016 بالتوازي.
- US3: T017 → T018 → T019/T020/T021 بالتوازي.
- Polish: T022 ثم T023/T024/T025/T026 حسب الحاجة.

### Parallel Opportunities

- Phase 1: T002 بالتوازي مع T001 (بعد قراءة سريعة).
- Phase 2: T004 وT005 بالتوازي مع T003 (ملفات مختلفة).
- US1: T010 (`VisitDetail.vue`) وT011 (`views/invoice_returns/*`) بالتوازي بعد T006-T009.
- US2: T015 (`views/visits/view.ejs`) وT016 (`VisitDetail.vue`) بالتوازي بعد T012-T014.
- US3: T019 وT020 وT021 بالتوازي (ملفات مختلفة) بعد T017/T018.
- Polish: T023 وT025 وT026 بالتوازي بعد T022/T024 حسب توفر البيئة.

---

## Parallel Example: User Story 1

```bash
# بعد إكمال T006-T009 (models/controllers):
Task: "T010 تحديث نموذج المرتجع متعدد الأصناف في frontend/src/pages/VisitDetail.vue"
Task: "T011 تحديث جدول المرتجع في views/invoice_returns/new.ejs و edit.ejs"
```

## Parallel Example: User Story 3

```bash
# بعد إكمال T017-T018 (models/service):
Task: "T019 عرض تاريخ الفاتورة في views/invoice_returns/new.ejs و edit.ejs"
Task: "T020 عرض تاريخ الفاتورة في views/invoice_returns/view.ejs و list.ejs و views/visits/view.ejs"
Task: "T021 عرض تاريخ الفاتورة في frontend/src/pages/VisitDetail.vue"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. إكمال Phase 1 + Phase 2 (الأساس الإلزامي).
2. إكمال Phase 3 (US1): مرتجع متعدد الأصناف في EJS و`/app` مع rollback واختبار السيناريو.
3. **STOP and VALIDATE**: مرتجع بثلاثة أصناف يحدّث الأرصدة، وسطر زائد يرفض المرتجع كله.

### Incremental Delivery

1. Setup + Foundational → الأساس جاهز.
2. US1 → اختبار مستقل → عرض/تسليم (MVP).
3. US2 → اختبار فاتورة 1000/مرتجع 200/متبقي 800/رفض 900 → تسليم.
4. US3 → اختبار ظهور تاريخ الفاتورة في كل المواضع → تسليم.
5. Polish → `npm test` + `check-pages` + `npm run app:build` + سيناريوهات `quickstart.md`.

---

## Notes

- [P] تعني ملفات مختلفة وعدم وجود اعتماد على مهمة غير مكتملة.
- كل الحقائق المالية تُجمع عبر `lib/money.js` ولا تُستخدم `parseFloat` للتجميعات المحاسبية.
- لا تُنشئ ملفات أو اختبارات جديدة بدون موافقة المالك؛ كل المهام تعدّل ملفات قائمة.
- الالتزام بترتيب: Model → Controller/API → View/Vue، وعدم إضافة SQL خارج `models/`.
- بعد كل تعديل في `frontend/` يجب إعادة بناء `public/app/` عبر `npm run app:build`.

## Implementation Notes

- **T001 (2026-12-23)**: تم التحقق من `database/schema.sql` — الجداول والأعمدة المطلوبة موجودة بالفعل:
  - `invoices`: `grand_total`، `paid_amount`، `returned_amount`، `remaining_amount` (`DECIMAL(18,4)`)، `payment_status ENUM('unpaid','partial','paid')`، `payment_type ENUM('cash','credit')`، `invoice_date`، `status`.
  - `invoice_items`: `id`، `invoice_id`، `item_id`، `qty`، `unit_price`، `sale_unit`، `units_per_sale`، `stock_qty`، `line_total`، `tax_rate`، `tax_total`، `is_bonus`.
  - `invoice_returns`: رأس الإشعار مع `invoice_id`، `visit_id`، `rep_id`، `customer_id`، `return_date`، `refund_type`، `treasury_id`، `grand_total`، `tax_total`، `status ENUM('draft','active','cancelled')`، `client_uuid`، `notes`.
  - `invoice_return_items`: متعدد السطور لكل إشعار مع `invoice_return_id`، `invoice_item_id`، `item_id`، `qty`، `unit_price`، `stock_qty`، `line_total`، `tax_rate`، `tax_total`، وقيد فريد `UNIQUE(invoice_return_id, invoice_item_id)` وفهرس `idx_return_item`.
  - **النتيجة**: لا حاجة لأي migration أو تعديل على `database/schema.sql`.

- **T002 (2026-12-23)**: خط الأساس قبل التعديل:
  - **قاعدة الاختبار**: تم إنشاؤها من `database/schema.sql` + `database/seed.sql` باسم `van_sales_013_test` عبر `scripts/reset-test-db.js` (72 جدولًا، 8 مستخدمين) وتشغيل الخادم على منفذ `3102`.
  - **`npm test` (`scripts/check-architecture.js`)**: ✅ PASS — routes/services/models سليمة المعمارية.
  - **`node scripts/check-pages.js`**: 175 PASS / 15 FAIL. كل الأخطاء الـ15 في `/reports` وتقاريرها بسبب خطأ سابق غير متعلق بالميزة: `ReferenceError: res is not defined` في `views/reports/list.ejs:77` (`res.locals.can('lost_sales.view')`) — القالب لا يستقبل `res.locals` في EJS. بقية الصفحات (بما فيها `/visits` و`/invoice-returns` و`/visits/new` ونماذجها) تمر بدون 500 وبـ RTL عربي سليم.
  - **ملاحظة**: صفحات التقارير كانت معطلة قبل بدء feature 013؛ لا يتم إصلاحها ضمن هذه الميزة إلا بطلب منفصل.

- **T003 (2026-12-23)**: تمت إضافة وتصدير `recalculateInvoiceBalance(conn, invoiceId)` في `models/invoiceModel.js`:
  - تقرأ الفاتورة بقفل `FOR UPDATE` وتُرجع `null` إن لم توجد.
  - تحسب `returned_amount = SUM(grand_total)` من `invoice_returns` ذات الحالة `draft`/`active` فقط.
  - تحسب `remaining_amount = max(0, grand_total − returned_amount − paid_amount)` عبر `lib/money.js` بدون `parseFloat`.
  - تحدّث `payment_status`: `paid` عند المتبقي صفر، `partial` عند وجود مدفوع أو مرتجع، وإلا `unpaid`.
  - **التحقق**: `npm test` ✅ PASS، واختبار مباشر داخل transaction على قاعدة `van_sales_013_test` (مع rollback):
    - فاتورة 1000 + مرتجع مسودة 200 → `returnedAmount=200.0000`, `remainingAmount=800.0000`, `paymentStatus=partial`.
    - إضافة مرتجع نشط 800 → `returnedAmount=1000.0000`, `remainingAmount=0.0000`, `paymentStatus=paid`.
    - فاتورة غير موجودة → `null`.
  - **ملاحظة**: لم يتم بعد تحويل المستدعين الحاليين (`invoiceReturnModel`/`collectionModel`) لاستخدام الدالة؛ ذلك ضمن T006/T007/T012/T013.

- **T004 (2026-12-23)**: تم تحديث استعلامات `models/visitModel.js` داخل `detail()`:
  - `returns()`: أضيف `invoice_date` و`invoice_grand_total` و`invoice_returned_amount` و`invoice_paid_amount` و`invoice_remaining_amount` و`invoice_payment_status` بجانب `invoice_no` (تُستخدم في `returns` وتفاصيل الزيارة).
  - `openInvoices`: يُعيد `invoice_date`، `grand_total`، `returned_amount`، `paid_amount`، `payment_status`، `status`، و`remaining_amount` من `inv.remaining_amount` بعد خصم تخصيصات التحصيلات المسودة فقط (بدون أي خصم إضافي للمرتجعات المسودة؛ أُزيلت subquery `draft_returned` و`invoice_returns` من الحساب).
  - `returnableLines`: يُعيد `invoice_date`، `invoice_grand_total`، `invoice_returned_amount`، `invoice_paid_amount`، `invoice_remaining_amount`، `invoice_payment_status` لكل سطر فاتورة مع `invoice_item_id`، `item_id`، `name`، `qty`، `returned_qty`، `remaining_qty`، `sale_unit`، `unit_price`، `line_total`، `is_bonus`.
  - **التحقق**: `npm test` ✅ PASS، واختبار مباشر على قاعدة `van_sales_013_test` بإنشاء زيارة/فاتورة 1000/مرتجع مسودة 200/سطر فاتورة qty=10 ثم `visitModel.detail(visitId)`:
    - `openInvoices`: `grand_total=1000.0000`, `returned_amount=200.0000`, `paid_amount=0.0000`, `remaining_amount=800.0000`, `payment_status=partial`, مع `invoice_date`.
    - `returns`: تحمل `invoice_date` و`invoice_grand_total=1000.0000` و`invoice_remaining_amount=800.0000` وسطور المرتجع.
    - `returnableLines`: `qty=10.00`, `returned_qty=2.00`, `remaining_qty=8.00`, `unit_price=100.0000`, `line_total=1000.0000`, `sale_unit`, `is_bonus=0`، مع حقول الفاتورة والتاريخ.
    - تم تنظيف بيانات الاختبار من قاعدة الاختبار بعد الفحص.

- **T005 (2026-12-23)**: تم تحديث قواعد `createReturn` و`updateReturn` في `scripts/validators/visitValidator.js`:
  - `items`: مصفوفة 1..50 برسالة «أضف صنفًا مرتجعًا واحدًا على الأقل».
  - `items.*.invoice_item_id`: عدد صحيح ≥ 1 برسالة «سطر الفاتورة غير صحيح».
  - `items.*.qty`: أصبح `isFloat({ min: 0 })` بدل `gt: 0` ليقبل الصفر (يتجاهله السيرفر لاحقًا) ويرفض السالب/غير الرقمي برسالة «كمية المرتجع يجب ألا تكون سالبة».
  - `unit_price`/`line_total` غير معرّفين في قواعد التحقق ولا يُمرران من الـ controller إلى الـ model (يُتجاهلان).
  - **التحقق**: `npm test` ✅ PASS، واختبار تكامل للـ validators عبر Express مؤقت:
    - قبول طلب متعدد السطور مع سطر qty=0 وسعر/إجمالي مزوّرين في الطلب (يتجاهلهما الـ validator/controller) ✅
    - قبول سطر qty=0 فقط في الـ validator (الرفض النهائي في الـ model) ✅
    - رفض qty سالب، items فارغة، `invoice_item_id=0`، وqty مفقودة بـ 400 ورسائل عربية ✅
    - `updateReturn`: قبول qty=0 مع qty موجب، ورفض السالب ✅

- **T006 (2026-12-23)**: تم تحديث `models/invoiceReturnModel.js`:
  - إضافة `parseReturnLines(itemIds, qtys)` موحّدة لـ `createDraft` و`updateInVisit`:
    - تجاهل السطور الفارغة/الكميات ≤ 0.
    - رفض الطلب إن لم يتبقَّ أي سطر بكمية > 0 برسالة «يجب إدخال كمية لسطر واحد على الأقل».
    - رفض تكرار نفس `invoice_item_id` برسالة «لا يمكن تكرار نفس صنف الفاتورة في نفس المرتجع» بدل الدمج الصامت.
  - `createDraft`: بعد إدراج السطور يُستدعى `invoiceModel.recalculateInvoiceBalance(conn, invoice.id)` داخل نفس الـ transaction قبل `commit`.
  - `updateInVisit`: يتحقق لكل سطر مقابل `invoice_items.qty − returned_qty` مع استثناء المرتجع الجاري، ويأخذ السعر/الضريبة/الكمية المخزنية من بيانات `invoice_items` فقط، ثم يستدعي `recalculateInvoiceBalance` داخل نفس الـ transaction. تم توحيد رسالة تجاوز المتاح ورسالة السطر غير الموجود حسب `contracts/return-api.md`.
  - **ملاحظة**: `postDraftsForVisit` و`cancel` ما زالا يستخدمان الحساب اليدوي؛ تحويلهما إلى `recalculateInvoiceBalance` ضمن T007.
  - **التحقق**: `npm test` ✅ PASS، واختبار مباشر على `van_sales_013_test` بفاتورة 1425 (سطران + سطر بونص) ومسودة مرتجع:
    - إنشاء متعدد السطور (2 + 1) مع سطر qty=0: تم تجاهل الصفري، `grand_total=285.0000`, `tax_total=35.0000`، وunit_price/line_total/tax_total/stock_qty من `invoice_items` ✅
    - تحديث الفاتورة مركزيًا: `returned=285.0000`, `remaining=1140.0000`, `payment_status=partial` ✅
    - رفض التكرار، الطلب الصفري فقط، وتجاوز المتاح دون أي تغيير على الفاتورة/السطور ✅
    - `updateInVisit` (مسودة → سطور جديدة 3 مع qty=0 لسطر آخر): `grandTotal=342.0000`, `returned=342.0000`, `remaining=1083.0000`، ورفض التكرار/التجاوز مع rollback كامل ✅
    - تم تنظيف بيانات الاختبار من قاعدة الاختبار بعد الفحص.

- **T007 (2026-12-23)**: تم تحديث `models/invoiceReturnModel.js`:
  - `postDraftsForVisit`: أُزيل الحساب/التحديث اليدوي لـ `invoices.returned_amount/remaining_amount/payment_status` واستُبدل بـ `invoiceModel.recalculateInvoiceBalance(conn, ret.invoice_id)` بعد ترحيل السطر إلى `active` داخل نفس الـ transaction؛ فأصبحت المسودة محسوبة مركزيًا مرة واحدة ولا يوجد حساب مزدوج في `draft → active`.
  - تقسيم قيد المرتجع الآجل: `receivableCredit = min(المتبقي قبل هذا المرتجع، grand_total)` و`customerCredit = grand_total − receivableCredit`، حيث المتبقي قبل المرتجع = `grand_total − paid_amount − مجموع المرتجعات النشطة السابقة` (باستثناء المرتجع الجاري) بدل الاعتماد على `invoices.remaining_amount` بعد إدخال المسودات في الحساب المركزي؛ فيُقيَّد الجزء المستحق على `1103` والزائد كرصيد دائن للعميل على `2104`، ويُخصم كامل قيمة المرتجع من `customers.balance`.
  - منع إعادة ترحيل القيد لنفس المرتجع: فحص القيود السابقة `return%` ورفض وجود قيد `posted`، مع توليد `event_type` متسلسل (`return` ثم `return_r2`...) عند إعادة ترحيل مرتجع عُدِّل بعد عكس قيده.
  - `updateInVisit` (فرع المرتجع النشط): عكس المخزون/الخزنة/رصيد العميل/القيد المحاسبي بالاتجاه الصحيح (إضافة مبلغ المرتجع الآجل إلى رصيد العميل وإعادة الكاش إلى خزنة المندوب)، ثم إعادة الترحيل عبر `postDraftsForVisit` واستدعاء `recalculateInvoiceBalance` داخل نفس الـ transaction؛ فشل التحقق بعد العكس يُرجِع كل شيء بـ rollback.
  - `cancel`: يستدعي `recalculateInvoiceBalance` بعد تحويل الحالة إلى `cancelled`، ويعكس المخزون (`out`) وقيد المرتجع (قيد عكسي `journal_entry_reversal`) ويعيد الكاش إلى الخزنة (`toTreasuryId`) أو مبلغ المرتجع الآجل إلى رصيد العميل. أُصلح تحديث الإلغاء ليقتصر على `status='cancelled'` بعد أن كان يستخدم أعمدة غير موجودة في `invoice_returns` (`cancelled_at`/`cancelled_by`/`cancellation_reason`) دون أي تعديل schema.
  - **التحقق**: `npm test` ✅ PASS و`node --check models/invoiceReturnModel.js` ✅، واختبار تكامل مباشر على `van_sales_013_test` ثم تنظيف كل البيانات المؤقتة:
    - فاتورة آجل 1140 (ضريبة 140) بمرتجع مسودة 570 (سطران): المسودة تحدّث الفاتورة مركزيًا `returned=570/remaining=570/partial` دون تأثير مخزون/عميل/قيد؛ الترحيل يجعلها `active` بقيد متوازن (`4102` مدين 500، `2102` مدين 70، `1103` دائن 570، `1105` مدين 300، `5101` دائن 300) ومخزون +1/+2 ورصيد العميل 1140→570، وإعادة الترحيل لا تكرر أي أثر.
    - إلغاء المرتجع النشط: الفاتورة تعود `returned=0/remaining=1140/unpaid`، المخزون والعميل يعودان، والقيد الأصلي `reversed` مع قيد عكسي متوازن، والإلغاء المتكرر idempotent.
    - فاتورة آجل 500 مدفوع 300 ومتبقي 200 + مرتجع 400: القيد `1103` دائن 200 و`2104` دائن 200 (رصيد دائن للعميل) والعميل 200→−200؛ تعديل المرتجع النشط إلى 200 يستبدل الأثر (`returned=200/remaining=0/paid`, العميل 0, المخزون 2، قيد جديد `return_r2`)، وتعديل فاشل (qty=6 > المتاح 5) يرجِع الحالة النشطة كما كانت بـ rollback، ثم الإلغاء يعيد `remaining=200/partial` والعميل 200 والمخزون 0.
    - فاتورة كاش 228 + مرتجع 114: الترحيل يرد من خزنة المندوب (1000→886) بحركة `sale_return_cash` وقيد متوازن (`1109` دائن 114)؛ تعديل نشط إلى 228 يعكس ثم يعيد الخصم (الخزنة 772، المخزون 2)؛ الإلغاء يعيد الخزنة 1000 والمخزون 0؛ فشل الترحيل بسبب رصيد خزنة غير كافٍ (50) يبقي المرتجع مسودة ولا يترك أي حركة مخزون/خزنة/قيد.
  - **ملاحظة سابقة (خارج نطاق الميزة)**: القيمتان `sale_return_cancel` غير مدرجتين في enum لجدولي `warehouse_transactions` و`treasury_transactions` في `database/schema.sql`؛ تم الإبقاء على السلوك/القيم المطلوبة في المهمة دون تغيير الـ schema التزامًا بقيد «لا تغييرات schema».

- **T008 (2026-12-23)**: تم تحديث `controllers/visitsApiController.js`:
  - `createReturn` و`updateReturn` يمرران `items` (تحويل `invoice_item_id`/`qty` إلى `itemIds`/`qtys`) ويتحققان من أنها مصفوفة، ويعيدان الشكل الدقيق `{ returnId, returnNo, grandTotal, status }` بعد إزالة علم `replay`؛ الاستجابة `201` للإنشاء الجديد و`200` عند إعادة تشغيل نفس `client_uuid` مع نفس المعرّفات.
  - `error()` يربط أخطاء النطاق/الملكية بـ`403 FORBIDDEN`، والأخطاء غير الموجودة بـ`404 NOT_FOUND`، وأخطاء الطلب العربية بـ`400 REQUEST_INVALID`، والأخطاء الداخلية/قاعدة البيانات بـ`500 INTERNAL_ERROR`.
  - **التحقق**: `node --check` على الـ controller/model و`npm test` ✅ PASS، واختبار تكامل مباشر على `van_sales_013_test`: إنشاء 201 ثم إعادة تشغيل `client_uuid` 200 بنفس المعرفات دون تكرار، رفض طلب مكرر/صفري بـ400، فاتورة غير موجودة 404، وتعديل يرجع 200 بالإجمالي الصحيح؛ ثم تم تنظيف بيانات الاختبار.

- **T009 (2026-12-23)**: تم تحديث `services/invoiceReturnService.js` و`controllers/invoiceReturnsController.js`:
  - `formData(scope, ...)` يقبل نطاق `own`/`team`/`all` (`null` = all) ويقصر قائمة الفواتير النشطة والزيارات المفتوحة على `allowedRepIds`، ويتحقق من أن الفاتورة المختارة داخل النطاق قبل إرجاع سطورها، ويحافظ على `selectedVisitId` من الرابط أو `invoice.visit_id` إن كانت الزيارة مفتوحة.
  - `newForm`/`editForm` يفرضان صلاحية `invoice_return.create`/`invoice_return.update` ونطاقها على السيرفر ويمرران النطاق إلى `formData` مع `docItems` لسطور المرتجع الحالية.
  - `create` يتحقق من وجود الفاتورة وصلاحية النطاق عليها قبل استدعاء `createDraft`، ويمرر `invoice_item_id`/`qty` كما هي للـ model؛ وعند الفشل يعرض flash عربيًا ويعيد التوجيه إلى `/invoice-returns/new` مع الحفاظ على `invoice_id` و`visit_id`.
  - `update` يتحقق من الملكية/النطاق وحالة المرتجع، ويستخدم `visit_id` من الطلب أو يعود إلى `detail.visit_id` عند غيابه، ويعيد التوجيه إلى صفحة التعديل مع flash عربي عند الفشل.
  - `cancel` يفرض نطاق `invoice_return.create` على المرتجع قبل الإلغاء، ويعرض flash عربيًا للنجاح/الفشل.
  - **التحقق**: `node --check` ✅ و`npm test` ✅ PASS، واختبار تكامل EJS على `van_sales_013_test`: نطاق `own`/`team`/`all` في `formData` واستبعاد فواتير مندوب آخر، إنشاء متعدد السطور مع تجاهل سطر صفري وتحديث الفاتورة مركزيًا، فشل كمية زائدة مع rollback كامل وflash عربي وإعادة توجيه تحفظ الفاتورة/الزيارة، رفض النطاق بدون إنشاء، `editForm` يعيد `docItems` و`items`، تعديل مسودة، فشل تعديل مع rollback، وإلغاء مسودة مع رجوع أثر الفاتورة، ورفض إلغاء خارج النطاق؛ ثم تم تنظيف بيانات الاختبار واستعادة `document_sequences`.

- **T010 (2026-12-23)**: تم تحديث `frontend/src/pages/VisitDetail.vue`:
  - استُبدل نموذج المرتجع أحادي السطر بجدول لكل أصناف الفاتورة المختارة (`returnRows`) بأعمدة: الصنف (مع شارة بونص)، الكمية المباعة، مرتجع سابقًا، المتاح للإرجاع، كمية المرتجع، سعر الوحدة، إجمالي السطر، مع تمرير أفقي RTL للهاتف.
  - `returnableLines` تُستخدم لحساب المتاح؛ وعند التعديل تُضاف كمية المرتجع الحالي مرة أخرى إلى المتاح وتُطرح من «مرتجع سابقًا»، وتُعبَّأ الكميات الحالية في `returnForm.quantities`.
  - `saveReturn` يجمع السطور ذات كمية > 0 فقط ويرسل `items: [{ invoice_item_id, qty }]` إلى `POST/PUT /visits/:id/returns`، ويتحقق محليًا من السالب/تجاوز المتاح/عدم وجود أي سطر موجب برسائل عربية، ويعرض إجمالي المرتجع التقريبي قبل الضريبة.
  - **التحقق**: `npm run app:build` ✅ PASS (276 modules، بدون أخطاء بناء) و`npm test` ✅ PASS.

- **T011 (2026-12-23)**: تم تحديث `views/invoice_returns/new.ejs` و`views/invoice_returns/edit.ejs`:
  - جدول الأصناف الكامل: الصنف (مع شارة «بونص»)، الكمية المباعة، مرتجع سابقًا، المتاح للإرجاع، سعر الوحدة، كمية المرتجع، إجمالي السطر، مع تعطيل الصنف عند المتاح = 0.
  - في `edit.ejs` تُطرح كمية المرتجع الحالي من `returned_qty` لحساب «مرتجع سابقًا» والمتاح، وتُعبَّأ الكميات الحالية من `docItems`، وأُزيل حقل `visit_id` المخفي المكرر مع القائمة.
  - الجافاسكريبت تحسب إجمالي السطر وإجمالي المرتجع، وتمنع الحفظ عند وجود كمية سالبة أو أكبر من المتاح أو كل الكميات صفرًا برسائل عربية («يجب إدخال كمية لسطر واحد على الأقل»)، مع `novalidate` لتظهر الرسائل العربية بدل رسائل المتصفح، وإرسال `invoice_item_id[]`/`qty[]` كما هي.
  - **التحقق**: فحص القوالب عبر بناء التطبيق و`npm test` ✅ PASS؛ التحقق النهائي من العرض عبر `check-pages.js` ضمن T022.
