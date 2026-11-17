# برومبت جاهز: ترتيب ملفات المشروع على MVC

الملف ده فيه الكلام اللي بتقوله للـ agent عشان يرتّب المشروع بدون ما يكسره.
انسخ القسم «البرومبت الكامل» في الشات، أو قول:

```text
@docs/AGENT_PROMPT_MVC.md نفّذ البرومبت ده
```

---

## جملة قصيرة (لو مستعجل)

```text
حمّل skill mvc-architecture، وبعدين راجع المشروع وارتّبه على routes → services → models
بدون أي تغيير في السلوك. خطوة واحدة في المرة، وبعد كل خطوة شغّل npm test
و smoke tests على داتابيز اختبار (DB_NAME=van_sales_refactor, PORT=3101).
لو أي فحص فشل، ارجع للخطوة اللي قبلها. متلمسش van_sales_system.
```

---

## البرومبت الكامل

```text
المهمة: ترتيب هيكل المشروع على MVC (routes → services → models → database)
من غير أي تغيير في السلوك أو في الأرقام أو في شكل الشاشات.

قبل ما تبدأ:
1. اقرأ AGENTS.md و PROJECT_CONTEXT.md (قسم 1.5 ملزم).
2. حمّل skill mvc-architecture وطبّق كل قواعده.
3. خد baseline: npm test + node scripts/reset-test-db.js + سيرفر على 3101
   + scripts/check-pages.js + scripts/smoke-test-15.js + scripts/smoke-test-16.js
   + scripts/smoke-test-visits.js. سجّل النتيجة عشان تقارن بعد كل خطوة.

خريطة الطبقات (القاعدة الذهبية، الاتجاه نازل بس):
- routes/   : HTTP فقط. req/res، validation شكلي، flash، redirect، render،
              واستدعاء model للقراءة البسيطة أو service لأي كتابة.
              ممنوع: SQL، getConnection، require('../config/db')، حساب فلوس.
- services/ : منطق العمل + transactions (getConnection/begin/commit/rollback/release
              في finally). ممنوع: SQL خام، req/res، render.
- models/   : كل SQL. db(conn).query ببارامترات فقط. ممنوع: منطق عمل، حسابات،
              req/res، استدعاء service أو route.
- views/    : EJS عرض فقط. ممنوع استعلامات أو قرارات صلاحيات.
- middleware/: auth بس. config/: إعدادات بس.

قواعد إلزامية:
- كل جدول في database/schema.sql لازم يكون له model، وأي SQL على جدول يتكتب
  جوه الـ model بتاعه فقط (مفيش controllers/ في المشروع؛ الراوت هو الـ controller).
- أي كتابة (حتى UPDATE بسيط) تمر على service، وأي كتابة على أكتر من جدول = transaction واحدة
  والـ conn بيتبعت لكل model وبيتعمل release في finally.
- الفلوس strings وبتتحسب بـ services/money.js. ممنوع parseFloat/Number على مبالغ ledger.
- رسائل الخطأ بالعربي من الـ service، والراوت يمسكها ويعمل flash + redirect.
- الفلترة بالصلاحيات (repId) بتوصل للـ model كبارامتر؛ الـ model مبيقرأش الجلسة.
- views عربية RTL بـ include layout/header و footer مع pageTitle و active مطابق للـ header.

طريقة التنفيذ (مهم):
- خطوة واحدة في المرة، وكل خطوة نقل حرفي: نفس الاستعلام، نفس الترتيب، نفس الأسماء.
- ممنوع تخلط «نقل كود» مع «تحسين/إعادة تسمية/تغيير تصميم». التحسين في خطوة منفصلة بعد نجاح الفحوصات.
- بعد كل خطوة: npm test + الفحوصات اللي فوق. لو أي 500 أو FAIL جديد → ارجع فورًا.
- متعملش model فاضي من غير مستهلك، ومتلمسش سكربتات أو داتابيز المستخدم (van_sales_system).
- متضيفش dependency أو test framework جديد.

الترتيب المقترح للشغل:
1. جرد: قائمة routes/services/models + أي كسر للطبقات + أي جدول بدون model +
   أي راوت إداري ناقص requireRole + أي كود ميت (ملفات/دوال مش مستخدمة).
2. عرض الجرد عليّ في جدول صغير قبل أي تعديل، واستنى موافقتي.
3. صلّح كسور الطبقات من الأوضح للأغمض، خطوة خطوة.
4. نظّف التسمية والملفات الميتة في خطوة أخيرة منفصلة.
5. شغّل كل الفحوصات وتأكد إن الأرقام هي هي بتاعة البداية.

شكل التقرير النهائي:
- جدول: إيه اتنقل، من فين، لفين، وليه.
- نتيجة npm test والفحوصات قبل/بعد.
- أي حاجة لقيتها ومحتاجة قرار مني (متقررهاش لوحدك).
```

---

## إزاي تتأكد إن الشغل صح (أنت بنفسك)

```powershell
# 1. حارس الطبقات: لازم PASS
npm test

# 2. مفيش SQL في routes ولا في services
Select-String -Path routes/*.js   -Pattern '\.query\(|getConnection\('
Select-String -Path services/*.js -Pattern 'SELECT |INSERT INTO|UPDATE |DELETE FROM'

# 3. مفيش models بتستدعي services/routes (الاتجاه لازم يكون نازل)
Select-String -Path models/*.js -Pattern "require\('\.\./(services|routes)"

# 4. مفيش جدول من غير model
$tables = Select-String -Path database/schema.sql -Pattern '^CREATE TABLE\s+(\w+)' |
  ForEach-Object { $_.Matches[0].Groups[1].Value }
$used = Select-String -Path models/*.js -Pattern '(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)' -AllMatches |
  ForEach-Object { $_.Matches | ForEach-Object { $_.Groups[1].Value } } | Sort-Object -Unique
$tables | Where-Object { $used -notcontains $_ }
```

> ملاحظة: `warehouse_balance_snapshots` استثناء معروف (مفيش كود بيقرأ/يكتب فيه لسه).
> أول ما يتضاف كود عليه، يتعمل `warehouseSnapshotModel` في نفس التغيير.

---

## ملاحظات على حالة المشروع الحالية

- `npm test` بيعدّي: الطبقات سليمة، مفيش SQL في `routes/` ولا `services/`.
- `routes/` هو الـ controller، ومفيش `controllers/` — ده الصح في المشروع ده.
- تسمية غير موحّدة بس (مش كسر طبقات): `services/repAssets.js` و `services/pricing.js`
  و `services/money.js` من غير لاحقة `Service`، بينما الباقي زي `invoiceService.js`.
  توحيدها تحسين اختياري في خطوة منفصلة، وبتلمس `require` في أكتر من ملف.
