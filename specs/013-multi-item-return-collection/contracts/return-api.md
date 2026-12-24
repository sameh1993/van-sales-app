# Contract: Returns API (Vue/Quasar `/app` ↔ `/api`)

**Feature**: `013-multi-item-return-collection` | **Date**: 2026-12-23

## `GET /api/visits/:id`

المصدر: `controllers/visitsApiController.js` → `visitModel.detail(id)`.

### الاستجابة (الحقول ذات الصلة بالميزة)

```json
{
  "visit": { "id": 12, "rep_id": 3, "customer_id": 7, "status": "open" },
  "invoices": [ /* فواتير الزيارة */ ],
  "returns": [
    {
      "id": 5,
      "return_no": "RET-2026-000005",
      "invoice_id": 44,
      "invoice_no": "INV-2026-000123",
      "invoice_date": "2026-12-14",
      "invoice_grand_total": "1000.0000",
      "invoice_remaining_amount": "800.0000",
      "status": "draft",
      "refund_type": "credit",
      "grand_total": "200.0000",
      "lines": [
        {
          "id": 9,
          "invoice_item_id": 101,
          "item_id": 5,
          "item_name": "صنف أ",
          "qty": "1.00",
          "unit_price": "200.0000",
          "line_total": "200.0000"
        }
      ]
    }
  ],
  "returnableLines": [
    {
      "invoice_id": 44,
      "invoice_no": "INV-2026-000123",
      "invoice_date": "2026-12-14",
      "invoice_grand_total": "1000.0000",
      "invoice_remaining_amount": "800.0000",
      "invoice_item_id": 101,
      "item_id": 5,
      "name": "صنف أ",
      "qty": "5.00",
      "returned_qty": "1.00",
      "remaining_qty": "4.00",
      "sale_unit": "علبة",
      "unit_price": "200.0000",
      "line_total": "1000.0000"
    }
  ]
}
```

> `returned_qty`/`remaining_qty` لكل سطر يُحسبان من المرتجعات غير الملغاة مع **استثناء المرتجع الجاري تعديله** (يمكن للسيرفر إرجاع قائمة `returnableLines` بدون استثناء، وعلى الواجهة إضافة كميات المرتجع الحالي عند التعديل، أو توفير معامل `?exclude_return_id=` — يُفضّل الحل في السيرفر لتجنب أخطاء الحساب).

## `POST /api/visits/:id/returns`

إنشاء إشعار مرتجع متعدد الأصناف داخل زيارة مفتوحة.

### الصلاحية
`visit.create` (المندوب صاحب الزيارة/الفاتورة؛ النطاق مفروض في السيرفر).

### الطلب

```json
{
  "invoice_id": 44,
  "items": [
    { "invoice_item_id": 101, "qty": 2 },
    { "invoice_item_id": 102, "qty": 1 },
    { "invoice_item_id": 103, "qty": 0 }
  ],
  "notes": "ملاحظة اختيارية",
  "client_uuid": "550e8400-e29b-41d4-a716-446655440000"
}
```

### قواعد التحقق

| القاعدة | رسالة/نتيجة |
|---|---|
| `invoice_id` int ≥ 1 وضمن نطاق المندوب/الزيارة | 400/403 برسالة عربية |
| `items` مصفوفة 1..50 | 400 «يجب إضافة أصناف للمرتجع» |
| كل `invoice_item_id` int ≥ 1 | 400 |
| `qty` ≥ 0 (يُسمح بالصفر ويُتجاهل) | 400 للقيم السالبة/غير الرقمية |
| بعد تجاهل الصفر: يوجد سطر واحد على الأقل > 0 | 400 «يجب إدخال كمية لسطر واحد على الأقل» |
| لا تكرار لنفس `invoice_item_id` | 400 برسالة عربية |
| `qty ≤ invoice_item.qty − already_returned` | 400 يذكر اسم الصنف والكمية المتاحة |
| `invoice.payment_type` يحدد `refund_type` | لا يُقبل من الطلب |
| سعر الوحدة/الضريبة من الفاتورة الأصلية | أي `unit_price`/`line_total` في الطلب يُتجاهل |
| `client_uuid` UUID صالح (إن أُرسل) | 400 |
| كل شيء داخل transaction واحدة؛ أي فشل = rollback كامل | لا سجلات جزئية |

### الاستجابة

`201 Created`:

```json
{
  "returnId": 15,
  "returnNo": "RET-2026-000015",
  "grandTotal": "200.0000",
  "status": "draft"
}
```

- إعادة إرسال نفس `client_uuid` لنفس المندوب: `200` بنفس `returnId`/`returnNo` دون إنشاء سجل جديد.
- أخطاء التشغيل: `400` (بيانات) / `403` (نطاق/صلاحية) / `404` (زيارة/فاتورة غير موجودة) بالشكل `{ "error": "رسالة عربية", "code": "..." }`.

## `PUT /api/visits/:id/returns/:returnId`

تعديل مرتجع قائم (في زيارة مفتوحة). نفس شكل `items` والتحقق، مع استثناء المرتجع الحالي من حساب `already_returned` لكل سطر.

### الاستجابة

`200 OK`:

```json
{
  "returnId": 15,
  "returnNo": "RET-2026-000015",
  "grandTotal": "180.0000",
  "status": "draft"
}
```

السلوك: عكس أثر السطور القديمة (إن كان المرتجع نشطًا) ثم تسجيل السطور الجديدة، وإعادة حساب مستحق الفاتورة، كل ذلك في transaction واحدة.

## الأخطاء الشائعة (عربية)

- «يجب إدخال كمية لسطر واحد على الأقل»
- «لا يمكن تكرار نفس صنف الفاتورة في نفس المرتجع»
- «الكمية المرتجعة أكبر من المتاح للصنف "..."، المتاح X»
- «الفاتورة غير موجودة أو لا تتبع هذا المندوب»
