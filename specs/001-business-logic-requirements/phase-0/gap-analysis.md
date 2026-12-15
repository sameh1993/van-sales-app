# حصر تنفيذ المتطلبات `FR-001..FR-047`

**التاريخ:** 2026-12-09
**المرجع:** `specs/001-business-logic-requirements/spec.md` + `PROJECT_CONTEXT.md` 1.5–1.11
**الرموز:** ✅ منفّذ — 🟡 جزئي — ❌ غير منفّذ

---

## الملخص

| الحالة | العدد | النسبة |
|---|---:|---:|
| ✅ منفّذ | 34 | 72% |
| 🟡 جزئي | 11 | 23% |
| ❌ غير منفّذ | 2 | 4% |
| **الإجمالي** | **47** | **100%** |

> «منفّذ» هنا يعني أن السلوك موجود ومُختبر على قاعدة الاختبار، وليس أن البنية في الإنتاج مطبقة. انحراف الإنتاج موثق في [environment.md](./environment.md).

---

## القواعد العامة

| المتطلب | الحالة | الدليل | الفجوة / الملاحظة | المرحلة |
|---|---|---|---|---|
| **FR-001** الأدوار وفصل الدخول عن التنفيذ | 🟡 | `permissions/roles/role_permissions/user_roles`، middleware `can/canAny`، حماية معظم المسارات | نطاق `team` غير مطبق في شاشات EJS للفوركاست والتقارير؛ بعض العمليات ما زالت تفحص `user.role` داخل الكنترولر؛ الإنتاج ينقصه صلاحية `rep_stocktake.submit` الجديدة | 2 |
| **FR-002** رقم تسلسلي فريد لكل مستند | 🟡 | `documentSequenceModel` للفوركاست/الصرف/التحويل/الفاتورة/المرتجع/الزيارة/التوريد | إذن الإضافة والمرتجع المخزني ما زالا «آخر رقم + 1» (`receiptVoucherModel`, `returnService`) → خطر تكرار عند التزامن | 1/4 |
| **FR-003** تسجيل حركة البضاعة في المستند + الرصيد + السجل | ✅ | `stockModel.applyMove` يحدّث الاثنين داخل transaction؛ فحص baseline: 0 فرق | — | — |
| **FR-004** تسجيل حركة النقد في المستند + الرصيد + السجل | ✅ | `treasuryModel.applyTransaction`؛ فحص baseline: 0 فرق | — | — |
| **FR-005** العملية المركبة وحدة واحدة | ✅ | `pool.getConnection` + `beginTransaction/commit/rollback` في الفاتورة والمرتجع والتحويل والصرف والإضافة والتسوية والتوريد | — | — |
| **FR-006** منع الحذف النهائي والتصحيح بالعكس | 🟡 | لا حذف للفواتير/القيود؛ القيود المرحلة غير قابلة للتعديل | لا يوجد workflow لإلغاء فاتورة/مرتجع/قيد بعكس مرتبط؛ `genericRepository` يحذف بيانات رئيسية (أصناف/عملاء/موردين) | 8 |
| **FR-007** التتبع إلى المصدر والمستخدم والوقت | 🟡 | `created_by/created_at` في معظم المستندات، `approved_by/closed_by` في البعض، `journal_entries.source_type/source_id` | `issue_vouchers` بلا `created_by` (فقط `issued_by`)، `forecasts` بلا `created_by`، ولا يوجد حقل «من ألغى» | 8 |
| **FR-008** دقة 4 خانات وحساب السيرفر | 🟡 | `DECIMAL(18,4)` في المحاسبة والفواتير، `lib/money` بحساب نصي/BigInt | جداول قديمة `DECIMAL(12,2)` و`DECIMAL(14,2)`؛ الإنتاج به 4 أعمدة مختلفة النوع؛ بعض الواجهات تعرض خانة أو خانتين | 1 |
| **FR-009** عربية وRTL ورسائل واضحة | ✅ | `dir="rtl"` في EJS/login/Vue و`/app/index.html`؛ الرسائل عربية | — | — |
| **FR-010** المندوب يرى بياناته وعملاءه فقط | ✅ | `customerModel.findActiveById/ForSale` تقيّد `default_rep_id`؛ الفواتير والزيارات والتوريد تُفلتر بـ `repId`؛ التقارير ممنوعة عن المندوب | يحتاج اختبار مستخدم ثانٍ للتأكد من كل المسارات | 1 |

