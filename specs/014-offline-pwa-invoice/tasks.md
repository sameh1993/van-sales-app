# Tasks: تطبيق المندوب PWA مع فواتير أوفلاين ومزامنة

**Input**: Design documents from `/specs/014-offline-pwa-invoice/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: لا توجد مهام اختبار إطارية جديدة (لا يُسمح بإضافة test framework). التحقق يكون عبر `scripts/check-architecture.js` وسيناريوهات `quickstart.md` على قاعدة اختبار منفصلة.

**Organization**: المهام مجمّعة حسب قصص المستخدم (US1-US5) لتمكين التنفيذ والاختبار المستقل لكل قصة.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: يمكن التنفيذ بالتوازي (ملفات مختلفة بدون تبعيات مكتملة)
- **[Story]**: قصة المستخدم (US1, US2, US3, US4, US5)
- كل مهمة تتضمن مسار ملف صريح

## Path Conventions

- خادم/نماذج: `models/`, `controllers/`, `routes/`, `routes/api/`, `services/`, `scripts/validators/`
- واجهة المبيعات: `frontend/src/` (تُبنى إلى `public/app/`، تُخدم على `/app`)
- وثائق الميزة: `specs/014-offline-pwa-invoice/`
- قاعدة البيانات: `database/schema.sql`, `database/seed.sql`

---

## Phase 1: Setup (Shared Infrastructure)

**الغرض**: التحضير الأولي لبنية الميزة وتأكيد الجاهزية

- [x] T001 تأكيد وجود `specs/014-offline-pwa-invoice/` مع `spec.md` و`plan.md` و`research.md` و`data-model.md` و`contracts/` و`quickstart.md` — لا إنشاء ملفات جديدة دون إذن
- [x] T002 [P] تأكيد أن `database/schema.sql` يحتوي على `invoices.client_uuid` مع قيد `UNIQUE` وجدول `settings` بنموذج EAV (لا عمود بوليني جديد) — لا migration مطلوب
- [x] T003 [P] تأكيد أن `database/seed.sql` يزرع صف `offline_mode_enabled = '0'` بتاريخ `2026-01-01` (موجود بالفعل) — لا إضافة عمود أو جدول جديد

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: لا تبدأ أي قصة مستخدم قبل إكمال هذه المرحلة.

- [x] T004 [P] [US1] إنشاء `public/manifest.json` (Web App Manifest) باسم عربي، `display: standalone`, `dir: rtl`, `lang: ar`, ألوان الهوية (Petrol #0F5257، كهرماني #E8A33D)
- [x] T005 [P] [US1] تحسين `public/sw.js` الموجود (التخزين المؤقت للملفات الثابتة واستراتيجية Stale While Revalidate للبيانات،cope `/app`)
- [x] T006 [P] [US1] إنشاء أيقونات التطبيق في `public/icons/` بالأحجام 192، 512 بكسل بألوان الهوية
- [x] T007 [P] [US2] توسيع نموذج IndexedDB `van-sales-offline` في `frontend/src/api/offlineStore.js` لإضافة متاجر: `categories`، `stock_balance` (أو دمج مع `stock`)، `outstanding_invoices`، `app_meta`
- [x] T008 [P] [US2] إنشاء محرك المزامنة (Sync Engine) في `frontend/src/api/syncEngine.js` لطابور الانتظار ومعالجة العمليات بترتيب الإنشاء (أنواع: invoice/return/collection، حالات: pending/synced/failed/needs_review، إعادة محاولة يدوية)

---

## Phase 3: User Story 1 - تثبيت التطبيق ك PWA على أندرويد (Priority: P1) 🎯 MVP

**Goal**: تثبيت تطبيق المندوب من المتصفح على شاشة الأندرويد بأيقونة واسم عربي، وفتح بملء الشاشة (standalone)، مع دعوة تثبيت مرئية بالعربية.

**Independent Test**: فتح متصفح كروم على أندرويد، التحقق من ظهور أيقونة التثبيت ودعوة «تثبيت التطبيق»، التثبيت، والتحقق من apertura التطبيق بملء الشاشة بدون شريط متصفح وباتجاه RTL.

- [x] T011 [P] [US1] تسجيل Service Worker في `frontend/src/main.js` مع `scope: '/app'` وكشف وضع `standalone` عبر `window.matchMedia('(display-mode: standalone)')`
- [x] T012 [P] [US1] إضافة دعوة تثبيت التطبيق بالعربية (المتصفح يعرض دعوة التثبيت تلقائيًا عند توفر manifest صالح مع icons)
- [x] T013 [US1] التحقق من أن `/app/index.html` يحتوي على `lang="ar" dir="rtl"` وخطوط عربية (Cairo, Tajawal) بدون Bootstrap (Quasar فقط)

**Checkpoint**: US1 جاهزة للاختبار المستقل — تثبيت التطبيق بأيقونة، ملء الشاشة، RTL.

---

## Phase 4: User Story 2 - تسجيل فاتورة في وضع أوفلاين وإدخالها طابور المزامنة (Priority: P1)

**Goal**: عندما يكون وضع الأوفلاين مفعل والجهاز غير متصل، يمكن للمندوب تسجيل فاتورة تُحفظ محليًا بمعرّف فريد وتدخل طابور المزامنة بحالة «في الانتظار».

**Independent Test**: تفعيل وضع الطيران، تسجيل فاتورة، التحقق من ظهورها بحالة «في الانتظار» ومؤشر «غير متصل»، ومنع الحفظ إذا زادت الكمية عن الرصيد المحلي المتاح.

- [x] T014 [P] [US2] إضافة التحقق من `offline_mode_enabled` قبل السماح بحفظ فاتورة أوفلاين في `frontend/src/api/offlineInvoiceService.js` — إذا معطل، منع الحفظ وإظهار رسالة عربية
- [x] T015 [P] [US2] إضافة التحقق من الرصيد المحلي المتاح (`stock[item_id]`) قبل الحفظ المحلي — منع الحفظ إذا زادت الكمية عن المتاح
- [x] T016 [P] [US2] إنشاء خدمة الحفظ المحلي للفاتورة في `frontend/src/api/offlineInvoiceService.js` — حفظ في IndexedDB بمعرّف `client_uuid` وحالة `pending` وإدخال طابور المزامنة
- [x] T017 [US2] توسيع واجهة تسجيل الفاتورة في `frontend/src/pages/InvoiceForm.vue` — حفظ أوفلاين عبر `saveOfflineInvoice` عندما يكون الجهاز غير متصل والوضع مفعل، مع عرض مؤشر «غير متصل»
- [x] T018 [US2] ربط واجهة الفاتورة بخدمة الحفظ المحلي — حفظ في IndexedDB وإدخال طابور المزامنة بحالة `pending`

**Checkpoint**: US2 جاهزة للاختبار المستقل — فاتورة أوفلاين تُحفظ محليًا، تدخل الطابور، وتُظهر حالة «في الانتظار».

---

## Phase 5: User Story 3 - مزامنة الفواتير عند رجوع الشبكة وفحص الأسعار والكميات (Priority: P1)

**Goal**: عند عودة الشبكة، تتم مزامنة الفواتير المعلّقة بترتيب الإنشاء، ويقوم السيرفر بإعادة التسعير والتحقق من العروض والكميات وحالة العميل؛ أي اختلاف يبقي الفاتورة «تحتاج مراجعة».

**Independent Test**: تسجيل فاتورة أوفلاين، إعادة الشبكة، التحقق من مزامنة الفاتورة تلقائيًا وتحديث حالتها بناءً على فحص السيرفر.

- [x] T019 [P] [US3] تشغيل المزامنة تلقائيًا عند حدث `online` في `frontend/src/api/syncEngine.js` — معالجة `sync_queue` بترتيب `createdAt`
- [x] T020 [US3] إرسال كل عملية معلقة إلى نقطة API المقابلة (`POST /api/invoices` للفواتير، `POST /api/visits/:id/collections` للتحصيل، `POST /api/visits/:id/returns` للمرتجعات) مع `client_uuid` للتأكد من عدم التكرار
- [x] T021 [US3] تحديث حالة الفاتورة في IndexedDB بعد المزامنة — `pending` → `synced` أو `failed` أو `needs_review`، مع `syncedAt` و `error`
- [x] T022 [US3] تعديل الفاتورة المعلقة قبل المزامنة في `frontend/src/pages/InvoiceForm.vue` — السماح بالتعديل إذا كانت الحالة `pending` أو `failed` مع الحفاظ على نفس `client_uuid` وتحديث المحتوى
- [x] T023 [P] [US3] زر «مزامنة الآن» يدوي في `frontend/src/pages/InvoiceList.vue` — تشغيل المزامنة عند الطلب

**Checkpoint**: US3 جاهزة للاختبار المستقل — مزامنة تلقائية عند عودة الشبكة، ترتيب الإنشاء، إعادة تسعير، لا تكرار.

---

## Phase 6: User Story 4 - تحكم الأدمن في وضع الأوفلاين وإقفال اليوم (Priority: P2)

**Goal**: الأدمن يفعّل أو يلغي وضع الأوفلاين من الإعدادات؛ إذا أُلغي، يعمل التطبيق أونلاين فقط ولا تُحفظ فاتورة بلا اتصال؛ وإقفال اليوم والتوريد النقدي لا يُقفلان قبل مزامنة كل الفواتير المعلّقة.

**Independent Test**: تسجيل دخول الأدمن، إلغاء وضع الأوفلاين، محاولة حفظ فاتورة بلا اتصال والتحقق من منع الحفظ.

- [x] T024 [P] [US4] التحقق من واجهة إعدادات الأوفلاين الموجودة في `views/settings/index.ejs` (النموذج `POST /settings/offline` مع toggle `offline_mode_enabled` وصلاحية `offline.toggle`) — تأكد من توافقها مع نموذج EAV
- [x] T025 [P] [US4] تأكيد أن `GET /api/offline/config` في `routes/api/app.js` يعيد `{ enabled }` حسب إعداد `offline_mode_enabled` — يُستخدم من الواجهة الأمامية قبل الحفظ المحلي
- [x] T026 [US4] إضافة التحقق من طابور المزامنة قبل إقفال اليوم في `frontend/src/pages/Settlement.vue` — إذا هناك فواتير `pending` أو `failed` أو `needs_review` محليًا، منع الإقفال وإظهار رسالة عربية
- [x] T027 [US4] إضافة التحقق من طابور المزامنة قبل التوريد النقدي في `frontend/src/pages/CashRemittance.vue` — إذا هناك عمليات معلقة، منع التوريد وإظهار رسالة عربية

**Checkpoint**: US4 جاهزة للاختبار المستقل — تحكم الأدمن في وضع الأوفلاين، منع الحفظ عند الإلغاء، منع إقفال اليوم قبل المزامنة.

---

## Phase 7: User Story 5 - عرض حالة كل فاتورة ومؤشر الاتّصال (Priority: P2)

**Goal**: تظهر حالة كل فاتورة (في الانتظار / متزامنة / فشلت / تحتاج مراجعة) مع مؤشر واضح لحالة الاتّصال («غير متصل» عند انقطاع الشبكة).

**Independent Test**: فتح شاشة الفواتير، التحقق من ظهور الحالات والمؤشر، تشغيل/إيقاف الشبكة والتحقق من تحديث المؤشر.

- [x] T028 [P] [US5] إنشاء مؤشر الاتصال في `frontend/src/components/ConnectionStatus.vue` — إظهار «غير متصل» عند انقطاع الشبكة، تحديث تلقائي عند `online`/`offline`
- [x] T029 [P] [US5] توسيع قائمة الفواتير مع الحالات في `frontend/src/pages/InvoiceList.vue` — عرض كل فاتورة محلية بحالتها (`pending`/`synced`/`failed`/`needs_review`) مع ألوان تمييز، وتضمين طابور المزامنة المحلي
- [x] T030 [US5] ربط قائمة الفواتير مع IndexedDB — جلب الفواتير المحلية وعرض حالتها الحالية، مع زر «إعادة محاولة» للفواتير `failed`
- [x] T031 [US5] إضافة إيصال الفاتورة للعرض على الشاشة في وضع الأوفلاين في `frontend/src/pages/InvoiceReceipt.vue` — بدون طباعة حرارية، عرض فقط على الشاشة

**Checkpoint**: US5 جاهزة للاختبار المستقل — حالات الفواتير ظاهرة، مؤشر الاتصال يعمل، الإيصال يظهر على الشاشة.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: التحقق النهائي عبر كل القصص وضمان عدم كسر المعمارية أو الواجهتين.

- [x] T032 تشغيل `npm test` (`scripts/check-architecture.js`) والتحقق من عدم وجود SQL خارج `models/` و`services/` خالية من SQL
- [x] T033 تشغيل `npm run app:build` والتحقق من صفحات `/app` ذات الصلة (الفاتورة، القائمة، الإيصال) بمستخدم مندوب مصادق عليه، وعدم وجود 500، وسلامة RTL على الهاتف
- [ ] T034 [P] تنفيذ سيناريوهات القبول في `quickstart.md` على قاعدة اختبار منفصلة ومنفذ بديل: تثبيت بأيقونة، وضع الطيران + فاتورتان «في الانتظار»، رجوع الشبكة يزامن، إعادة الإرسال لا تكرّر، كمية نفدت تبقى «تحتاج مراجعة»، إلغاء الأوفلاين يمنع الحفظ
- [x] T035 [P] مراجعة RTL والعربية لكل الشاشات المعدلة (EJS و`/app`) والتأكد من عدم تحميل Bootstrap داخل `/app` أو Quasar داخل EJS، وعدم إضافة ملفات مؤقتة أو dependencies أو تغييرات schema غير مبررة
- [x] T036 [P] مراجعة تغطية الحقول المقيّدة في `data-model.md` و`contracts/` مقابل المهام المنفذة (خاصة `sync_queue.client_uuid` UNIQUE، `settings.offline_mode_enabled` كصف EAV، وحالات الفاتورة `pending`/`synced`/`failed`/`needs_review`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: يبدأ فورًا، لا تبعيات.
- **Phase 2 (Foundational)**: يعتمد على Phase 1 ويحجب كل قصص المستخدم — Manifest وSW وIndexedDB ومحرك المزامنة.
- **Phase 3 (US1)**: يعتمد على Phase 2 — تثبيت PWA، يمكن اختبارها مستقلًا.
- **Phase 4 (US2)**: يعتمد على Phase 2 — تسجيل فاتورة أوفلاين، يعتمد على IndexedDB ومحرك المزامنة.
- **Phase 5 (US3)**: يعتمد على Phase 2 + US2 — مزامنة الفواتير، يعتمد على نقاط API existentes.
- **Phase 6 (US4)**: يعتمد على Phase 2 — تحكم الأدمن، يعتمد على إعدادات النظام الموجودة.
- **Phase 7 (US5)**: يعتمد على Phase 2 + US2 — عرض الحالات، يعتمد على IndexedDB.
- **Phase 8 (Polish)**: يعتمد على اكتمال القصص المطلوبة.

### User Story Dependencies

- **US1 (P1 - MVP)**: بعد Phase 2 مباشرة — لا تعتمد على US2-US5.
- **US2 (P1)**: بعد Phase 2 — تعتمد على IndexedDB ومحرك المزامنة من Phase 2.
- **US3 (P1)**: بعد Phase 2 + US2 — تعتمد على نقاط API الموجودة والمزامنة من US2.
- **US4 (P2)**: بعد Phase 2 — مستقلة، تعتمد على إعدادات النظام الموجودة فقط.
- **US5 (P2)**: بعد Phase 2 + US2 — تعتمد على عرض الفواتير المحلية من US2.

### Within Each User Story

- Models قبل الخدمات قبل الواجهات
- US1: T011 → T012 → T013 (ملفات مختلفة، يمكن التوازي)
- US2: T014 → T015 → T016 → T017 → T018
- US3: T019 → T020 → T021 → T022 → T023
- US4: T024 → T025 → T026 → T027
- US5: T028 → T029 → T030 → T031

### Parallel Opportunities

- Phase 1: T001، T002، T003 بالتوازي (ملفات مختلفة)
- Phase 2: T004، T005، T006، T007، T008 بالتوازي (ملفات مختلفة)
- US1: T011، T012، T013 بالتوازي (ملفات مختلفة)
- US2: T014، T015، T016 بالتوازي (ملفات مختلفة)، ثم T017، T018
- US3: T019، T020، T021، T022، T023 (تتبع تسلسل)
- US4: T024، T025 بالتوازي، ثم T026، T027
- US5: T028، T029 بالتوازي، ثم T030، T031

## Implementation Strategy

### MVP First (User Story 1 Only)

1. إكمال Phase 1 + Phase 2 (الأساس الإلزامي)
2. إكمال Phase 3 (US1): تثبيت PWA بأيقونة، ملء الشاشة، RTL
3. **STOP and VALIDATE**: تثبيت التطبيق بأيقونة، فتح بملء الشاشة، RTL سليم

### Incremental Delivery

1. Setup + Foundational → الأساس جاهز
2. US1 → اختبار مستقل (تثبيت PWA) → عرض/تسليم (MVP)
3. US2 → اختبار مستقل (فاتورة أوفلاين، طابور مزامنة) → عرض/تسليم
4. US3 → اختبار مستقل (مزامنة تلقائية، إعادة تسعير) → عرض/تسليم
5. US4 → اختبار مستقل (تحكم الأدمن، منع إقفال اليوم) → عرض/تسليم
6. US5 → اختبار مستقل (حالات الفواتير، مؤشر الاتصال) → عرض/تسليم
7. Polish → `npm test` + `npm run app:build` + quickstart scenarios

## Notes

- [P] تعني ملفات مختلفة وعدم وجود اعتماد على مهمة غير مكتملة.
- كل المهام تتضمن مسارات ملف صريحة للتنفيذ.
- لا تُنشئ ملفات أو اختبارات جديدة بدون موافقة الم_owner؛ كل المهام تعدّل ملفات قائمة أو تنشئ ملفات ضرورية بإذن.
- بعد كل تعديل في `frontend/` يجب إعادة بناء `public/app/` عبر `npm run app:build`.
- الملفات الجديدة المطلوبة (manifest، sw، أيقونات، syncEngine.js، ConnectionStatus.vue، InvoiceReceipt.vue، offlineInvoiceService.js) تحتاج إذن قبل الإنشاء مع ذكر الاسم والمسار والسبب.
- الالتزام بـ `lib/money.js` لجميع الحسابات المالية، لا `parseFloat` على المبالغ.
- كل الشاشات والرسائل بالعربية RTL (مبدأ VIII من الدستور).