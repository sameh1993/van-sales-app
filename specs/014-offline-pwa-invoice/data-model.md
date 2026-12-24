# نموذج البيانات: تطبيق المندوب PWA مع فواتير أوفلاين ومزامنة

**Feature**: `014-offline-pwa-invoice` | **Date**: 2026-12-23

> جميع الجداول والأعمدة مذكورة أدناه. التغييرات على `database/schema.sql` تتم عبر ترحيل Idempotent (إضافة فقط، لا حذف أو إعادة تسمية). جميع بيانات الأوفلاين مخزنة في IndexedDB فقط من جانب المتصفح؛ لا جداول جديدة على السيرفر لهذا الغرض.

## 1. التغييرات على جدول `settings` (نموذج EAV)

جدول `settings` موجود بالفعل بنموذج EAV (Scalar Key-Value):

| العمود | النوع | الاستخدام |
|-------|-------|----------|
| `id` | INT UNSIGNED AUTO_INCREMENT PRIMARY KEY | معرف الإعداد |
| `setting_key` | VARCHAR | مفتاح الإعداد (مثل `offline_mode_enabled`) |
| `setting_value` | VARCHAR | قيمة الإعداد (`'0'` = معطل، `'1'` = مفعل) |
| `effective_from` | DATE | تاريخ سريان القيمة |
| `updated_by` | INT | معرف المستخدم المحدث |
| `updated_at` | DATETIME | تاريخ التحديث |
| `UNIQUE(setting_key, effective_from)` | — | قفل تكرار المفتاح بالتاريخ |

**القيمة الحالية**: يُزرع في `database/seed.sql` بتاريخ `2026-01-01` بقيمة `'0'` (معطل). الأدمن يغيّرها عبر شاشة الإعدادات الموجودة (`POST /settings/offline` بصلاحية `offline.toggle`).

**لا يوجد ترحيل بإضافة عمود**: لا تُستخدم عبارة `ALTER TABLE settings ADD COLUMN offline_mode_enabled` — الإعداد موجود كصف في جدول EAV.

## 2. جدول `invoices` (موجود — لا تغيير)

| العمود | النوع | الاستخدام |
|-------|-------|----------|
| `client_uuid` | CHAR(36) NULL | معرف الفاتورة الفريد لمنع التكرار (idempotency) |
| `UNIQUE KEY uq_invoices_client_uuid (client_uuid)` | — | يمنع إنشاء فاتورة مكررة بنفس المعرّف |

لا أعمدة جديدة على `invoices` لهذه الميزة.

## 3. الكيانات المخزنة في IndexedDB (الجانب الأمامي فقط)

قاعدة البيانات: `van-sales-offline` (الإصدار 1، موجود بالفعل في `frontend/src/api/offlineStore.js`)

### `meta` — بيانات التطبيق

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `key` | string (PK) | مفتاح البيانات (`invoice-meta`، `offline_mode_enabled`، `app_version`...) |
| `value` | object | قيمة البيانات |
| `savedAt` | number | وقت الحفظ (epoch ms) |

### `sync_queue` — طابور المزامنة الموحد

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `client_uuid` | string (PK) | معرف العملية الفريد (يمنع التكرار) |
| `type` | string | نوع العملية: `invoice` | `return` | `collection` |
| `payload` | object | بيانات العملية (الفاتورة/المرتجع/التحصيل) |
| `status` | string | `pending` | `synced` | `failed` | `needs_review` |
| `createdAt` | number | وقت الإنشاء المحلي (epoch ms) —ستخدم للترتيب |
| `syncedAt` | number | وقت المزامنة الناجحة |
| `error` | string|null | رسالة الخطأ عند الفشل |

**القاعدة**: المعالجة بترتيب `createdAt` (الأقدم أولًا). فشل المزامنة يُبقي الحالة `failed` مع زر إعادة محاولة يدوي، لا حد أقصى للمحاولات. التعديل على فاتورة معلقة يُحتفظ بنفس `client_uuid` ويُحدّث `payload`.

### `customers` — العملاء المحليون

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | number (PK) | معرف العميل |
| `name` | string | اسم العميل |
| `price_list_id` | number | قائمة الأسعار الخاصة بالعميل |
| `balance` | decimal string | رصيد العميل الحالي |
| `credit_limit` | decimal string|null | حد الائتمان |

### `items` — الأصناف المحلية

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | number (PK) | معرف الصنف |
| `name` | string | اسم الصنف |
| `category_id` | number | معرف التصنيف |
| `unit` | string | وحدة القياس الأساسية |
| `sale_price` | decimal string | سعر البيع الافتراضي |
| `is_active` | boolean | هل الصنف مفعل |