---

## وحدة المبيعات

| المتطلب | الحالة | الدليل | الفجوة / الملاحظة | المرحلة |
|---|---|---|---|---|
| **FR-011** فوركاست واحد لكل مندوب يوميًا | ✅ | `forecastService.create` يستخدم `lockRep` + `findByRepAndDate` | — | — |
| **FR-012** اعتماد/رفض الفوركاست وتسجيل المعتمد | ✅ | `forecastService.approve/reject`، `approved_by/approved_at`، الصلاحية `forecast.approve` | الاعتماد حاليًا يظهر للمشرف/الأدمن، والتصميم 1.9 يقول المشرف | — |
| **FR-013** توليد إذن صرف Draft وتحويل الفوركاست | ✅ | `approve` ينشئ `issue_vouchers` draft ويحدّث الفوركاست إلى `converted` | — | — |
| **FR-014** فاقد البيع وترحيله للفوركاست التالي | ✅ | `forecastModel.lostSales/carriedShortfalls` + `carried_qty` في الإنشاء | يحتاج اختبار سيناريو رفض + صرف جزئي | 1 |
| **FR-015** فاتورة من مخزن المندوب فقط وبحد الرصيد | ✅ | `prepareInvoice` يقفل/يقرأ رصيد المخزن ويتحقق من الكمية + البونص | — | — |
| **FR-016** السعر من شريحة العميل وتثبيته | ✅ | `pricingModel.resolvePriceListId/resolvePrices`، `invoice_items.unit_price` snapshot | — | — |
| **FR-017** توجيه الكاش للخزنة والآجل لرصيد العميل | ✅ | `invoiceModel.create` → `treasuryModel.applyTransaction` أو `customerModel.addBalance` | — | — |
| **FR-018** الخصم تخفيض إيراد وتوزيعه على البنود | ✅ | `pricingModel.allocateDiscount` + قيد `4110` contra-revenue | — | — |
| **FR-019** عرض ترويجي واحد أفضل للعميل | ✅ | `pricingModel.resolvePromotion` (`percent_invoice` / `quantity_offer`) | — | — |
| **FR-020** البونص سطر مستقل بسعر صفر | ✅ | `insertBonusItem` + `is_bonus=1` + COGS + خصم المخزون | — | — |
| **FR-021** فتح زيارة وإعادة استخدام المفتوحة | ✅ | `visitModel.ensureOpenVisit` | — | — |
| **FR-022** التحقق من ملكية الزيارة والعميل والحالة | ✅ | `prepareInvoice` و`invoiceReturnService.create` | — | — |
| **FR-023** مرتجع عميل مستقل مرتبط بالفاتورة والزيارة | ✅ | `invoice_returns` + `visit_id` + `invoice_id` | — | — |
| **FR-024** سعر المرتجع من صافي سطر الفاتورة | ✅ | `money.div(line_total, qty)` داخل `invoiceReturnService` | — | — |
| **FR-025** منع تجاوز الكمية المرتجعة | ✅ | `itemsWithReturned` + فحص `remaining` | — | — |
| **FR-026** إرجاع الكاش/خصم الآجل وإعادة البضاعة | ✅ | `sale_return_cash` + `customerModel.subtractBalance` + `sale_return` stock | لا يوجد قيد محاسبي للمرتجع (انظر فجوات 002) | — |
| **FR-027** منع إلغاء زيارة فيها حركة ومنع الإضافة لزيارة مغلقة | ✅ | `visitModel.cancel/close` + `findForUpdate` | — | — |

---

## وحدة المخازن

