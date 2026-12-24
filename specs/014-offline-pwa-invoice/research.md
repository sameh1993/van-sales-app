# Research: تطبيق المندوب PWA مع فواتير أوفلاين ومزامنة

**Feature**: `014-offline-pwa-invoice` | **Date**: 2026-12-23

## ملخص القرارات

| القرر | القيمة | مبرر |
|-------|--------|------|
| متطلبات الاستضافة | HTTPS مطلوب في الإنتاج | PWA و Service Worker يتطلبان HTTPS على كروم أندرويد (localhost مستثنى للتطوير) |
| مكتبة PWA | لا مكتبة خارجية (لا vite-plugin-pwa) | 거절 إضافة مكتبات دون إذن؛ SW مكتوب يدويًا |
| Service Worker | مكتوب يدويًا (hand-written) | رقابة كاملة على التخزين المؤقت وتحديث النسخة |
| تخزين محلي | IndexedDB | تخزين معقد لهيكلية الفواتير والصفوف والمزامنة |
| تخزين مؤقت للملفات | Cache API (via SW) | ملفات الويب (JS، CSS، HTML) تُخزّن للاستخدام الأوفلاين |
| المصادقة | Session cookie (لا JWT) | موجود حاليًا؛ نفس جلسة express-session |
| التسعير والتحقق | على السيرفر فقط | العميل لا يُوثق بأسعاره؛ السيرفر يعيد التسعير عند المزامنة |
| قاعدة الطابور | موحد (فواتير + مرتجعات + تحصيل) | قرار افتراضي؛ ترتيب الإنشاء العالمي |
| الأيقونة | بألوان الهوية (Petrol #0F5257، كهرماني #E8A33D) | قرار افتراضي من المستخدم |
| حد الائتمان | تجاوز محلي بمعرف آخر رصيد، السيرفر يحسم | قرار افتراضي من المستخدم |
| فشل المزامنة المتكرر | تبقى "فشلت" مع زر إعادة محاولة يدوي، لا حد أقصى | قرار افتراضي من المستخدم |
| تعديل الفاتورة المعلقة | مسموح بنفس client_uuid، محتوى محدث | قرار افتراضي من المستخدم |

## قرارات تقنية مفصلة

### 1. Service Worker (hand-written)

**الملف**: `public/sw.js` (موجود حاليًا بشكل أساسي، يُخدم من الجذر ليغطي نطاق `/app` بالكامل)

**أنواع التخزين**:
- `cache-v1`: ملفات التطبيق الثابتة (HTML، JS، CSS، أيقونات، خطوط) — تحديث عبر إصدار الملف
- `api-cache-v1`: استجابات API GET للبيانات المرجعية (العملاء، الأصناف، الأسعار، العروض) — انتهاء الصلاحية (TTL) 24 ساعة

**استراتيجية التخزين**:
- الملفات الثابتة: Cache First (الookup في الكاش أولًا، ثم الشبكة)
- البيانات المرجعية: Stale While Revalidate (إرجاع الكاش sofort، ثم تحديثه في الخلفية)
- الطابور والمزامنة: لا تُخزّن في الكاش؛ تُدار عبر IndexedDB

**تحديث النسخة**: عند تغير إصدار SW (تغير ملف `sw.js`)، يتم تنشيط SW الجديد وحذف الكاش القديم تلقائيًا.

### 2. Web App Manifest

**الملف**: `public/manifest.json` (جديد، يحتاج إذن قبل الإنشاء)

**الحقول الأساسية**:
- `name`: اسم التطبيق العربي كاملًا
- `short_name`: اسم مختصر للشاشة الرئيسية
- `start_url`: `/app/`
- `display`: `standalone` (ملء الشاشة بدون شريط متصفح)
- `orientation`: `portrait`
- `theme_color`: `#0F5257` (Petrol — لون الهوية الرئيسي)
- `background_color`: `#FFFFFF`
- `dir`: `rtl`
- `lang`: `ar`
- `icons`: أيقونات بأحجام متعددة (192، 512 بكسل كحد أدنى؛ maskable)

### 3. IndexedDB (التخزين المحلي)

**قاعدة البيانات**: `van-sales-offline` الإصدار 1 (موجود بالفعل)

**المتاجر (object stores)** الموجودة حاليًا:
- `meta`: بيانات التطبيق (keyPath: `key`)
- `sync_queue`: طابور المزامنة (keyPath: `client_uuid`)
- `customers`: العملاء المحليون (keyPath: `id`)
- `items`: الأصناف المحلية (keyPath: `id`)
- `prices`: أسعار الأصناف لكل قائمة (keyPath: `id`، يُخزّن `listId` + `prices`)
- `promotions`: العروض الفعالة المحلية (keyPath: `id`)
- `stock`: رصيد المخزن المحلي (keyPath: `id`)

**المتاجر المراد إضافتها** (لتغطية المتطلبات FR-007):
- `categories`: التصنيفات المحلية
- `stock_balance`: رصيد المخزن المحلي (يُدمج مع `stock` أو يُضاف كمتجر منفصل)
- `outstanding_invoices`: الفواتير المستحقة محليًا
- `app_meta`: بيانات التطبيق (الإصدار، تاريخ المزامنة الأخير)

### 4. طابور المزامنة (Sync Queue)

**الهيكل**:
- `client_uuid`: معرف العملية الفريد (UNIQUE)
- `type`: `invoice` | `return` | `collection`
- `payload`: بيانات الفاتورة/المرتجع/التحصيل (JSON)
- `status`: `pending` | `syncing` | `synced` | `failed` | `needs_review`
- `createdAt`: تاريخ الإنشاء (timestamp بالأميلي ثانية)
- `syncedAt`: تاريخ المزامنة الناجحة
- `error`: رسالة الخطأ عند الفشل

**قواعد المزامنة**:
- المزامنة تلقائية عند اكتشاف عودة الشبكة ( event `online`)
- المعالجة بترتيب `createdAt` (الأقدم أولًا)
- كل عملية تُغلف في قفل (mutex) لمنع المعالجة المتوازية
- عند 실패، تُرفع العداد وتُخزّن رسالة الخطأ
- حد أقصى لا يُفرض على عدد المحاولات (قرارات المستخدم)
- التعديل على فاتورة معلقة يُحتفظ بنفس `client_uuid` ويُحدّث المحتوى

### 5. واجهة برمجة التطبيقات (API)

**النقاط النهائية الموجودة (لا تُنشأ نقاط جديدة إلا بموافقة)**:

| الطريقة | المسار | الغرض | الملف |
|--------|--------|-------|-------|
| GET | `/api/offline/config` | حالة وضع الأوفلاين (`{ enabled }`) | `routes/api/app.js` (عام قبل المصادقة) |
| GET | `/api/invoices/meta` | بيانات شاشة الفاتورة (مخزون، عملاء، شرائح، أسعار، زيارات مفتوحة) | `routes/api/invoices.js` |
| POST | `/api/invoices/preview` | معاينة حساب الفاتورة على السيرفر بدون حفظ | `routes/api/invoices.js` |
| POST | `/api/invoices` | إنشاء فاتورة (يقبل `client_uuid`، idempotent عبر `findByClientUuid`) | `routes/api/invoices.js` |
| PUT | `/api/invoices/:id` | تعديل فاتورة مسودة داخل زيارة مفتوحة | `routes/api/invoices.js` |
| POST | `/api/visits/:id/collections` | إنشاء تحصيل (يقبل `client_uuid`، idempotent replay) | `routes/api/visits.js` |
| POST | `/api/visits/:id/returns` | إنشاء مرتجع (يقبل `client_uuid`، idempotent replay) | `routes/api/visits.js` |
| GET | `/api/day-close/rep/:repId` | ملخص إقفال اليوم | `routes/api/dayCloses.js` |
| POST | `/api/day-close/rep/:repId/close` | إقفال اليوم | `routes/api/dayCloses.js` |
| GET/POST | `/api/cash-remittances` | التوريد النقدي (يقبل `client_uuid`) | `routes/api/cashRemittances.js` |

**قواعد السيرفر**:
- لا يُوثق بأسعار الجهاز؛ يتم إعادة التسعير من قوائم أسعار العملاء (`customers.price_list_id` → `item_prices`)
- التحقق من الرصيد المتاح في المخزن عند المزامنة
- التحقق من حالة العميل (متوقف/نشط)
- `client_uuid` UNIQUE يمنع التكرار (idempotency)
- حالة الفاتورة: `synced` (نجح) أو `needs_review` (اختلاف سعر/كمية/عميل)

### 6. إعدادات النظام

**الجدول**: `settings` (نموذج EAV، موجود)

**الحقل**: `offline_mode_enabled` كصف في جدول الإعدادات (القيمة `'0'` أو `'1'`، تاريخ سريان `effective_from`)

**الترحيل**: Idempotent عبر `database/schema.sql` و `database/seed.sql` — لا يضاف عمود جديد؛页现存在 في الـ seed.

### 7. قيود الدستور (Principle Compliance)

| المبدأ | الوضع | ملاحظات |
|---------|--------|---------|
| I. MVC Layering | ✅ | كل SQL في `models/`؛ `services/` خالية من SQL |
| II. Two-Tier UI | ✅ | التغييرات في `frontend/` فقط؛ لا Bootstrap في `/app`، لا Quasar في EJS |
| III. Security | ✅ | HTTPS مطلوب؛ المصادقة عبر cookie؛ الصلاحيات عبر codes |
| IV. Server Validation | ✅ | التحقق من التسعير والرصيد والعميل على السيرفر فقط |
| V. File Discipline | ✅ | لا مكتبة PWA جديدة؛ ملفات جديدة تحتاج إذن |
| VI. Performance | ✅ | IndexedDB للتخزين المحلي؛ SW للتخزين المؤقت للملفات |
| VII. Verification | ✅ | `npm test` + `npm run app:build` + اختبار على منفذ بديل |
| VIII. RTL-First | ✅ | جميع الشاشات والرسائل بالعربية RTL |

### 8. الملفات الجديدة المطلوبة (تحتاج إذن)

| الملف | المسار | الغرض |
|-------|--------|-------|
| Web App Manifest | `public/manifest.json` | تعريف تطبيق PWA للتثبيت على شاشة الأندرويد |
| أيقونة التطبيق | `public/icons/icon-192.png` | أيقونة الشاشة الرئيسية بألوان الهوية |
| أيقونة التطبيق | `public/icons/icon-512.png` | أيقونة الشاشة الرئيسية بألوان الهوية |

**ملاحظة**: `public/sw.js` موجود بالفعل بشكل أساسي وسيُحسّن (لا يُنشأ من الصفر).

## بدائل تم تقييمها ورفضها

| البديل | السبب في الرفض |
|--------|----------------|
| vite-plugin-pwa | المستخدم رفض إضافة مكتبات PWA دون إذن |
| JWT للمصادقة | النظام يستخدم session cookie حاليًا؛ لا تغيير مطلوب |
| طوابير منفصلة لكل عملية | قرار المستخدم: طابور موحد للفواتير والمرتجعات والتحصيل |
| قاعدة بيانات محلية (SQLite/Wasm) | IndexedDB كافية ومدعومة في المتصفحات |
| جداول sync_queue / local_data_meta على السيرفر | غير مطلوب؛ الطابور محلي في IndexedDB فقط |

---