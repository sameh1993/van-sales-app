# Contract: Journal Posting (داخلي)

**Feature**: 002-sales-invoice | **الطبقة**: `models/accountingModel.js` (يُستدعى من الموديلات فقط)

هذا عقد داخلي بين `models/invoiceModel.js` و`models/accountingModel.js`، وبين أي موديل مستقبلي (مرتجع/تحصيل/استلام). لا تستدعيه `routes/` ولا `controllers/`.

## 0. متى يُرحّل قيد البيع

حسب `PROJECT_CONTEXT.md` 1.9، **إنشاء الفاتورة لا يُرحّل شيئًا**: `POST /api/invoices` (و`POST /invoices` في EJS) يحفظ `invoices` + `invoice_items` بحالة `draft` فقط، مع Snapshot لسعر البيع والتكلفة.

الترحيل يحدث في `visitModel.close` داخل transaction واحدة بالترتيب:

1. `invoiceModel.postDraftsForVisit`: المخزون، الخزنة/رصيد العميل، قيد البيع و`COGS`، ثم `invoices.status='active'`.
2. `collectionModel.postDraftsForVisit`: تخصيص التحصيلات، الخزنة، رصيد العميل، قيد التحصيل.
3. `invoiceReturnModel.postDraftsForVisit`: إرجاع المخزون، رد النقدية/خصم رصيد العميل، قيد المرتجع و`COGS` العكسي.

أي فشل في أي خطوة يرجّع الزيارة كلها (`open`) مع كل مستنداتها.

## 1. التوقيع

```js
postEntry(conn, {
  entryDate,        // 'YYYY-MM-DD' أو Date
  description,      // نص عربي يصف المصدر
  sourceType,       // 'invoice' | 'opening' | ...
  sourceId,         // رقم المستند
  eventType,        // 'sale' | 'opening' | ...
  createdBy,        // users.id
  lines: [
    {
      accountCode: '1109',       // كود الحساب (leaf)
      debit: '950.0000',         // أو credit، لا الاثنان
      credit: '0',
      partyType: 'rep_treasury', // null | 'customer' | 'rep_treasury'
      partyId: 1,                // مطلوب مع partyType
      description: 'فاتورة كاش INV-...' // اختياري
    }
  ]
})
// → { entryId, entryNo }
```

`saleLines` (في `models/invoiceAccountingModel.js`) هو المسؤول عن بناء السطور من بيانات الفاتورة، وليس `accountingModel`.

## 2. ضمانات `postEntry`

1. **الفترة**: يقرأ الفترة المطابقة لـ `entryDate` (`FOR UPDATE`) مع السنة المالية. غير موجودة أو `closed` → رمي خطأ عربي.
2. **الحسابات**: يجلب كل `accounts` بالأكواد المطلوبة مرة واحدة، ويرفض أي كود غير موجود أو `is_postable = 0` أو `is_active = 0`.
3. **الأطراف**: `party_type` مسموح فقط مع `1103` (`customer`) و`1109` (`rep_treasury`) في هذه الشريحة؛ أي استخدام آخر → خطأ.
4. **السطور**: تُحذف السطور التي `debit = 0 AND credit = 0` قبل التحقق (مثال: ضريبة صفر، خصم صفر). يجب أن يتبقى سطران على الأقل.
5. **الشكل**: كل سطر `debit XOR credit`، والقيم غير سالبة، وبمقياس ≤ 4 خانات.
6. **التوازن**: `SUM(debit) = SUM(credit)` بمقياس 4 وبـ BigInt (`lib/money`). أي فرق → خطأ، ولا `INSERT`.
7. **الترحيل المزدوج**: فحص `journal_entries` بنفس `(source_type, source_id, event_type)` `FOR UPDATE` → وُجد → خطأ «تم ترحيل هذه الفاتورة بالفعل». والفهرس الفريد خط الدفاع الثاني.
8. **الترقيم**: `JE-YYYY-NNNNNN` من `document_sequences` داخل نفس الـ transaction.
9. **الإدراج**: رأس القيد ثم السطور بـ `line_no` تسلسلي. لا تعديل ولا حذف بعد ذلك.
10. **الاتساق**: لا يبدأ/ينهي transaction بنفسه؛ يعمل داخل transaction المستدعي فقط.

## 3. سطور قيد البيع

`quotes` = نصوص عشرية.

| الحالة | الحساب | مدين | دائن | طرف |
|---|---|---|---|---|
| كاش | `1109` | `grand_total` | — | `rep_treasury` / `treasuries.id` |
| آجل | `1103` | `grand_total` | — | `customer` / `customers.id` |
| خصم > 0 | `4110` | `discount_total` | — | — |
| إيراد | `4101` | — | `subtotal` | — |
| ضريبة > 0 | `2102` | — | `tax_total` | — |
| تكلفة | `5101` | `cogs` | — | — |
| مخزون المناديب | `1105` | — | `cogs` | — |

- `cogs = Σ (qty + bonus_qty) × unit_cost`، و`unit_cost` من `items.avg_cost` أو `purchase_price` حسب الإعداد.
- `grand_total + discount_total = subtotal + tax_total` يجب أن يتحقق؛ وإلا خطأ برمجي.
- السطور الصفرية لا تُدرج (لا سطر ضريبة صفر، لا سطر خصم صفر).
- الوصف: `فاتورة بيع كاش INV-2026-000012 - سوبر ماركت`.

## 4. أنماط الخطأ (عربية، تُعرض للمستخدم)

| الحالة | الرسالة |
|---|---|
| لا فترة | `لا توجد فترة محاسبية لهذا التاريخ` |
| فترة مقفولة | `الفترة المحاسبية مقفولة` |
| سنة مقفولة | `السنة المالية مقفولة` |
| حساب غير قابل للترحيل | `الحساب 1103 غير قابل للترحيل (حساب أب)` |
| قيد غير متوازن | `القيد غير متوازن: مدين X مقابل دائن Y` |
| ترحيل مكرر | `تم ترحيل هذه الفاتورة بالفعل` |
| طرف غير صالح | `نوع الطرف غير مسموح على الحساب 4101` |

## 5. مخرجات التحقق بعد كل ترحيل

```sql
-- توازن كل قيد
SELECT journal_entry_id, SUM(debit) d, SUM(credit) c
FROM journal_lines GROUP BY journal_entry_id HAVING d <> c;   -- يجب أن يكون فارغًا

-- توازن الدفتر
SELECT SUM(debit), SUM(credit) FROM journal_lines;            -- متساويان

-- مطابقة المراقبة مع الأرصدة الفرعية
SELECT SUM(balance) FROM customers;                            -- = رصيد 1103
SELECT SUM(balance) FROM treasuries WHERE type='rep';          -- = رصيد 1109
```

## 6. خارج العقد

- إقفال الفترة/السنة، قيد العكس، تقارير القوائم المالية، ترحيل المشتريات/أذون الإضافة (دين `TODO(PURCHASE_POSTING)`).
- قيود المرتجعات والتحصيلات تُرحّل بنفس `postEntry` في `invoiceReturnModel` و`collectionModel` عند إقفال الزيارة، وتُراجع مع `002` كنطاق توسّع.
- أي تعديل على قيد مرحّل (`UPDATE`/`DELETE`) ممنوع منعًا مطلقًا.
