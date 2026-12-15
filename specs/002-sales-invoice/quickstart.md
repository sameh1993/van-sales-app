# Quickstart: فاتورة البيع + المحاسبة (002)

دليل تحقق وتشغيل فقط. التفاصيل التصميمية في [data-model.md](./data-model.md) و[contracts/](./contracts/). أوامر التنفيذ الفعلية تخص مرحلة التنفيذ.

## 1. المتطلبات

- Node.js 18+، MySQL/MariaDB، `.env` فيه `DB_HOST/DB_USER/DB_PASSWORD/DB_NAME/SESSION_SECRET/PORT`.
- **لا تعمل على قاعدة أو بورت المالك.** استخدم قاعدة `van_sales_refactor` وبورت `3101`.
- `npm install` منفّذ مسبقًا (لا اعتماديات جديدة في هذه الشريحة).

## 2. تجهيز قاعدة الاختبار

```powershell
$env:TEST_DB_NAME = "van_sales_refactor"
node scripts/reset-test-db.js

# بعد تنفيذ سكربت الترحيل الجديد
$env:DB_NAME = "van_sales_refactor"
node database/migrations/2026-12-08_accounting_core.js
```

**المتوقع**:
- 6 جداول محاسبية جديدة + `items.avg_cost` + `invoice_items.unit_cost`.
- دليل حسابات مزروع، سنة مالية 2026 و12 فترة شهرية مفتوحة.
- `settings` فيه `inventory_cost_method = moving_average` بتاريخ بداية السنة.
- إعادة تشغيل السكربت لا تضيف صفوفًا مكررة ولا تعيد إنشاء الجداول.

## 3. القيد الافتتاحي

```powershell
$env:DB_NAME = "van_sales_refactor"
node scripts/post-opening-balances.js
```

**المتوقع**:
- قيد واحد `JE-2026-000001` بـ `source_type='opening'`.
- تقرير مطابقة في الطرفية: أرصدة العملاء = رصيد `1103`، أرصدة الخزائن = `1109`، تقييم المخزون = `1104 + 1105`.
- تشغيل السكربت مرة ثانية → يرفض ويتوقف (توجد قيود).

## 4. تشغيل السيرفر للاختبار

```powershell
$env:PORT = "3101"
$env:DB_NAME = "van_sales_refactor"
npm start
```

ثم في طرفية أخرى:

```powershell
$env:BASE_URL = "http://127.0.0.1:3101"
```

## 5. سيناريوهات القبول

> استخدم حساب مندوب تجريبي (`sayed.rep` / `123456`). كل السيناريوهات عبر جلسة cookie.

### 5.1 دخول وبيانات الشاشة

```bash
curl -c cookies.txt -X POST "$BASE_URL/login" -d "username=sayed.rep&password=123456"
curl -b cookies.txt "$BASE_URL/api/invoices/meta"
```

**المتوقع**: 200، `custody` أصناف مخزن المندوب فقط بكمية > 0، `customers` نشطون، `prices` لكل شريحة، `openVisits` للمندوب فقط.

### 5.2 فاتورة كاش ثم إقفال الزيارة (قيد مؤجل)

1. `POST /api/invoices/preview` بعميل شريحة معروفة وصنف بكمية 4.
2. تأكد أن `grand_total = subtotal − discount_total` وأن السعر = سعر شريحة العميل (وليس سعرًا مرسلًا).
3. `POST /api/invoices` بنفس الجسم مع `unit_price` مزيف و`discount` مزيف و`promotion_id`.
4. **المتوقع بعد الإنشاء**: 201 + `status = "draft"` + `visit_id`، والمخزون والخزنة والقيد **بلا أي تغيير**، والسعر المحفوظ = سعر الشريحة، والخصم = خصم العرض فقط.
5. `POST /visits/:visit_id/close` (بجلسة المندوب).
6. **المتوقع بعد الإقفال**: 302، زيارة `completed`، فاتورة `active`، المخزن نقص 4، خزنة المندوب زادت بـ `grand_total`، وقيد `source_type='invoice'` متوازن.

**فحص SQL**:

