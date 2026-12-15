/**
 * فحص سريع لتدفقات التسعير والعروض (قسم 1.6).
 * التشغيل بعد تشغيل السيرفر: node scripts/smoke-test-16.js
 *
 * السكربت بيهيّئ رصيد بضاعة في مخزن المندوب عن طريق stockService
 * (نفس مسار الحركة الحقيقي) عشان يبقى الـ Ledger متسق.
 */
const mysql = require('mysql2/promise');
const money = require('../services/money');
const stock = require('../services/stockService');
const { createTestClient } = require('./testClient');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}
function eqMoney(actual, expected) {
  return actual !== null && actual !== undefined && money.isZero(money.sub(actual, expected));
}

let db;

async function main() {
  db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'van_sales_system',
    dateStrings: true
  });
  const q = async (sql, params = []) => (await db.query(sql, params))[0];
  const one = async (sql, params = []) => (await q(sql, params))[0];

  // ترحيل الفاتورة يتم عند إقفال الزيارة (PROJECT_CONTEXT 1.9)
  async function closeVisitOf(invoiceId, client) {
    const row = await one('SELECT visit_id FROM invoices WHERE id=?', [invoiceId]);
    if (!row || !row.visit_id) throw new Error(`الفاتورة ${invoiceId} غير مرتبطة بزيارة`);
    const visitId = Number(row.visit_id);
    const res = await client.post('/visits/' + visitId + '/close', {});
    if (res.status !== 302) throw new Error(`تعذر إقفال الزيارة ${visitId}: ${res.status}`);
    const visit = await one('SELECT status FROM visits WHERE id=?', [visitId]);
    if (!visit || visit.status !== 'completed') {
      throw new Error(`إقفال الزيارة ${visitId} لم ينجح (الحالة: ${visit && visit.status})`);
    }
    return visitId;
  }

  const REP_WAREHOUSE = 2;   // مخزن المندوب sayed.rep
  const REP_TREASURY = 2;    // خزنة المندوب sayed.rep
  const REP2_WAREHOUSE = 3;  // مخزن المندوب mahmoud.rep
  const REP2_TREASURY = 3;   // خزنة المندوب mahmoud.rep

  // تجهيز رصيد كافٍ من الأصناف المستخدمة في الفحص لكل مندوب
  try {
    await db.beginTransaction();
    for (const [itemId, qty] of [[3, 60], [5, 40], [1, 20], [2, 10]]) {
      await stock.applyMove(db, {
        warehouseId: REP_WAREHOUSE, itemId, direction: 'in', qty,
        type: 'issue_in', refTable: 'smoke_test_16', refId: 1
      });
    }
    for (const [itemId, qty] of [[5, 40], [1, 20], [2, 10]]) {
      await stock.applyMove(db, {
        warehouseId: REP2_WAREHOUSE, itemId, direction: 'in', qty,
        type: 'issue_in', refTable: 'smoke_test_16', refId: 2
      });
    }
    await db.commit();
  } catch (err) {
    await db.rollback();
    throw err;
  }

  const admin = createTestClient(BASE);
  const rep = createTestClient(BASE);
  const rep2 = createTestClient(BASE);
  const acc = createTestClient(BASE);
  const finance = createTestClient(BASE);

  // مدير مالي تجريبي للفحص (كلمة المرور 123456 مثل باقي حسابات الـ seed)
  const fmUser = await one("SELECT id FROM users WHERE username='finance.manager'");
  if (!fmUser) {
    await q(
      'INSERT INTO users (name, phone, username, password_hash, role) VALUES (?,?,?,?,?)',
      ['مدير مالي', null, 'finance.manager', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'finance_manager']
    );
  }

  console.log('\n[تسجيل الدخول]');
  check('admin login', (await admin.login('admin')).status === 302);
  check('rep login', (await rep.login('sayed.rep')).status === 302);
  check('rep2 login', (await rep2.login('mahmoud.rep')).status === 302);
  check('accountant login', (await acc.login('ahmed.acc')).status === 302);
  check('finance manager login', (await finance.login('finance.manager')).status === 302);

  console.log('\n[بيانات الشرائح والعروض]');
  const listCount = await one('SELECT COUNT(*) c FROM price_lists');
  const priceCount = await one('SELECT COUNT(*) c FROM item_prices');
  check('5 شرائح أسعار على الأقل', Number(listCount.c) >= 5, String(listCount.c));
  check('24 سعر صنف/شريحة على الأقل', Number(priceCount.c) >= 24, String(priceCount.c));
  const halfList = await one("SELECT id FROM price_lists WHERE code='half_wholesale'");
  check('شريحة نصف جملة موجودة', !!halfList);
  const noList = await one('SELECT COUNT(*) c FROM customers WHERE price_list_id IS NULL');
  check('كل العملاء لهم شريحة', Number(noList.c) === 0, String(noList.c));
  const retailPromo = await one("SELECT * FROM promotions WHERE code='RETAIL5'");
  const hyperPromo = await one("SELECT * FROM promotions WHERE code='HYPER10'");
  const teaPromo = await one("SELECT * FROM promotions WHERE code='TEA5+1'");
  check('العروض التجريبية موجودة', !!(retailPromo && hyperPromo && teaPromo));

  console.log('\n[صفحات التسعير والصلاحيات]');
  for (const p of ['/price-lists', '/price-lists/new', '/price-lists/2/edit', '/promotions', '/promotions/new']) {
    check('admin ' + p + ' 200', (await admin.get(p)).status === 200);
  }
  const promoEdit = await admin.get('/promotions/' + teaPromo.id + '/edit');
  check('admin promo edit 200', promoEdit.status === 200);
  check('rep invoices list 200', (await rep.get('/invoices')).status === 200);
  check('admin customers list 200', (await admin.get('/customers')).status === 200);
  check('admin customer form (price list select) 200', (await admin.get('/customers/new')).status === 200);
  check('rep blocked from price lists', (await rep.get('/price-lists')).status === 302);
  check('rep blocked from promotions', (await rep.get('/promotions')).status === 302);
  check('accountant blocked from price lists', (await acc.get('/price-lists')).status === 302);
  check('accountant blocked from promotions', (await acc.get('/promotions')).status === 302);
  check('finance manager price lists 200', (await finance.get('/price-lists')).status === 200);
  check('finance manager price list edit 200', (await finance.get('/price-lists/2/edit')).status === 200);
  check('finance manager blocked from promotions', (await finance.get('/promotions')).status === 302);
  check('finance manager reports 200', (await finance.get('/reports')).status === 200);
  check('finance manager cash remittances blocked (no confirm permission)',
    (await finance.get('/cash-remittances')).status === 302);
  check('finance manager customers blocked (no customer.manage)',
    (await finance.get('/customers')).status === 302);

  console.log('\n[سعر شريحة التجزئة + عرض نسبة + Snapshot]');
  const priceItem3Retail = await one(
    "SELECT price FROM item_prices WHERE item_id=3 AND price_list_id=2");
  const stock3Before = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=3', [REP_WAREHOUSE]);
  const trBefore = await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY]);

  // نحاول نغش ونبعت سعر من الفورم - لازم السيرفر يتجاهله
  const invC = await rep.post('/invoices', {
    customer_id: '3', payment_type: 'cash',
    item_id: ['3'], qty: ['2'], unit_price: ['1'], price: ['1']
  });
  check('فاتورة التجزئة اتحفظت', invC.status === 302);
  const invoiceC = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const lineC = await one('SELECT * FROM invoice_items WHERE invoice_id=?', [invoiceC.id]);

  const subtotalC = money.round(money.mulQty(priceItem3Retail.price, 2), 2);
  const discountC = money.percentOf(subtotalC, retailPromo.discount_percent);
  const grandC = money.sub(subtotalC, discountC);

  check('سعر البيع من شريحة التجزئة (مش من الفورم)',
    eqMoney(lineC.unit_price, priceItem3Retail.price),
    `form=1 db=${lineC.unit_price} expected=${priceItem3Retail.price}`);
  check('الإجمالي قبل الخصم صح', eqMoney(invoiceC.subtotal, subtotalC),
    `${invoiceC.subtotal} vs ${subtotalC}`);
  check('خصم 5% على الصافي', eqMoney(invoiceC.discount_total, discountC),
    `${invoiceC.discount_total} vs ${discountC}`);
  check('إجمالي الفاتورة بعد الخصم', eqMoney(invoiceC.grand_total, grandC),
    `${invoiceC.grand_total} vs ${grandC}`);
  check('العرض المسجل هو خصم التجزئة', Number(invoiceC.promotion_id) === Number(retailPromo.id),
    String(invoiceC.promotion_id));
  await closeVisitOf(invoiceC.id, rep);
  const stock3After = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=3', [REP_WAREHOUSE]);
  check('خصم 2 من مخزن المندوب بعرض النسبة',
    Number(stock3Before.qty) - Number(stock3After.qty) === 2,
    `${stock3Before.qty} -> ${stock3After.qty}`);
  const trAfter = await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY]);
  check('خزنة المندوب استلمت الصافي',
    eqMoney(money.sub(trAfter.balance, trBefore.balance), grandC),
    `${trBefore.balance} -> ${trAfter.balance}`);

  console.log('\n[أفضل عرض واحد: عرض كمية يتفوق على نسبة الهايبر]');
  const teaPrice = await one(
    "SELECT price FROM item_prices WHERE item_id=5 AND price_list_id=4");
  const stock5Before = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=5', [REP2_WAREHOUSE]);
  const invD = await rep2.post('/invoices', {
    customer_id: '4', payment_type: 'cash', item_id: ['5'], qty: ['5']
  });
  check('فاتورة الهايبر اتحفظت', invD.status === 302);
  const invoiceD = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const linesD = await q('SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY is_bonus, id', [invoiceD.id]);
  const paidD = linesD.find(l => !l.is_bonus);
  const bonusD = linesD.find(l => l.is_bonus);
  const subtotalD = money.round(money.mulQty(teaPrice.price, 5), 2);

  check('إجمالي قبل الخصم (بدون تراكم)', eqMoney(invoiceD.subtotal, subtotalD),
    `${invoiceD.subtotal} vs ${subtotalD}`);
  check('مفيش خصم نسبة اتطبق مع عرض الكمية', eqMoney(invoiceD.discount_total, '0'),
    invoiceD.discount_total);
  check('الصافي = الإجمالي', eqMoney(invoiceD.grand_total, subtotalD), invoiceD.grand_total);
  check('العرض المطبق هو عرض الشاي', Number(invoiceD.promotion_id) === Number(teaPromo.id),
    String(invoiceD.promotion_id));
  check('سطر الكمية المجانية موجود', !!bonusD, JSON.stringify(linesD));
  check('الكمية المجانية = 1', bonusD && Number(bonusD.qty) === 1, bonusD && bonusD.qty);
  check('سعر الكمية المجانية صفر', bonusD && money.isZero(bonusD.unit_price), bonusD && bonusD.unit_price);
  check('السطر المدفوع بسعر شريحة الهايبر', paidD && eqMoney(paidD.unit_price, teaPrice.price),
    paidD && paidD.unit_price);
  await closeVisitOf(invoiceD.id, rep2);
  const stock5AfterD = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=5', [REP2_WAREHOUSE]);
  check('المخزون نزل بالمدفوع + المجاني (6)',
    Number(stock5Before.qty) - Number(stock5AfterD.qty) === 6,
    `${stock5Before.qty} -> ${stock5AfterD.qty}`);

  console.log('\n[توزيع خصم النسبة على أكتر من سطر]');
  const hyper1 = await one("SELECT price FROM item_prices WHERE item_id=1 AND price_list_id=4");
  const hyper2 = await one("SELECT price FROM item_prices WHERE item_id=2 AND price_list_id=4");
  const invE = await rep2.post('/invoices', {
    customer_id: '4', payment_type: 'cash',
    item_id: ['1', '2'], qty: ['4', '1']
  });
  check('فاتورة السطرين اتحفظت', invE.status === 302);
  const invoiceE = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  check('الفاتورة الجديدة هي الأخيرة', Number(invoiceE.id) > Number(invoiceD.id),
    `${invoiceD.id} -> ${invoiceE.id}`);
  const linesE = await q('SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id', [invoiceE.id]);
  const subtotalE = money.round(
    money.add(money.mulQty(hyper1.price, 4), money.mulQty(hyper2.price, 1)), 2);
  const discountE = money.percentOf(subtotalE, hyperPromo.discount_percent);
  const grandE = money.sub(subtotalE, discountE);

  check('إجمالي السطرين صح', eqMoney(invoiceE.subtotal, subtotalE),
    `${invoiceE.subtotal} vs ${subtotalE}`);
  check('خصم الهايبر 10% صح', eqMoney(invoiceE.discount_total, discountE),
    `${invoiceE.discount_total} vs ${discountE}`);
  check('الصافي صح', eqMoney(invoiceE.grand_total, grandE),
    `${invoiceE.grand_total} vs ${grandE}`);
  const sumLineDiscount = linesE.reduce((s, l) => money.add(s, l.discount), '0.0000');
  const sumLineTotal = linesE.reduce((s, l) => money.add(s, l.line_total), '0.0000');
  check('مجموع خصم السطور = خصم الفاتورة', eqMoney(sumLineDiscount, invoiceE.discount_total),
    `${sumLineDiscount} vs ${invoiceE.discount_total}`);
  check('مجموع صافي السطور = صافي الفاتورة', eqMoney(sumLineTotal, invoiceE.grand_total),
    `${sumLineTotal} vs ${invoiceE.grand_total}`);
  check('كل سطر خصمه أقل من إجماليه',
    linesE.every(l => money.gte(l.line_total, '0')));
  await closeVisitOf(invoiceE.id, rep2);

  console.log('\n[منع البيع لو الكمية المجانية تكسر المخزون]');
  const invCountBefore = await one('SELECT COUNT(*) c FROM invoices');
  const stock5Now = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=5', [REP2_WAREHOUSE]);
  const attemptQty = String(Number(stock5Now.qty));
  const invF = await rep2.post('/invoices', {
    customer_id: '4', payment_type: 'cash', item_id: ['5'], qty: [attemptQty]
  });
  const invCountAfter = await one('SELECT COUNT(*) c FROM invoices');
  check('الفاتورة اترفضت (المدفوع + المجاني > المتاح)',
    Number(invCountAfter.c) === Number(invCountBefore.c),
    `${invCountBefore.c} -> ${invCountAfter.c}`);
  check('الرفض بإعادة توجيه', invF.status === 302);

  console.log('\n[عرض الكمية مع شريحة التجزئة: 10 -> 2 مجاناً]');
  const retailTea = await one("SELECT price FROM item_prices WHERE item_id=5 AND price_list_id=2");
  const stock5BeforeG = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=5', [REP_WAREHOUSE]);
  const invG = await rep.post('/invoices', {
    customer_id: '3', payment_type: 'cash', item_id: ['5'], qty: ['10']
  });
  check('فاتورة التجزئة (شاي) اتحفظت', invG.status === 302);
  const invoiceG = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const linesG = await q('SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY is_bonus', [invoiceG.id]);
  const bonusG = linesG.find(l => l.is_bonus);
  const subtotalG = money.round(money.mulQty(retailTea.price, 10), 2);
  check('الكمية المجانية = 2', bonusG && Number(bonusG.qty) === 2, bonusG && bonusG.qty);
  check('العرض الأفضل هو الشاي مش 5% تجزئة',
    Number(invoiceG.promotion_id) === Number(teaPromo.id), String(invoiceG.promotion_id));
  check('مفيش خصم نسبة', eqMoney(invoiceG.discount_total, '0'), invoiceG.discount_total);
  check('الصافي = 10 × سعر التجزئة', eqMoney(invoiceG.grand_total, subtotalG), invoiceG.grand_total);
  await closeVisitOf(invoiceG.id, rep);
  const stock5AfterG = await one(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=5', [REP_WAREHOUSE]);
  check('المخزون نزل 12',
    Number(stock5BeforeG.qty) - Number(stock5AfterG.qty) === 12,
    `${stock5BeforeG.qty} -> ${stock5AfterG.qty}`);

  console.log('\n[كل شريحة بسعرها: توريدات وجملة]');
  const suppliesItem1 = await one("SELECT price FROM item_prices WHERE item_id=1 AND price_list_id=3");
  const invH = await rep2.post('/invoices', {
    customer_id: '5', payment_type: 'cash', item_id: ['1'], qty: ['1']
  });
  check('فاتورة التوريدات اتحفظت', invH.status === 302);
  const invoiceH = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  check('سعر التوريدات = 61.75', eqMoney(invoiceH.grand_total, suppliesItem1.price),
    `${invoiceH.grand_total} vs ${suppliesItem1.price}`);
  check('مفيش عرض اتطبق على التوريدات', invoiceH.promotion_id === null,
    String(invoiceH.promotion_id));
  await closeVisitOf(invoiceH.id, rep2);

  const invI = await rep.post('/invoices', {
    customer_id: '2', payment_type: 'cash', item_id: ['1'], qty: ['1']
  });
  const invoiceI = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const wholesaleItem1 = await one("SELECT price FROM item_prices WHERE item_id=1 AND price_list_id=1");
  check('سعر الجملة الافتراضي = سعر شريحة الجملة',
    eqMoney(invoiceI.grand_total, wholesaleItem1.price),
    `${invoiceI.grand_total} vs ${wholesaleItem1.price}`);
  check('فاتورة الجملة اتحفظت', invI.status === 302);
  await closeVisitOf(invoiceI.id, rep);

  console.log('\n[تعديل أسعار الشريحة + ثبات الفواتير القديمة]');
  const savePrice = await admin.post('/price-lists/2/prices', { price_3: '40' });
  check('حفظ أسعار الشريحة', savePrice.status === 302);
  const newRetail = await one("SELECT price FROM item_prices WHERE item_id=3 AND price_list_id=2");
  check('سعر الشريحة اتحدث لـ 40', eqMoney(newRetail.price, '40'), newRetail.price);

  const invJ = await rep.post('/invoices', {
    customer_id: '3', payment_type: 'cash', item_id: ['3'], qty: ['1']
  });
  check('فاتورة بعد تغيير السعر اتحفظت', invJ.status === 302);
  const invoiceJ = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const lineJ = await one('SELECT * FROM invoice_items WHERE invoice_id=?', [invoiceJ.id]);
  check('الفاتورة الجديدة بالشريحة (مش سعر الصنف)', eqMoney(lineJ.unit_price, '40'),
    lineJ.unit_price);
  check('خصم 5% على 40 = 2', eqMoney(invoiceJ.discount_total, '2'), invoiceJ.discount_total);
  check('الصافي = 38', eqMoney(invoiceJ.grand_total, '38'), invoiceJ.grand_total);
  const oldLineC = await one('SELECT * FROM invoice_items WHERE invoice_id=?', [invoiceC.id]);
  check('الفاتورة القديمة محفوظة بسعرها القديم', eqMoney(oldLineC.unit_price, priceItem3Retail.price),
    oldLineC.unit_price);
  await closeVisitOf(invoiceJ.id, rep);

  console.log('\n[تقارير العروض]');
  for (const t of ['sales_discounts', 'promotion_usage']) {
    const r = await admin.get('/reports?type=' + t + '&from=2026-01-01&to=2026-12-31');
    check('report ' + t, r.status === 200, 'status ' + r.status);
  }

  console.log('\n[تشغيل/إيقاف عرض]');
  const toggle = await admin.post('/promotions/' + teaPromo.id + '/toggle', {});
  check('إيقاف العرض', toggle.status === 302);
  const off = await one('SELECT is_active FROM promotions WHERE id=?', [teaPromo.id]);
  check('العرض اتوقف', Number(off.is_active) === 0);
  await admin.post('/promotions/' + teaPromo.id + '/toggle', {});
  const on = await one('SELECT is_active FROM promotions WHERE id=?', [teaPromo.id]);
  check('العرض رجع شغال', Number(on.is_active) === 1);

  console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`);
  await db.end();
  process.exitCode = fail ? 1 : 0;
}

main().catch(async (err) => {
  console.error('خطأ في الفحص:', err);
  if (db) await db.end().catch(() => {});
  process.exitCode = 1;
});
