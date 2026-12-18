# Phase 0 Research: إغلاق فجوات الحسابات والخزائن والتقارير

**Branch**: `010-accounting-gaps-closure` | **Date**: 2026-12-17

كل البنود أدناه حُسمت بالرجوع إلى الكود الحالي (`database/schema.sql`، migrations، `accountingModel/reportModel/treasuryModel/settlementModel/cashRemittanceModel`) وبالرجوع إلى spec/constitution. لا توجد بنود NEEDS CLARIFICATION مفتوحة.

## R-001 خريطة الحسابات (موجودة/مطلوبة)

- **Decision**: إعادة استخدام الحسابات الموجودة في `2026-12-08_accounting_core.js` وعدم إنشاء حسابات مكررة.
- **الموجود**: `1101` صندوق رئيسي، `1103` عملاء (party=customer)، `1104` مخزون رئيسي، `1105` مخزون عهدة، `1109` خزائن مناديب (party=rep_treasury)، `2101` موردون (party=supplier)، `2104` سلف عملاء (party=customer)، `2201` ضريبة مخرجات، `2202` ضريبة مدخلات، `4101` مبيعات، `4102` مردودات مبيعات (contra)، `4110` خصم مسموح به (contra)، `4202` إيرادات أخرى، `5101` COGS، `5102` عجز مخزون، `5103` زيادة مخزون/مصروفات، `5104` مصروفات تشغيل، `5110` تسوية جرد، `5111` عجز نقدي، `5112` زيادة نقدية، `5113` فرق توريد، `5114` فروق تسوية.
- **Rationale**: الدستور + accounting skill يمنعان ازدواج الحسابات؛ الحسابات المطلوبة للفجوات موجودة.
- **Alternatives**: إضافة حساب مصروفات تفصيلي لكل نوع — مرفوض الآن (يفاقم التعقيد)؛ يُستخدم `5104` مع وصف/تصنيف على المستند.

## R-002 الترحيل المرجعي (source_type / event_type)

- **Decision**: توحيد مفاتيح المصدر/idempotency لكل مستند جديد:
  - رصيد افتتاحي: `source_type='opening_balance'`, `source_id=opening_balance_id`, `event_type='opening'` (قيد واحد مجمّع أو لكل سطر؟ → قيد واحد مجمّع متوازن لكل عملية اعتماد افتتاحية، مع `source_id` ثابت = 1 لسجل إعداد الافتتاحية؛ idempotency عبر unique على سجل الافتتاحية + فحص existing entry).
  - سند قبض عميل: `customer_receipt_voucher` / `receipt`.
  - سند قبض سلفة عميل: `customer_advance_voucher` / `advance`.
  - سند صرف عام: `cash_payment_voucher` / `expense`.
  - إيراد آخر: `other_income_voucher` / `other_income`.
  - سداد مورد: `supplier_payment` / `supplier_payment`.
  - تحويل خزينة: `treasury_transfer` / `transfer` (قيد اختياري؛ الافتراضي بدون قيد مالي لأن الحساب المالي صندوق واحد — انظر R-003).
  - قيد يدوي: `manual_journal` / `manual`.
- **Rationale**: `accountingModel.postEntry` يفرض idempotency على `source_type+source_id+event_type` داخل transaction.
- **Alternatives**: source_type عام واحد — مرفوض (يكسر التتبع والعكس).

## R-003 نموذج الخزائن والتحويل بينها