| المتطلب | الحالة | الدليل | الفجوة / الملاحظة | المرحلة |
|---|---|---|---|---|
| **FR-028** مخزن رئيسي + مخزن لكل مندوب | ✅ | `userModel.createRepAssets` ينشئ المخزن والخزنة مع المستخدم | — | — |
| **FR-029** اعتماد إذن الصرف ينقل البضاعة | ✅ | `issueService.issue` يخصم/يضيف ويسجل حركتين ويحدّث الحالة | — | — |
| **FR-030** التحويل بين مخزنين مختلفين | ✅ | `transferService.create` يرفض نفس المخزن، و`stock.applyMove` يرفض الكمية غير المتاحة | — | — |
| **FR-031** إذن الإضافة من مورد فقط | ✅ | `receiptVoucherModel.create` + `stockModel.addIn` + تحديث `avg_cost` | لا يوجد قيد محاسبي للشراء (انظر فجوات 002) | — |
| **FR-032** ثلاثة أنواع مرتجع وتوجيهها | 🟡 | `RETURN_TYPES` + `disposition` + `created_by/created_at` | `production_defect` لا يخصم من رصيد المورد ولا يسجل تكلفة/قيد؛ لا يوجد اعتماد منفصل | 1/4 |
| **FR-033** منع الرصيد السالب في كل المسارات | 🟡 | `stock.applyMove` يمنع السالب في البيع/الصرف/التحويل/التسوية | `returnService` يستخدم `takeOutUnchecked` → يمكن أن يجعل الرصيد سالبًا | 1 |
| **FR-034** تطابق الرصيد مع السجل ودعم الفترات | 🟡 | baseline: 0 فرق بين `warehouse_current_stock` ومجموع `warehouse_transactions` | `warehouse_balance_snapshots` موجود ولكن لا أحد يملأه؛ تقرير `warehouse_ledger` يعرض الحركات فقط بلا رصيد افتتاحي/ختامي | 4/7 |
| **FR-035** التسوية تعرض الدفتري والفعلي وتوثق الفرق | ✅ | `settlementModel.custody` + `insertItem` + `settlement_adjustment` + `notes` | — | — |

---

## وحدة المالي

| المتطلب | الحالة | الدليل | الفجوة / الملاحظة | المرحلة |
|---|---|---|---|---|
| **FR-036** خزنة رئيسية + خزنة لكل مندوب | ✅ | seed + `userModel.createRepAssets` | — | — |
| **FR-037** رصيد مستمر وتوريد جزئي ومنع تجاوز الرصيد | ✅ | `treasuryModel.applyTransaction` + `cashRemittanceService.create` | — | — |
| **FR-038** التوريد يبقى معلّقًا ولا يحرك الأرصدة إلا عند التأكيد | ❌ | الكود الحالي يحرّك الرصيدين عند `create`، و`confirm` يغيّر الحالة فقط | يخالف المواصفة صراحةً؛ يجب نقل `applyTransaction` إلى `confirm` مع قفل الإذن | 3 |
| **FR-039** رفض التأكيد المزدوج وتأكيد المنشئ لنفسه | ✅ | `cashRemittanceService.confirm` يفحص `status` و`created_by` | — | — |
| **FR-040** تسجيل فرق التسوية كزيادة/نقص في الخزنة | ✅ | `settlementService` → `treasury.applyTransaction` بنوع `settlement_variance` | لا يوجد قيد محاسبي للفرق (انظر فجوات 002) | — |
| **FR-041** إقفال يومي للخزنة مع إعادة فتح بصلاحية | 🟡 | `treasuryModel.closeDaily` + `treasury_daily_closings` | لا توجد دالة/مسار لإعادة الفتح؛ `status='reopened'` غير مستخدم | 3 |
| **FR-042** التقارير المالية من حركات الخزائن | ❌ | `reportModel` يقرأ `invoices.grand_total` و`customers.balance` و`treasuries.balance` | لا يقرأ `journal_lines` ولا `treasury_transactions` كمصدر وحيد | 7 |
| **FR-043** أنواع حركة الخزنة وربطها بالمستند | 🟡 | ENUM يشمل `opening/sale_cash/sale_return_cash/collection/remittance/expense/settlement_variance/adjustment` وكل حركة لها `reference_table/id` | لا توجد عمليات `collection` أو `expense` أو `adjustment` كاملة | 3/6 |

