# Implementation Plan: إغلاق فجوات الحسابات والخزائن والتقارير

**Branch**: `010-accounting-gaps-closure` | **Date**: 2026-12-17 | **Spec**: `specs/010-accounting-gaps-closure/spec.md`
**Input**: Feature specification from `specs/010-accounting-gaps-closure/spec.md`

## Summary

إغلاق فجوات المحاسبة/الخزائن/التقارير المكتشفة في المراجعة: أرصدة افتتاحية مرة واحدة، سندات قبض/صرف/مصروفات/إيرادات أخرى مع ترحيل ذري، طلب اعتماد سداد مورد بحد اعتماد فردي لكل مستخدم، تحويل نقدي بين خزائن بطلب/تأكيد، إقفال يومي مستقل لكل خزنة مع لوحة شمولية للمراقبة (التسوية اليومية للمندوب تبقى مصدر فرق النقد)، قيد يدوي مقيد بالحسابات، دليل حسابات وفترات محاسبية، كشوف حساب طرفية وأعمار ديون، وتقارير COGS/مجمل/هامش/دخل تفصيلي — كلها من `journal_lines` المرحّلة وبنفس طبقات MVC الحالية.

النهج: ترحيل إضافي (additive migration) + امتداد `models/accountingModel.js` و`reportModel.js` و`treasuryModel.js` + نماذج/خدمات/Routes/Views جديدة بنفس نمط المشروع (EJS + Bootstrap RTL) + صلاحيات RBAC جديدة عبر migration + سكربت تحقق على قاعدة اختبار.

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS), Express 4  
**Primary Dependencies**: express, mysql2/promise, ejs, express-session, connect-flash, method-override, express-validator, bcryptjs, helmet (الموجودة في `package.json` — لا اعتماديات جديدة)  
**Storage**: MySQL/MariaDB (`mysql2` pool من `config/db.js`)، قيود/تقارير من `journal_entries`/`journal_lines`  
**Testing**: `npm test` = `node scripts/check-architecture.js` + سكربتات Node/SQL على قاعدة اختبار `van_sales_test_phase4` (لا إطار اختبار جديد)  
**Target Platform**: Windows dev / Linux server، متصفح RTL عربي (موبايل/ديسكتوب)  
**Project Type**: Web (Express SSR EJS back-office + Vue/Quasar sales tier تحت `/app` — هذه الميزة back-office فقط)  
**Performance Goals**: كشوف الحساب وأعمار الديون تستخدم فهارس `journal_lines(account_id,party_type,party_id)` و`journal_entries(status,entry_date)` و`invoices(customer_id,status,remaining_amount)`؛ تقارير حتى 12 شهرًا بدون N+1  
**Constraints**: كل SQL في `models/`؛ `services/` بدون SQL؛ معاملات ذرية؛ `DECIMAL(18,4)` كسلاسل في JS؛ لا حذف مالي؛ لا تعديل ترحيل؛ التحقق على قاعدة اختبار/منفذ بديل فقط  
**Scale/Scope**: ~10 شاشات/تقارير جديدة، ~8 جداول/امتدادات، ~25 صلاحية RBAC، ترحيل واحد تراكمي + تحديث `schema.sql` إضافة فقط

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|-----------|------|--------|
| I. MVC & SQL-only-in-models | كل SQL جديد في `models/`; routes/controllers/services بدون `.query`/SQL؛ معاملات `beginTransaction/commit/rollback/release` | PASS (بالتصميم) |
| II. Two-tier UI | كل الشاشات المالية/التقارير EJS + Bootstrap RTL؛ لا شاشات Vue/Quasar جديدة؛ لا تكرار منطق أعمال في الواجهة | PASS |
| III. Security by Default | صلاحية RBAC لكل عملية حساسة (إنشاء/اعتماد/إقفال/إعادة فتح/ترحيل يدوي)؛ scope داخل الاستعلام؛ audit log للتغييرات الحساسة | PASS |
| IV. Server-side validation | `express-validator` في `scripts/validators/` لكل نموذج؛ handler موحد؛ API/JSON (إن وُجد) يعيد `{error,errors}` | PASS |
| V. File/Dependency discipline | لا اعتماديات جديدة؛ ملفات جديدة بأسماء مبررة ضمن البنية القائمة؛ لا إعادة تسمية/حذف جداول | PASS |
| VI. Performance baselines | فهارس على أعمدة التصفية/الربط؛ `LIMIT/OFFSET` للقوائم؛ لا N+1؛ تقارير عبر تجميع SQL | PASS |
| VII. Verification | `npm test` + سكربت تحقق محاسبي على DB اختبار + فحص مسارات متأثرة على منفذ بديل؛ لا اختبار على DB إنتاج | PASS (عند التنفيذ) |
| VIII. RTL-first mobile | كل view جديد RTL عربي، responsive، رسائل عربية؛ التحقق قبل الإكمال | PASS (عند التنفيذ) |
| Accounting rules (AGENTS) | قيد مزدوج متوازن، DECIMAL(18,4) string، ترحيل ذري، منع تعديل/حذف مرحّل، leaf accounts، فترة مفتوحة، VAT منفصل، تقارير من journal_lines، idempotency، reversal فقط | PASS (بالتصميم) |