- **Decision**: الحفاظ على النموذج الحالي: حساب نقدية موحّد في دفتر الأستاذ (`1101` رئيسية، `1109` عهدة مندوب/خزنة مندوب بطرف `rep_treasury`) بينما الجداول التشغيلية `treasuries`/`treasury_transactions` تتبع الرصيد التشغيلي لكل خزنة. تحويل بين خزنتين = حركة تشغيلية ذرية (`treasury_transactions` + تحديث رصيد الخزنتين) **بدون قيد GL** عندما تكون الخزنتان ضمن نفس الحساب المالي (1101↔1101 أو نفس الطبيعة التشغيلية)، ومع قيد GL فقط عندما يعبر التحويل حسابًا ماليًا مختلفًا (نادر؛ غير مطلوب الآن). التحويل الحالي (cash_remittance من مندوب لرئيسية) يُرحّل GL لأنه يعبر 1109→1101.
- **Rationale**: تحويل رئيسية↔رئيسية فرعية/نقاط نقدية لا يغير إجمالي النقد في GL؛ إنشاء قيد متوازن داخل نفس الحساب بلا معنى محاسبي. الرصيد التشغيلي يجب أن يبقى صحيحًا.
- **Alternatives**: قيد GL لكل تحويل — مرفوض لأنه يخلق سطور مدينة/دائنة على نفس الحساب دون أثر؛ كما يربك التقارير. (يُوثّق في العقد.)

## R-004 الإقفال اليومي الشامل

- **Decision**: لا جدول `daily_close` موحّد جديد يملك القفل؛ الإقفال = سجلات `treasury_daily_closings` لكل خزنة/تاريخ (موجود). اللوحة الشاملة = استعلام تجميعي (model read) يعرض لكل خزنة: رصيد دفتر، مجموع حركات اليوم، رصيد متوقع، حالة الإقفال، ومرجع التسوية للمندوب.
- **خزنة المندوب**: `treasuryModel.closeDaily` الحالي يحسب collected/paid_out من `treasury_transactions` ويُنشئ سجل إقفال. حسب spec: لا إدخال نقد فعلي ولا قيد فرق جديد؛ الاعتماد مشروط بتسوية يومية معتمدة لنفس التاريخ. لذلك نضيف تحقق "settlement approved exists for rep/date" قبل اعتماد إقفال خزنة مندوب، ونعرض actual/variance من settlement للقراءة فقط. لا ننشئ variance journal من شاشة الإقفال.
- **الخزينة الرئيسية/نقدية عامة**: يُدخل `actual_cash` ويُحسب الفرق؛ إذا فرق ≠ 0 يُرحّل قيد تسوية عبر `accountingModel.postEntry` إلى `5111/5112` مقابل `1101` (أو حساب الخزنة) بمصدر `treasury_daily_closing` + idempotency.
- **Rationale**: يحقق FR-024..029 دون ازدواج مع settlementModel (الذي يرحّل 5111/5112/5114/5110 بالفعل).
- **Alternatives**: دمج settlement داخل الإقفال — مرفوض صراحة بالـ spec.

## R-005 طلب اعتماد سداد المورد

- **Decision**: جدول `supplier_payment_requests` بحالات `draft|pending_approval|approved|rejected|executed|cancelled` + جدول/أعمدة تنفيذ تربط بسند الصرف/الحركة. الاعتماد يتحقق من `user_supplier_approval_limit` (DECIMAL 18,4) على المستخدم/ملف صلاحية؛ غياب/صفر = رفض. التنفيذ ينشئ سند صرف/حركة خزينة + قيد `Dr 2101 / Cr 1101` + تحديث رصيد مورد ضمن transaction واحدة.
- **Rationale**: FR-016..021.
- **Alternatives**: تنفيذ مباشر بدون طلب — مرفوض (متطلب المستخدم).

## R-006 سندات القبض/الصرف/المصروف/إيراد آخر

- **Decision**: نماذج منفصلة بوضوح (جداول مستقلة) لتجنب overload على treasury_transactions:
  - `cash_receipts` (type: customer_receipt|advance|other_income) + ترحيل حسب النوع.
  - `cash_expenses` (expense) مع `expense_category` نصية/مرجعية بسيطة.
  - كل سند له `status` (`draft` غير مرحّل/`posted`/`cancelled` مع reversing) و`journal_entry_id` و`client_uuid`/idempotency key.
- **Rationale**: الفصل يسهل التقارير والمراجعة ومنع خلط الصلاحيات.
- **Alternatives**: جدول وثيقة واحد عام — مرفوض (يضعف القيود النوعية).

## R-007 القيد اليدوي المحظور/المسموح

