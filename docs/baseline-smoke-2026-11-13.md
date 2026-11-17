# Baseline — قبل إعادة الهيكلة (routes → services → models)

**التاريخ:** 2026-11-13
**الغرض:** نقطة مرجعية للمقارنة بعد كل مرحلة من إعادة الهيكلة.

## البيئة

- MariaDB 10.11.16 — داتابيز الاختبار `van_sales_refactor`
- الداتابيز مبنية من `database/schema.sql` + `database/seed.sql` (33 جدول، 7 مستخدمين)
- السيرفر: `DB_NAME=van_sales_refactor PORT=3101 node server.js`

## النتيجة

| السكربت | PASS | FAIL |
|---|---:|---:|
| `scripts/smoke-test-15.js` | **67** | **0** |
| `scripts/smoke-test-16.js` | **71** | **0** |

## إعادة إنتاج الـ baseline

```bash
# 1. إعادة بناء داتابيز الاختبار (لا تلمس van_sales_system)
node scripts/reset-test-db.js

# 2. تشغيل السيرفر على داتابيز الاختبار
DB_NAME=van_sales_refactor PORT=3101 node server.js

# 3. تشغيل الفحوصات
BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-15.js
BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-16.js
```

> ملاحظة: السكربتات بتفترض داتابيز **فاضية** (مثلاً `COUNT(invoices) === 2` و `rep stock === 10`).
> تشغيلها على `van_sales_system` اللي فيها بيانات سابقة بيدّي فشل مسبق مش متعلق بالكود.

## الحالة قبل إعادة الهيكلة (للمقارنة)

| القياس | القيمة |
|---|---:|
| `query()` في `routes/` | 149 |
| `getConnection()` في `routes/` | 15 |
| ملفات في `models/` | 1 (`helpers.js` — غير مستخدم) |

## بعد إعادة الهيكلة (2026-11-14)

الطبقات بقت: `routes` (HTTP فقط) → `services` (منطق + transactions) → `models` (SQL فقط).

| القياس | قبل | بعد |
|---|---:|---:|
| `query()` في `routes/` | 149 | **0** |
| `getConnection()` في `routes/` | 15 | **0** |
| `require('../config/db')` في `routes/` | — | **0** |
| ملفات في `models/` | 1 (غير مستخدم) | **22** |
| ملفات في `services/` | — | **16** |

### نتائج الفحص بعد إعادة الهيكلة

| السكربت | PASS | FAIL |
|---|---:|---:|
| `scripts/check-pages.js` (55 صفحة/تقرير) | **55** | **0** |
| `scripts/smoke-test-15.js` | **67** | **0** |
| `scripts/smoke-test-16.js` | **71** | **0** |
| `scripts/smoke-test-visits.js` | **80** | **0** |
| `scripts/check-architecture.js` | **2** | **0** |

### حارس المعمارية

`scripts/check-architecture.js` بيفشل (exit 1) لو ظهر في `routes/` أي SQL أو اتصال داتابيز،
أو ظهر في `services/` أي SQL خام. مناسب للتشغيل في CI أو قبل أي commit:

```bash
npm test                 # نفس الأمر: node scripts/check-architecture.js
npm run check:architecture
```

## الزيارات ومرتجع العميل (2026-11-14)

الزيارة (`visits`) بتربط الفاتورة (`invoices.visit_id`) والمرتجع (`invoice_returns.visit_id`)
اللي بيحصلوا عند نفس العميل في نفس الجولة.

- **فتح زيارة:** المندوب يفتح زيارة من `/visits/new`. لو فيه زيارة مفتوحة لنفس المندوب
  والعميل في نفس اليوم، النظام بيعيد استخدامها بدل ما يفتح واحدة جديدة.
- **الفاتورة:** لو المندوب اختار زيارة، بيتحقق من الملكية والعميل وحالة الزيارة.
  لو ماختارش، النظام بيستخدم/بيفتح زيارة تلقائياً لنفس العميل واليوم.
- **المرتجع:** مربوط بالفاتورة الأصلية وبالزيارة. سعر الوحدة بيتحسب من صافي سطر
  الفاتورة (`line_total / qty`) على السيرفر، مش من الفورم.
  - الكمية المرتجعة لكل سطر ماينفعش تزيد عن `qty - already_returned`.
  - المرتجع الآجل بيخصم من `customers.balance`.
  - المرتجع الكاش بيخرج من خزنة المندوب بحركة `sale_return_cash`.
  - البضاعة بترجع لمخزن المندوب بحركة `sale_return`.
  - كل الخطوات في transaction واحدة، وأي فشل بيرجّع كل حاجة.

### ترحيل قاعدة بيانات موجودة

```bash
node database/migrations/2026-11-14_visits_invoice_returns.js
```

السكربت آمن للتشغيل أكثر من مرة (idempotent) وبيكمّل البيانات القديمة
(`refund_type` من نوع دفع الفاتورة، و`invoice_item_id` لأقرب سطر مطابق).

### فحص الزيارات والمرتجعات

```bash
node scripts/reset-test-db.js
DB_NAME=van_sales_refactor PORT=3101 node server.js
DB_NAME=van_sales_refactor BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-visits.js
```

الفحص بيغطي: فتح زيارة → فاتورة كاش مربوطة بالزيارة → فاتورة آجل بزيارة تلقائية →
رفض زيارة عميل مختلف → مرتجع كاش (خزنة + مخزون + Ledger) → منع الزيادة على الكمية →
منع تكرار المرتجع → مرتجع آجل (رصيد العميل) → قفل الزيارة ومنع التسجيل عليها →
إلغاء زيارة فيها حركات ممنوع.


