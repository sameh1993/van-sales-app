# Quickstart: تحقق قبول تطبيق المبيعات الميداني

هذا دليل تحقق مستقبلي للتنفيذ على قاعدة اختبار، وليس تعليمات لاستخدام قاعدة الإنتاج.

## Prerequisites

- Node.js 18+ وdependencies الموجودة بالمشروع.
- MariaDB/MySQL منفصل للاختبار عليه schema وseed والترحيلات المطلوبة.
- مستخدم اختبار مندوب ومشرف، ومخازن/خزن/عملاء/فواتير اختبار معروفة.
- لا تستخدم قاعدة الإنتاج أو جلسة المستخدم الحية للاختبار.

## Phase 0 Baseline

هذه حدود قبول أولية وليست نتائج قياس فعلية. لا يحتوي المستودع على قياس زمن استجابة للواجهة على أجهزة ميدانية؛ لا تعتبر ملفات فحص الـ schema/الأرصدة baseline للأداء.

| Area | Phase 0 baseline / acceptance target | How to record it |
|---|---|---|
| Dashboard response | Target: render the usable daily summary within 2 seconds on a representative mobile connection, as scoped in `plan.md`. | On staging, record device/browser, network profile, sample size, median and p95 from navigation start to usable dashboard. Repeat 10 cold and 10 warm loads. |
| Small-screen layout | Target viewport: 360 × 800 CSS pixels; verify RTL and no horizontal page overflow on core field screens. | Record browser/device and screenshots for loading, empty, error, and populated states. |
| Android field browser | Android is confirmed as the target. Confirm browser/version on the representative fleet before release. | Record phone model, Android version, and browser version in the release run. |
| Printer | ESC/POS model is not selected. Screen/PDF receipt fallback is required and must not block a sale. | Record fallback behavior; test thermal output only after the owner selects a printer model. |

**Phase 0 finding:** there is no verified field-device inventory or measured staging latency in the reviewed materials. Phase 7 must replace these targets with recorded results from a staging environment; do not claim the performance target is met beforehand.

## Build and Static Checks

```powershell
npm test
npm run app:build
```

ابدأ التطبيق على منفذ اختبار منفصل، وسجل الدخول بمستخدم الاختبار. تأكد من فتح `/app` ومن عدم خلط Bootstrap مع صفحة Quasar. لا تعتمد على البناء وحده كدليل إغلاق.

## Acceptance Walkthroughs

1. **Phase 1 Home**: سجل كمندوب وتأكد أن كمية مخزنه وخزنته ومبيعاته المرحّلة وعدد فواتيره تخصه؛ يجب قراءة المبالغ من القيود المرحّلة لا من إجماليات الفواتير أو أعمدة الرصيد. تحقق من التحميل/الفراغ/الخطأ على شاشة 360×800.
2. **Invoice history**: ابحث بتاريخ سابق وباسم عميل، وتأكد أن القائمة تعرض فواتير المندوب فقط، وبحد أقصى 100 نتيجة.
3. **Customer debts**: ابحث عن عميل معيّن للمندوب أو سبق أن زاره؛ طابق الرصيد مع الحساب الفرعي للعميل على الحساب 1103، وتأكد من عدم ظهور أرصدة العملاء خارج النطاق.
4. **Supervisor scope (later stage)**: سجل كمشرف وتأكد أن النطاق فريقه فقط بعد تنفيذ صفحة المتابعة.
5. **Visits**: as Sales Manager, create a scheduled visit; as the assigned Rep, start and close it. As Supervisor, confirm team scope. Create an unscheduled visit if admin enabled it, then another visit for the same customer in the same week; distinct records remain independent. Try reopening an open same-day visit and confirm it is reused.
6. **Sales visit**: نفذ فاتورة كاش وآجل حسب `specs/002-sales-invoice/quickstart.md`، مرتجعًا من سطر أصلي، وتحصيلًا جزئيًا موزعًا على فاتورتين.
7. **Collection-only**: افتح زيارة تحصيل بلا فاتورة جديدة، وخصص التحصيل لفاتورة/فواتير عليها رصيد؛ تحقق من رفض التخصيص الزائد.
8. **Atomic close**: أغلق زيارة اختبار، ثم أعد طلب الإقفال واختبر فشل خطوة في transaction؛ يجب ألا يظهر تكرار أو أثر جزئي.
9. **Day end**: طابق المخزون والنقدية في `/app/settlement`؛ أي فرق يتطلب سببًا مكتوبًا، والتسوية المتطابقة لا تُنشئ قيدًا. أرسل توريدًا جزئيًا من `/app/remittance` وتأكد أن النقدية لا تتحرك قبل تأكيد المحاسب، وأن المحاسب وحدَه يؤكد المبلغ المستلم فعليًا، وأن إعادة التأكيد مرفوضة.
10. **Offline**: بعد اعتماد سياسة السعر فقط، افصل الشبكة، سجل عملية، أعد الاتصال وأرسلها أكثر من مرة؛ يظهر أثر واحد فقط. تأكد من حجب التسوية والتوريد لحين المزامنة.
11. **Printing and modern UI**: تحقق على شاشة هاتف فعلية وعرض صغير، RTL، أهداف اللمس، حالات التحميل والفراغ والخطأ؛ اختبر جهازًا داعمًا للطباعة وبديلًا غير داعم.

