# Contract: Collection & Invoice Balance API

**Feature**: `013-multi-item-return-collection` | **Date**: 2026-12-23

## 1. الفاتورة المتاحة للتحصيل — `openInvoices` داخل `GET /api/visits/:id`

لكل فاتورة آجل نشطة (أو مسودة لنفس الزيارة) عليها متبقي > 0:

```json
{
  "id": 44,
  "invoice_no": "INV-2026-000123",
  "invoice_date": "2026-12-14",
  "grand_total": "1000.0000",
  "returned_amount": "200.0000",
  "paid_amount": "0.0000",
  "remaining_amount": "800.0000",
  "payment_status": "partial"
}
```

**القواعد**:
- `remaining_amount = max(0, grand_total − returned_amount − paid_amount)` حيث `returned_amount = Σ invoice_returns غير الملغاة` و`paid_amount` هو المدفوع/المحصّل المرحّل.
- لا تُطرح المرتجعات مرة أخرى في الواجهة أو في الاستعلام؛ السيرفر يعيد القيم النهائية بعد المرتجع.
- معاينة المديونية قبل/بعد في الواجهة تُحسب من `remaining_amount` (قبل) وتنقص مبلغ التخصيص (بعد) للعرض فقط.

## 2. التحصيل — `POST /api/visits/:id/collections`

### الطلب

```json
{
  "customer_id": 7,
  "amount": "800.0000",
  "allocations": [
    { "invoice_id": 44, "amount": "800.0000" }
  ],
  "notes": "تحصيل بعد مرتجع",
  "client_uuid": "550e8400-e29b-41d4-a716-446655440000"
}
```

### قواعد التحقق (السيرفر هو المرجع)

| القاعدة | النتيجة عند المخالفة |
|---|---|
| `amount > 0` ويساوي مجموع `allocations` | 400 برسالة عربية |
| الفاتورة تخص نفس العميل والمندوب ونفس الزيارة إن كانت مسودة | 400/403 |
| `payment_type = 'credit'` (الكاش لا يُحصَّل) | 400 |
| لكل تخصيص: `amount ≤ remaining_amount` بعد خصم كل المرتجعات (غير الملغاة) وأي تحصيلات مسودة أخرى لنفس الفاتورة | 400 برسالة عربية، ولا يُحفظ شيء |
| كل شيء في transaction واحدة مع `FOR UPDATE` على الفواتير | rollback كامل عند الفشل |
| `client_uuid` UUID صالح وidempotent | إعادة الإرسال تعيد نفس السند دون تكرار |

### مثال الرفض

فاتورة `grand_total = 1000` عليها مرتجع `200` (المتبقي `800`) ومحاولة تحصيل `900`:

```json
// HTTP 400
{ "error": "المبلغ أكبر من المتبقي على الفاتورة", "code": "VALIDATION_ERROR" }
```

### النجاح

`200/201`:

```json
{
  "id": 31,
  "receiptNo": "REC-2026-000031",
  "amount": "800.0000",
  "status": "draft"
}
```

## 3. تعديل التحصيل — `PUT /api/visits/:id/collections/:collectionId`

نفس تحقق `POST`، مع استثناء السند الحالي من التحصيلات المسودة عند حساب المتاح. عند كان السند مرحّلًا يُعكس أثره ثم يُعاد تسجيله في transaction واحدة، مع إعادة حساب `paid_amount`/`remaining_amount`/`payment_status` للفواتير المتأثرة.

## 4. رصيد فواتير العميل — `GET /api/invoices/customer/:customerId/with-balance`

(المستخدَم في شاشة/نموذج تحصيل الزيارة)

### المعاملات
- `visit_id` (اختياري): لإظهار فواتير الزيارة المسودة أيضًا.

### الاستجابة

```json
{
  "invoices": [
    {
      "id": 44,
      "invoice_no": "INV-2026-000123",
      "invoice_date": "2026-12-14",
      "grand_total": "1000.0000",
      "returned_amount": "200.0000",
      "paid_amount": "0.0000",
      "remaining_amount": "800.0000",
      "payment_status": "partial"
    }
  ]
}
```

**التغيير المطلوب**: إزالة الخصم الإضافي للمرتجعات من هذه الدالة (الخصم الحالي من `invoice_return_items` عند `visit_id` يسبب خصمًا مزدوجًا) والاعتماد على `invoices.returned_amount`/`remaining_amount` المُحدّثين مركزيًا. لا تُعاد إلا الفواتير التي `remaining_amount > 0`، وبنفس الحقول أعلاه.

## 5. تكامل EJS

- `POST /visits/:id/collections` و`PUT /visits/:id/collections/:collectionId` تستخدمان نفس منطق `collectionModel`؛ رسائل الفلاش عربية.
- `views/visits/view.ejs` يعرض للفواتير القابلة للتحصيل: رقم الفاتورة، التاريخ، الإجمالي، المرتجع، المدفوع، المتبقي، ومبلغ التخصيص، مع معاينة قبل/بعد.