```sql
SELECT SUM(debit) = SUM(credit) AS balanced FROM journal_lines;
SELECT SUM(balance) FROM customers;                          -- = رصيد 1103
SELECT SUM(balance) FROM treasuries WHERE type='rep';        -- = رصيد 1109
SELECT unit_price, discount, unit_cost FROM invoice_items WHERE invoice_id = ?;
SELECT status FROM invoices WHERE id = ?;                    -- draft ثم active بعد الإقفال
```

### 5.3 فاتورة آجل

**المتوقع**: الفاتورة مسودة بلا أثر؛ وبعد إقفال الزيارة `customers.balance` يزيد بـ `grand_total`، خزنة المندوب لا تتغير، القيد مدين `1103` بالطرف `customer`.
تجاوز `credit_limit` → 400 برسالة الحد والمستحق، وصفر تغيير في أي جدول (لا تُنشأ زيارة أصلًا).

### 5.4 رصيد غير كافٍ

كمية أكبر من رصيد العربية → 400 برسالة «المتاح/المطلوب»، ولا صف جديد في `invoices` ولا زيارة ولا `journal_entries`.

### 5.5 عرض كمية (بونص)

**المتوقع**: الفاتورة مسودة، وبعد الإقفال سطر `is_bonus = 1` بسعر صفر، المخزون ناقص بالكمية المدفوعة + البونص، و`COGS` محسوب على الاثنين:
`5101 = Σ (qty + bonus) × unit_cost`.

### 5.6 خصم نسبة

**المتوقع**: `Σ invoice_items.discount = invoices.discount_total`، `4101 = invoices.subtotal`، `4110 = invoices.discount_total` بعد إقفال الزيارة.

### 5.7 مسار EJS لم يتغير

افتح `/invoices/new`، أنشئ فاتورة من الشاشة القديمة، ثم اقفل الزيارة من `/visits/:id`.

**المتوقع**: نفس الرسائل والتوجيه، وتظهر فاتورة برقم `INV-...` بحالة `draft`، وبعد الإقفال تصبح `active` ولها `journal_entry_no` في `journal_entries` (نفس مسار الترحيل).

### 5.8 الواجهة `/app`

```powershell
npm run app:build
```

**المتوقع**: بناء ناجح، ثم فتح `$BASE_URL/app/` بحساب مندوب: شاشة «فاتورة بيع» تعمل، معاينة السيرفر تُحدّث الإجماليات، زر الحفظ يتعطّل أثناء الطلب، رسالة النجاح تذكر أن الفاتورة مسودة تُرحّل عند إقفال الزيارة، وبعد النجاح تظهر الفاتورة في «فواتير اليوم» بحالة «مسودة».

### 5.9 الفحص الآلي

```powershell
node scripts/smoke-test-invoices.js   # على 3101
npm test                              # حارس المعمارية
```

**المتوقع**: كل الفحوص ناجحة، لا 500 في طرفية السيرفر، ورسالة `npm test` تبقى «PASS» للطرفين.

## 6. حالات سلبية يجب أن ترفض

| السيناريو | المتوقع |
|---|---|
| ترحيل نفس الفاتورة مرتين (نفس `source_id`) | خطأ «تم ترحيل هذه الفاتورة بالفعل»، لا قيد ثانٍ |
| إقفال زيارة مرتين | المرة الثانية `alreadyClosed` بلا أي ترحيل إضافي |
| إقفال زيارة بها فاتورة مسودة بلا مخزون كافٍ | فشل الإقفال كاملًا وترجع الزيارة `open` مع كل مستنداتها |
| فاتورة بتاريخ في فترة مقفولة | فشل عند إقفال الزيارة «الفترة المحاسبية مقفولة» |
| مندوب يطلب بيانات مندوب آخر | لا يوجد مدخل يقبل `rep_id`؛ أي محاولة تتجاهل وتُستخدم الجلسة |
| مستخدم غير مندوب يطلب أي نقطة | 403 JSON |
| بلا جلسة | 401 JSON (وSPA يعيد التوجيه إلى `/login`) |
| إرسال سطرين لنفس الصنف | يُدمجان ويُحسبان مرة واحدة |

## 7. تنظيف

```powershell
# إيقاف السيرفر (Ctrl+C)، ثم
Remove-Item cookies.txt
```

لا تُدرج `public/app/` في Git (مستثنى بالفعل)، ولا تحفظ ملفات مؤقتة داخل المشروع.
