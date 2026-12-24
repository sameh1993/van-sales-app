# عقد واجهة PWA (manifest و Service Worker)

**Feature**: `014-offline-pwa-invoice` | **Date**: 2026-12-23

## 1. Web App Manifest

**الملف**: `public/manifest.json` (جديد، يحتاج إذن قبل الإنشاء)

### الحقول الأساسية

| الحقل | القيمة | الوصف |
|-------|--------|-------|
| `name` | "تطبيق المندوب - نظام البيع المتحرك" | اسم التطبيق الكامل المعروض |
| `short_name` | "المندوب" | اسم مختصر للشاشة الرئيسية |
| `start_url` | `/app/` | صفحة البداية عند opening |
| `display` | `standalone` | ملء الشاشة بدون شريط متصفح |
| `orientation` | `portrait` | اتجاه عمودي (الهاتف) |
| `theme_color` | `#0F5257` | لون سطر حالة النظام (Petrol) |
| `background_color` | `#FFFFFF` | لون خلفية شاشة التحميل |
| `dir` | `rtl` | اتجاه من اليمين لليسار (العربية) |
| `lang` | `ar` | لغة التطبيق |
| `scope` | `/app` | نطاق تطبيق PWA |

### الأيقونات (Icons)

| الحجم | الغرض | المسار |
|------|-------|-------|
| 192×192 | أيقونة الشاشة الرئيسية (Android) | `public/icons/icon-192.png` |
| 512×512 | أيقونة الشاشة الرئيسية (كبيرة) | `public/icons/icon-512.png` |

جميع الأيقونات بألوان الهوية: Petrol `#0F5257` وكهرماني `#E8A33D`.

---

## 2. Service Worker

**الملف**: `public/sw.js` (موجود حاليًا بشكل أساسي، يُحسّن — لا يُنشأ من الصفر، مكتوب يدويًا، لا مكتبة خارجية)

### نطاقات التخزين (Caches)

| الكاش | الغرض | استراتيجية |
|------|-------|----------|
| `app-static-v1` | ملفات التطبيق الثابتة (HTML، JS، CSS) | Cache First |
| `app-assets-v1` | الأيقونات والخطوط والصور | Cache First |
| `api-data-v1` | استجابات API للبيانات المرجعية | Stale While Revalidate (TTL 24 ساعة) |

### سجل الأحداث

| الحدث | السلوك |
|-------|--------|
| `install` | تخزين الملفات الثابتة في `app-static-v1` و `app-assets-v1` |
| `activate` | حذف الكاش القديم، تفويض السيطرة على الصفحات |
| `fetch` (ملفات ثابتة) | Cache First — إرجاع من الكاش إذا وجد،否则 من الشبكة |
| `fetch` (بيانات API) | Stale While Revalidate — إرجاع الكاش فورًا، ثم تحديث في الخلفية |
| `fetch` (غير متاح أوفلاين) | إرجاع استجابة احتياطية (offline fallback) |

### تحديث النسخة

عند تغيير ملف `sw.js` (محتوى مختلف)، يتم:
1. تنشيط SW الجديد
2. حذف الكاش القديم
3. تحميل الصفحة من جديد عند next navigation

### مؤشر الاتصال

يستمع SW لحدث `online` ويُطلق حدثًا مخصصًا (`sync-online`) يُستمع له في التطبيق لبدء المزامنة التلقائية.

---

## 3. تسجيل Service Worker في التطبيق

**الملف**: `frontend/src/main.js` أو ملف boot مخصص في `frontend/src/` (يُ決定 أثناء التنفيذ)

```javascript
// تسجيل Service Worker عند فتح التطبيق
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { scope: '/app' })
    .then((registration) => {
      console.log('SW registered:', registration.scope);
    })
    .catch((error) => {
      console.error('SW registration failed:', error);
    });
}
```

### كشف وضع التثبيت (standalone)

```javascript
const isStandalone = window.matchMedia('(display-mode: standalone)').matches
  || navigator.standalone === true;
```

إذا كان `false` وتم فتح التطبيق في المتصفح، تُظهر دعوة "تثبيت التطبيق".

---

## 4. lead إلى التطبيق

- الرابط: `https://<domain>/app`
- قبل التثبيت: يُفتح في المتصفح مع شريط العناوين ودعوة التثبيت
- بعد التثبيت: يُفتح بملء الشاشة (standalone) بدون شريط المتصفح، باسم عربي وألوان الهوية

---

## 5. متطلبات HTTPS

| البيئة | البروتوكول | الملاحظة |
|--------|-----------|---------|
| التطوير المحلي | HTTP | مسموح للاختبار (localhost مستثنى من شرط HTTPS) |
| الإنتاج | HTTPS **إلزامي** | PWA و SW لا يعملان بدون HTTPS على كروم أندرويد |

---

## 6. الملفات الجديدة المطلوبة (تحتاج إذن)

| الملف | المسار | الغرض |
|-------|--------|-------|
| Web App Manifest | `public/manifest.json` | تعريف تطبيق PWA للتثبيت على شاشة الأندرويد |
| أيقونة التطبيق | `public/icons/icon-192.png` | أيقونة الشاشة الرئيسية بألوان الهوية |
| أيقونة التطبيق | `public/icons/icon-512.png` | أيقونة الشاشة الرئيسية بألوان الهوية |

**ملاحظة**: أي ملف جديد (manifest، sw، أيقونات) يحتاج إلى إذن من المالك قبل الإنشاء، مع ذكر الاسم والمسار والسبب.