---

## الرقابة والتقارير

| المتطلب | الحالة | الدليل | الفجوة / الملاحظة | المرحلة |
|---|---|---|---|---|
| **FR-044** تقارير المبيعات والمخزون والخزائن | ✅ | `reportModel` + `/reports` (15 تقريرًا) + `check-pages` 55/0 | — | — |
| **FR-045** قصر التقارير على الأدوار المخولة ومنع المندوب | ✅ | `report.view` وفحص `check-pages`/`smoke-test-15` | — | — |
| **FR-046** قصر التسعير على الأدمن والمدير المالي | ✅ | `routes/pricing.js` + `price.manage` + `smoke-test-16` | العروض للأدمن فقط كما هو مطلوب | — |
| **FR-047** اتساق التقارير مع المستندات والسجلات | 🟡 | معظم التقارير من المستندات مباشرة | بعضها من أرصدة محفوظة (`customers.balance`, `treasuries.balance`) وليس من الحركات/القيود | 7 |

---

## فجوات 002 المحاسبية (إضافية على FR)

هذه ليست ضمن `FR-001..FR-047` مباشرة، لكنها تمنع اعتبار «نواة المحاسبة» جاهزة:

| البند | الحالة | التفاصيل |
|---|---|---|
| دليل الحسابات والفترات والإعدادات | 🟡 | موجودة في test/staging، **غائبة تمامًا من الإنتاج** (`accounts=0`, `fiscal_years=0`, `periods=0`, `settings=0`) |
| ترحيل قيد فاتورة البيع | ✅ | `invoiceModel.create` يبني قيدًا متوازنًا مع الخصم والضريبة وCOGS، ويمنع التكرار بنفس المصدر |
| ترحيل مرتجع العميل | ❌ | `invoiceReturnService` لا ينشئ قيدًا محاسبيًا |
| ترحيل الشراء/إذن الإضافة | ❌ | `receiptVoucherModel.create` يحدّث المخزون والمورد بلا قيد |
| ترحيل إذن الصرف والتحويل | ❌ | `issueService` و`transferService` يحركان المخزون بلا قيد |
| ترحيل التسوية والتوريد النقدي | ❌ | حركات خزنة/مخزون بلا قيد |
| عكس/إلغاء القيود | ❌ | لا توجد دالة `reverseEntry` ولا ربط `reversed_entry_id` |
| ضريبة القيمة المضافة | ❌ | `tax_total` مثبت `0.0000`؛ لا إعدادات معدل/سريان |
| لقطة تكلفة الفواتير القديمة | ❌ | 18 سطرًا في الإنتاج بلا `unit_cost`؛ لا يمكن حساب COGS تاريخي موثوق |
| تقييم المخزون | 🟡 | staging: 6 أصناف `avg_cost=0` → تقييم بـ`purchase_price`؛ الإنتاج بلا عمود `avg_cost` أصلًا |
| القيد الافتتاحي | ❌ | `post-opening-balances.js` مسودة تستثني الموردين وتستخدم أول فترة لا تاريخ القطع |

---

## الخلاصة التنفيذية

- **ما يمكن الاعتماد عليه الآن:** دورة البيع القياسية (فاتورة/مرتجع/زيارة) والمخزون والخزائن والتوريد النقدي والتقارير التشغيلية على قاعدة الاختبار.
- **ما لا يمكن الاعتماد عليه ماليًا:** قوائم مالية من القيود، تقييم مخزون موثوق، أرصدة افتتاحية، ضرائب، وإلغاء/عكس المستندات.
- **أول ما يجب إصلاحه:** وحدة القياس (D1)، ثم `FR-038` (التوريد)، ثم `FR-033` (الرصيد السالب في المرتجع)، ثم نطاق `team` (FR-001).