**Gate result (pre-research): PASS — لا مخالفات مبررة مطلوبة.**

## Project Structure

### Documentation (this feature)

```text
specs/010-accounting-gaps-closure/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes-ui.md
│   ├── accounting-posting.md
│   └── permissions.md
└── tasks.md             # (لاحقًا عبر /speckit.tasks — ليس الآن)
```

### Source Code (repository root)

```text
database/
├── schema.sql                                      # إضافة جداول/أعمدة جديدة فقط
└── migrations/
    └── 2026-12-17_accounting_gaps_closure.js       # ترحيل تراكمي idempotent

models/                                             # كل SQL هنا فقط
├── accountingModel.js                              # (امتداد: كشف حساب طرف/تحقق حسابات محظورة/party)
├── treasuryModel.js                                # (امتداد: تحويل/إقفال/actual_cash)
├── reportModel.js                                  # (امتداد: COGS/GP/margin/detailed P&L/aging/statements)
├── expenseModel.js                                 # NEW: سند صرف/مصروف
├── cashReceiptModel.js                             # NEW: سند قبض/إيراد آخر (اسم دقيق عند التنفيذ)
├── supplierPaymentModel.js                         # NEW: طلب/اعتماد/تنفيذ سداد مورد
├── treasuryTransferModel.js                        # NEW: تحويل بين خزائن
├── manualJournalModel.js                           # NEW: قيد يدوي
├── accountModel.js                                 # NEW: CRUD دليل الحسابات المقيد
├── periodModel.js                                  # NEW: فتح/إقفال فترة
└── openingBalanceModel.js                          # NEW: أرصدة افتتاحية

services/                                           # orchestration بدون SQL
├── expenseService.js                               # NEW
├── supplierPaymentService.js                       # NEW
├── treasuryTransferService.js                      # NEW
└── (امتداد خدمات قائمة عند الحاجة)

controllers/
├── expensesController.js                           # NEW
├── cashReceiptsController.js                       # NEW
├── supplierPaymentsController.js                   # NEW
├── treasuryTransfersController.js                  # NEW
├── manualJournalsController.js                     # NEW
├── accountsController.js                           # NEW
├── periodsController.js                            # NEW
├── openingBalancesController.js                    # NEW
├── treasuriesController.js                         # (امتداد إقفال/لوحة شمولية)
└── reportsController.js                            # (امتداد تقارير جديدة)

routes/
├── expenses.js, cash-receipts.js, supplier-payments.js
├── treasury-transfers.js, manual-journals.js
├── accounts.js, periods.js, opening-balances.js
├── treasuries.js                                   # (امتداد)
└── reports.js                                      # (امتداد)

scripts/validators/
├── expenseValidator.js ... accountValidator.js     # NEW (express-validator)

views/
├── expenses/, cash_receipts/, supplier_payments/
├── treasury_transfers/, manual_journals/
├── accounts/, periods/, opening_balances/
├── treasuries/ (توسعة view.ejs/شاشة إقفال شامل)
└── reports/ (أقسام/قوالب تقارير جديدة)

scripts/
└── verify-accounting-gaps.js                       # تحقق على DB اختبار (لا إطار اختبار)
```

**Structure Decision**: خيار Web أحادي (Express + EJS) داخل البنية الحالية للمشروع؛ لا backend/frontend منفصلين. الشاشات الجديدة Back-office EJS فقط. منطق مالي في models/services القائمة والجديدة مع SQL حصريًا في models.

## Complexity Tracking

> لا مخالفات دستورية تتطلب تبريرًا.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (لا يوجد) | — | — |

## Constitution Check (Post-Design)

- Phase 1 artifacts (research.md, data-model.md, contracts/, quickstart.md) reviewed against constitution: PASS.
- No violations introduced. No new dependencies. No Vue/Quasar screens. All financial writes designed as atomic transactions with SQL confined to models.
- Accounting invariants (double-entry, DECIMAL strings, immutability/reversal, period check, leaf accounts, VAT separation, journal_lines reporting, idempotency) explicit in contracts.
- Complexity Tracking remains empty.