- **Decision**: قائمة حسابات محظورة للترحيل اليدوي = حسابات التحكم/التشغيل: `1101,1103,1104,1105,1109,2101,2104,2201,2202,4101,4102,4110,5101` (الخزائن، العملاء، الموردون، سلف العملاء، المخزون، VAT، الإيراد/المرتجع/الخصم، COGS). السماح بالحسابات الأخرى leaf فقط. إضافة طبقة تحقق في model قبل `postEntry`.
- **Rationale**: FR-037/FR-038.
- **Alternatives**: حظر حسب نوع الحساب فقط — مرفوض (غير كافٍ).

## R-008 دليل الحسابات

- **Decision**: إعادة استخدام جدول `accounts` الحالي. واجهة CRUD مقيدة: إنشاء حساب leaf تحت أب موجود؛ تعديل الاسم/التفعيل؛ منع حذف/تغيير كود لحساب له حركات أو أبناء؛ منع جعل أب postable عند وجود أبناء.
- **Rationale**: FR-039..041؛ الجدول موجود.

## R-009 الفترات المحاسبية

- **Decision**: إعادة استخدام `fiscal_years`/`accounting_periods` الموجودة و`accountingModel.assertPeriodOpen/closePeriod`. إضافة واجهة إقفال/إعادة فتح مع صلاحية منفصلة وسبب + audit log. منع الإقفال عند وجود قيود draft (غير posted) إن وُجدت.
- **Rationale**: FR-042..043.

## R-010 التقارير من journal_lines

- **Decision**: كل تقارير الميزة الجديدة تُبنى على `journal_entries.status IN ('posted','reversed')` + `journal_lines`. 
  - كشف حساب طرف: تجميع `journal_lines` حسب `party_type/party_id` (+ account codes ذات الصلة) مع رصيد جاري.
  - أعمار ديون العملاء: من `invoices` المتبقية (`remaining_amount>0`, status active) مجمّعة حسب aging buckets على `invoice_date` (مطابق لافتراض spec) مع مطابقة إجماليها لمدين 1103/أرصدة العملاء المرحّلة.
  - COGS/مجمل/هامش: من حسابات 4101/4102/4110 (صافي إيراد) و5101 (COGS) للفترة.
  - قائمة دخل تفصيلية: تجميع حسب account_code ضمن نوع revenue/expense.
- **Rationale**: FR-053..055 وconstitution.
- **Alternatives**: قراءة invoices مباشرة للتقارير المالية — مرفوض.

## R-011 الأرصدة الافتتاحية

- **Decision**: جدول `opening_balance_batches` (أو سجل إعداد واحد) + سطور؛ قيد مجمّع متوازن واحد عند الاعتماد. يُمنع التنفيذ إذا وُجد أي `journal_entry` posted (أو أي قيد افتتاحي سابق). يتطلب صلاحية خاصة.
- **Rationale**: FR-001..004.
- **Alternatives**: قيود متعددة — مقبول تقنيًا لكن مجمّع أبسط للمنع/التدقيق.

## R-012 RBAC

- **Decision**: إضافة صلاحيات جديدة في migration RBAC/idempotent insert (نفس نمط `2026-12-09_rbac.js`): `opening_balance.manage`, `cash_receipt.create/view`, `cash_expense.create/view`, `supplier_payment.request/approve/execute/view`, `treasury_transfer.request/confirm/view`, `treasury.close`, `manual_journal.create/view`, `accounts.manage`, `period.close/reopen`, `customer.statement.view`, `supplier.statement.view`, `rep.statement.view`, `aging.view`. تعيينها للأدوار المناسبة لاحقًا عبر بيانات/إدارة (لا hardcode دور).
- **Rationale**: constitution III + FR-056.

## R-013 التوافق مع schema القائم

- **Decision**: لا تعديل/حذف أعمدة قائمة. إضافة جداول جديدة وأعمدة اختيارية فقط (مثل `users.supplier_payment_approval_limit`, `treasury_daily_closings.actual_cash_amount/variance_amount/variance_journal_entry_id/counting_notes/status` إن لزم) عبر `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` نمط MySQL الآمن في migration.
- **Rationale**: constitution + AGENTS DB rules.