## Verification recorded 2026-12-11

- `npm test`: passed.
- `npm run app:build`: passed; Vite reports the main JavaScript chunk is above 500 kB.
- `scripts/smoke-test-visits.js`: 88 PASS, 0 FAIL on `van_sales_refactor`.
- On `van_sales_refactor`, migration `2026-12-11_visit_posting.js` ran successfully. HTTP smoke verified manager schedule/create/reschedule/cancel and assigned Rep start/close; the collection API draft posted during close.
- Admin settings were exercised on the test DB: disabling visits blocked creation; restoring `both` allowed it. Urgent assignment appeared for the assigned Rep and closed through the same visit close path; a second completion was rejected.
- `/api/visits` without a session returned 401 and `/app` returned 200. Authenticated visual review used Rep `sayed.rep` on the test DB: `/app/home` showed the daily summary and `/app/visits` showed assigned visits with scheduled, completed, and cancelled states. Remaining acceptance cases have not been recorded.

## Verification recorded 2026-12-13

- `npm test` (`scripts/check-architecture.js`): passed; `npm run app:build`: passed (main JS chunk ≈550 kB, warning only).
- Migration `2026-12-13_settlement_remittance_idempotency.js` ran successfully on `van_sales_refactor` (adds `client_uuid` + unique index to `settlements` and `cash_remittances`). It refuses to run against `van_sales_system` unless `ALLOW_PRODUCTION_MIGRATION=1`. After a full JSON backup taken outside the repository, the same migration ran on `van_sales_system` on 2026-12-13; re-running it is idempotent.
- `scripts/smoke-test-settlement-remittance.js` (`npm run smoke:settlement-remittance`): 62 PASS, 0 FAIL on `van_sales_refactor`. It verifies: `meta` cash equals the treasury ledger balance and its opening/collected/remitted figures reconstruct from today's treasury movements; a settlement with a 2-unit stock shortage and 10 cash shortage posts one balanced entry (`5110`/`1105` at cost, `5110`/`1109`, party `rep_treasury` = treasury id), reduces stock and rep cash, and requires a written reason; a replayed `client_uuid` creates no second row, entry or movement; a remittance request leaves both treasuries unchanged with no entry; a replayed request is idempotent; the rep cannot confirm (`403`); the accountant's confirmation of a lower received amount moves only that amount (`1101`/`1109`), sets `shortage`, and a repeated confirmation returns `409` with no second movement; over-balance requests are rejected; all posted settlement/remittance entries balance.
- `scripts/check-pages.js` against the test DB: 55 PASS, 0 FAIL (login, all back-office pages including `/settlements`, `/settlements/new`, `/settlements/1`, `/cash-remittances`, `/cash-remittances/new`, and reports).
- EJS flow on the test DB: 19 PASS, 0 FAIL. Rep submits `/settlements` with no variance (no journal entry) and `/cash-remittances` (pending, no cash movement); accountant confirmation moves 10 from the rep treasury to the main treasury and sets `matched`.
- The trial balance on `van_sales_refactor` balances (debits = credits, no unbalanced entry), but the global `1105` control does **not** equal the stock valuation because that test database never received the one-time opening entry (`scripts/post-opening-balances.js`, `source_type='opening'`) for its seeded stock. The settlement's own `1105` posting did equal the cost of the shortage; the control/valuation reconciliation still needs a clean seeded database with the opening entry applied.
- Production startup on `van_sales_system` was verified after the migration: `admin` and `sayed.rep` log in, `/dashboard`, `/settlements`, `/cash-remittances`, `/settlements/new`, `/cash-remittances/new` and `/app/home` return 200, and `/api/settlements/meta` returns the rep stock and a closing cash balance matching the treasury ledger. No financial document was posted on production.

## Required Reconciliation

- لا أخطاء 500 في الخادم.
- إجمالي journal debits يساوي credits؛ رصيد المخزون والخزنة والعملاء يطابق السجلات المصدرية.
- الزيارة المغلقة immutable، وإعادة الطلب لا تكرر أي قيد أو حركة.
- لا يسمح لأي مندوب أو مشرف بقراءة بيانات خارج النطاق المحدد.
- كل فشل/رفض يترك الحالة والأرصدة كما كانت قبل الطلب.