### `categories` — التصنيفات المحلية

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | number (PK) | معرف التصنيف |
| `name` | string | اسم التصنيف |
| `sort_order` | number | ترتيب العرض |
| `is_active` | boolean | هل التصنيف مفعل |

### `prices` — أسعار الأصناف لكل قائمة أسعار

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | string (PK) | معرف القائمة (يُستخدم كمفتاح محلي) |
| `listId` | number | معرف قائمة الأسعار |
| `prices` | object | خريطة `item_id → {price, saleUnit, unitsPerSale}` |

### `promotions` — العروض الفعالة

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | number (PK) | معرف العرض |
| `name` | string | اسم العرض |
| `promotion_type` | string | نوع العرض (`percent_invoice` / `quantity_offer`) |
| `discount_percent` | decimal string|null | نسبة الخصم |
| `discount_value` | decimal string|null | قيمة الخصم |
| `buy_qty` | number|null | كمية الشراء للعرض الكمي |
| `bonus_qty` | number|null | الكمية المجانية |
| `start_date` | string (ISO) | تاريخ البداية |
| `end_date` | string (ISO)| تاريخ النهاية |
| `price_list_id` | number|null | قائمة الأسعار المطبقة عليها |
| `item_id` | number|null | الصنف المطبق عليه |
| `priority` | number | أولوية العرض |
| `is_active` | boolean | هل العرض فعال |

### `stock` — رصيد مخزن المندوب المحلي

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `id` | number (PK) | معرف الصنف |
| `qty` | decimal string | الكمية المتاحة في مخزن المندوب |
| `name` | string | اسم الصنف |
| `unit` | string | وحدة القياس |
| `sale_price` | decimal string | سعر البيع |

### `app_meta` — بيانات التطبيق العامة

| الحقل | النوع | الاستخدام |
|------|-------|----------|
| `key` | string (PK) | مفتاح البيانات (`app_version`، `last_sync_at`، ...) |
| `value` | string | قيمة البيانات |
| `savedAt` | number | وقت الحفظ |

## 4. العلاقات والتحقق

### علاقات IndexedDB (الجانب الأمامي)

- `item_prices` → `items` (via `item_id`)
- `item_prices` → `customers.price_list_id` (logical link)
- `stock` → `items` (via `id`)
- `outstanding_invoices` → `customers` (via `customer_id`)
- `sync_queue.client_uuid` ↔ `invoices.client_uuid` (logical link، لا enforced)

### آليات التحقق (Validation)

1. **تكرار الفاتورة**: `client_uuid` UNIQUE في IndexedDB (`sync_queue`) وفي MySQL (`invoices`) — إعادة الإرسال آمنة (idempotency).
2. **تجاوز الرصيد المحلي**: عند الحفظ محليًا، تُتحقق الكمية من `stock[item_id]`. عند المزامنة، يتحقق السيرفر مرة أخيرة ويمنع البيع فوق الرصيد.
3. **تجاوز الائتمان**: يُسمح محليًا بحدود آخر رصيد معروف. السيرفر يحسم عند المزامنة ويضع الفاتورة `needs_review` إذا تجاوزت.
4. **حالة العميل**: إذا كان العميل متوقفًا، تُوضع الفاتورة `needs_review` عند المزامنة.

### حالات الفاتورة (State Machine)

```
pending → syncing → synced
pending → syncing → failed → pending (إعادة محاولة يدوية)
pending → syncing → needs_review (اختلاف سعر/كمية/عميل/ائتمان)
failed → pending (إعادة محاولة يدوية)
needs_review → (معلقة للمراجعة اليدوية، لا تُحذف)
```

## 5. قيود المحاسبة والتخزين

- لا تغييرات على أعمدة `invoices` القائمة (باستثناء `client_uuid` UNIQUE الموجود بالفعل).
- لا جداول مالية جديدة على السيرفر (لا hard-delete، لا UPDATE على posted entries — مطبق على الفواتير المزامنة فقط).
- الفواتير المزامنة تصبح جزءًا من `invoices` في MySQL وتخضع لقواعد المحاسبة القائمة.
- الفواتير المحلية (غير المزامنة) تُخزّن فقط في IndexedDB (`sync_queue`) حتى تتم المزامنة.
- الطابور موحد للفواتير والمرتجعات والتحصيل عبر حقل `type` في `sync_queue`.

---