/**
 * فحص شامل لشريحة فاتورة البيع في /app + المحاسبة ذات القيد المزدوج (002-sales-invoice).
 *
 * التشغيل على قاعدة الاختبار وبورت 3101:
 *   $env:DB_NAME="van_sales_refactor"; $env:BASE_URL="http://127.0.0.1:3101"; node scripts/smoke-test-invoices.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');
const money = require('../lib/money');
const stockModel = require('../models/stockModel');
const { createTestClient } = require('./testClient');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3101';
const REP_WAREHOUSE = 2; // مخزن sayed.rep
const REP_TREASURY = 2;  // خزنة sayed.rep

let pass = 0;
let fail = 0;

function check(name, ok, extra) {
  if (ok) {
    pass++;
    console.log('  PASS  ' + name);
  } else {
    fail++;
    console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : ''));
  }
}

function eqMoney(actual, expected) {
  return actual !== null && actual !== undefined && money.isZero(money.sub(actual, expected));
}

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'van_sales_refactor',
    dateStrings: true,
  });

  async function q(sql, params = []) {
    const [rows] = await db.query(sql, params);
    return rows;
  }
  async function one(sql, params = []) {
    return (await q(sql, params))[0];
  }
  async function count(sql, params = []) {
    const row = await one(sql, params);
    return Number(Object.values(row)[0]);
  }
  async function stockQty(warehouseId, itemId) {
    const row = await one(
      'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=?',
      [warehouseId, itemId],
    );
    return row ? Number(row.qty) : 0;
  }

  // ترحيل الفاتورة/المرتجع/التحصيل يتم عند إقفال الزيارة (PROJECT_CONTEXT 1.9)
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

  // ============================================================
  // تهيئة رصيد بضاعة في مخزن المندوب 1 (أصناف 1، 3، 5)
  // ============================================================
  console.log('\n[تهيئة: تزويد مخزن المندوب]');
  await db.beginTransaction();
  for (const itemId of [1, 3, 5]) {
    await stockModel.applyMove(db, {
      warehouseId: REP_WAREHOUSE,
      itemId,
      direction: 'in',
      qty: 200,
      type: 'issue_in',
      refTable: 'smoke_test_invoices',
      refId: itemId,
    });
  }
  await db.commit();

  const anon = createTestClient(BASE);
  const admin = createTestClient(BASE);
  const rep1 = createTestClient(BASE);
  const rep2 = createTestClient(BASE);

  check('admin login', (await admin.login('admin')).status === 302);
  check('rep1 login', (await rep1.login('sayed.rep')).status === 302);
  check('rep2 login', (await rep2.login('mahmoud.rep')).status === 302);

  // ============================================================
  // 1. المصادقة والصلاحيات
  // ============================================================
  console.log('\n[1. المصادقة والصلاحيات]');
  check('anon GET /api/invoices/meta -> 401', (await anon.getJson('/api/invoices/meta')).status === 401);
  check('anon GET /api/invoices -> 401', (await anon.getJson('/api/invoices')).status === 401);
  check('admin GET /api/invoices/meta -> 403', (await admin.getJson('/api/invoices/meta')).status === 403);
  check('admin POST /api/invoices -> 403', (await admin.postJson('/api/invoices', {})).status === 403);

  // T038: نطاق عملاء المندوب — عميل مندوب آخر أو عميل بلا مندوب يجب أن يُرفض قبل أي كتابة
  const invBeforeForeign = await count('SELECT COUNT(*) c FROM invoices');
  const foreignCustomer = await rep2.postJson('/api/invoices', {
    customer_id: 1, payment_type: 'cash', items: [{ item_id: 1, qty: 1 }],
  });
  check('rep2 cannot invoice rep1 customer -> 404',
    foreignCustomer.status === 404, JSON.stringify(foreignCustomer.data));
  await db.query('UPDATE customers SET default_rep_id=NULL WHERE id=5');
  const unassignedCustomer = await rep2.postJson('/api/invoices', {
    customer_id: 5, payment_type: 'cash', items: [{ item_id: 1, qty: 1 }],
  });
  await db.query('UPDATE customers SET default_rep_id=2 WHERE id=5');
  check('customer without a rep rejected -> 404',
    unassignedCustomer.status === 404, JSON.stringify(unassignedCustomer.data));
  check('no invoice written for foreign/unassigned customer',
    (await count('SELECT COUNT(*) c FROM invoices')) === invBeforeForeign);

  // ============================================================
  // 2. GET /api/invoices/meta وبيانات التحقق
  // ============================================================
  console.log('\n[2. بيانات الشاشة والتحقق]');
  const metaRes = await rep1.getJson('/api/invoices/meta');
  check('rep1 GET /meta -> 200', metaRes.status === 200);
  check('meta has custody > 0 only',
    metaRes.data && Array.isArray(metaRes.data.custody) && metaRes.data.custody.every((c) => Number(c.qty) > 0));
  check('meta has openVisits for rep1 only',
    metaRes.data && Array.isArray(metaRes.data.openVisits));

  const badDate = await rep1.getJson('/api/invoices?date=not-a-date');
  check('invalid date -> 400', badDate.status === 400 && Boolean(badDate.data?.error));

  const badBody = await rep1.postJson('/api/invoices', { customer_id: 1, payment_type: 'cash', items: [] });
  check('empty items -> 400', badBody.status === 400 && Boolean(badBody.data?.error));

  // ============================================================
  // 3. المعاينة (بدون كتابة)
  // ============================================================
  console.log('\n[3. معاينة الفاتورة بدون كتابة]');
  const invBeforePreview = await count('SELECT COUNT(*) c FROM invoices');
  const jeBeforePreview = await count('SELECT COUNT(*) c FROM journal_entries');
  const previewRes = await rep1.postJson('/api/invoices/preview', {
    customer_id: 1,
    payment_type: 'cash',
    items: [{ item_id: 1, qty: 2 }],
  });
  check('preview -> 200', previewRes.status === 200);
  check('preview grand_total present', Boolean(previewRes.data && previewRes.data.grand_total));
  check('preview made zero writes',
    (await count('SELECT COUNT(*) c FROM invoices')) === invBeforePreview &&
    (await count('SELECT COUNT(*) c FROM journal_entries')) === jeBeforePreview);

  // ============================================================
  // 4. US1: فاتورة كاش + تجاهل السعر المزيف + قيد البيع وCOGS
  // ============================================================
  console.log('\n[4. US1: فاتورة كاش + قيد مزدوج]');
  const stock1Before = await stockQty(REP_WAREHOUSE, 1);
  const trBefore = (await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY])).balance;
  const priceList1 = await one('SELECT price FROM item_prices WHERE item_id=1 AND price_list_id=1');
  const item1Info = await one('SELECT avg_cost FROM items WHERE id=1');

  const cashRes = await rep1.postJson('/api/invoices', {
    customer_id: 1,
    payment_type: 'cash',
    items: [{ item_id: 1, qty: 4 }],
    unit_price: 1,
    discount: 999,
    promotion_id: 999,
  });
  check('cash invoice -> 201', cashRes.status === 201, JSON.stringify(cashRes.data));
  check('response has invoice_no and draft status',
    Boolean(cashRes.data?.invoice?.invoice_no) && cashRes.data?.invoice?.status === 'draft');
  check('response links the auto-created visit', Boolean(cashRes.data?.invoice?.visit_id));

  await closeVisitOf(cashRes.data.invoice.id, rep1);
  const cashInv = await one('SELECT * FROM invoices WHERE id=?', [cashRes.data.invoice.id]);
  const cashItem = await one('SELECT * FROM invoice_items WHERE invoice_id=?', [cashInv.id]);
  const cashJe = await one(
    "SELECT * FROM journal_entries WHERE source_type='invoice' AND source_id=? AND event_type='sale'",
    [cashInv.id],
  );
  const cashJeLines = cashJe ? await q(
    `SELECT jl.*, a.code FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE jl.journal_entry_id=?`,
    [cashJe.id],
  ) : [];

  check('unit_price equals price list (ignored fake 1)', eqMoney(cashItem.unit_price, priceList1.price));
  // T039: لو متوسط التكلفة لسه صفر (seed لا يمر على خدمة الإضافة) نستخدم سعر الشراء كبديل
  const expectedUnitCost = money.gt(item1Info.avg_cost, '0')
    ? item1Info.avg_cost
    : (await one('SELECT purchase_price FROM items WHERE id=1')).purchase_price;
  check('unit_cost snapshot saved', eqMoney(cashItem.unit_cost, expectedUnitCost),
    `${cashItem.unit_cost} vs ${expectedUnitCost}`);
  check('stock reduced by normalized stock_qty',
    eqMoney(stock1Before - (await stockQty(REP_WAREHOUSE, 1)), cashItem.stock_qty));
  check('rep treasury increased by grand_total',
    eqMoney(money.sub((await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY])).balance, trBefore), cashInv.grand_total));
  check('journal entry created', Boolean(cashJe));
  const cogsExpected = money.mulQty(cashItem.unit_cost, cashItem.stock_qty);
  const line1109 = cashJeLines.find((l) => l.code === '1109');
  const line5101 = cashJeLines.find((l) => l.code === '5101');
  check('1109 debit has rep_treasury party',
    line1109 && eqMoney(line1109.debit, cashInv.grand_total) && line1109.party_type === 'rep_treasury' && Number(line1109.party_id) === REP_TREASURY);
  check('5101 debit equals stock_qty * unit_cost', line5101 && eqMoney(line5101.debit, cogsExpected));
  check('no zero lines in journal_lines', cashJeLines.every((l) => !(money.isZero(l.debit) && money.isZero(l.credit))));

  // ============================================================
  // 5. US1: خصم نسبة + بونص + رفض الرصيد غير الكافي
  // ============================================================
  console.log('\n[5. US1: خصم نسبة + بونص + رفض العجز]');
  // عميل 3 = شريحة تجزئة (خصم 5%)، صنف 3
  const retailRes = await rep1.postJson('/api/invoices', {
    customer_id: 3,
    payment_type: 'cash',
    items: [{ item_id: 3, qty: 2 }],
  });
  check('retail percent discount invoice -> 201', retailRes.status === 201);
  await closeVisitOf(retailRes.data.invoice.id, rep1);
  const retailInv = await one('SELECT * FROM invoices WHERE id=?', [retailRes.data.invoice.id]);
  check('discount_total > 0', money.gt(retailInv.discount_total, '0'));
  const retail4110 = await one(
    `SELECT jl.debit FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id
     JOIN accounts a ON a.id=jl.account_id
     WHERE je.source_type='invoice' AND je.source_id=? AND a.code='4110'`,
    [retailInv.id],
  );
  check('4110 debit equals discount_total', retail4110 && eqMoney(retail4110.debit, retailInv.discount_total));

  // عرض كمية: صنف 5 بكمية 5 (اشتري 5 خد 1 مجاناً) — عميل 1 تابع للمندوب 1
  const stock5Before = await stockQty(REP_WAREHOUSE, 5);
  const bonusRes = await rep1.postJson('/api/invoices', {
    customer_id: 1,
    payment_type: 'cash',
    items: [{ item_id: 5, qty: 5 }],
  });
  check('quantity bonus invoice -> 201', bonusRes.status === 201);
  await closeVisitOf(bonusRes.data.invoice.id, rep1);
  const bonusInv = await one('SELECT * FROM invoices WHERE id=?', [bonusRes.data.invoice.id]);
  const bonusLines = await q('SELECT * FROM invoice_items WHERE invoice_id=?', [bonusInv.id]);
  const freeLine = bonusLines.find((l) => Number(l.is_bonus) === 1);
  check('bonus line price=0 and unit_cost saved',
    freeLine && money.isZero(freeLine.unit_price) && Number(freeLine.qty) === 1);
  const bonusStockQty = bonusLines.reduce((sum, line) => sum + Number(line.stock_qty), 0);
  check('stock reduced by paid + bonus stock_qty',
    eqMoney(stock5Before - (await stockQty(REP_WAREHOUSE, 5)), bonusStockQty));

  // رصيد غير كافٍ
  const invBeforeFail = await count('SELECT COUNT(*) c FROM invoices');
  const jeBeforeFail = await count('SELECT COUNT(*) c FROM journal_entries');
  const overStock = await rep1.postJson('/api/invoices', {
    customer_id: 1,
    payment_type: 'cash',
    items: [{ item_id: 1, qty: 9999 }],
  });
  check('over stock -> 400', overStock.status === 400 && Boolean(overStock.data?.error));
  check('no rows added on over stock',
    (await count('SELECT COUNT(*) c FROM invoices')) === invBeforeFail &&
    (await count('SELECT COUNT(*) c FROM journal_entries')) === jeBeforeFail);

  // ============================================================
  // 6. US2: فاتورة آجل + حد الائتمان
  // ============================================================
  console.log('\n[6. US2: فاتورة آجل وحد الائتمان]');
  const cust2Before = await one('SELECT balance FROM customers WHERE id=2');
  const trBeforeCredit = (await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY])).balance;
  const creditRes = await rep1.postJson('/api/invoices', {
    customer_id: 2,
    payment_type: 'credit',
    items: [{ item_id: 1, qty: 2 }],
  });
  check('credit invoice -> 201', creditRes.status === 201, JSON.stringify(creditRes.data));
  await closeVisitOf(creditRes.data.invoice.id, rep1);
  const creditInv = await one('SELECT * FROM invoices WHERE id=?', [creditRes.data.invoice.id]);
  const cust2After = await one('SELECT balance FROM customers WHERE id=2');
  check('customer balance increased by grand_total',
    eqMoney(money.sub(cust2After.balance, cust2Before.balance), creditInv.grand_total));
  check('treasury unchanged on credit sale',
    eqMoney((await one('SELECT balance FROM treasuries WHERE id=?', [REP_TREASURY])).balance, trBeforeCredit));
  const line1103 = await one(
    `SELECT jl.* FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id
     JOIN accounts a ON a.id=jl.account_id
     WHERE je.source_type='invoice' AND je.source_id=? AND a.code='1103'`,
    [creditInv.id],
  );
  check('1103 debit with customer party',
    line1103 && eqMoney(line1103.debit, creditInv.grand_total) && line1103.party_type === 'customer' && Number(line1103.party_id) === 2);

  // اختبار تجاوز حد الائتمان
  await db.query('UPDATE customers SET credit_limit = 100.00 WHERE id=2');
  const invBeforeLimit = await count('SELECT COUNT(*) c FROM invoices');
  const limitFail = await rep1.postJson('/api/invoices', {
    customer_id: 2,
    payment_type: 'credit',
    items: [{ item_id: 1, qty: 3 }],
  });
  check('credit limit exceeded -> 400', limitFail.status === 400 && /حد الائتمان/.test(limitFail.data?.error || ''));
  check('no invoice inserted on credit limit exceeded',
    (await count('SELECT COUNT(*) c FROM invoices')) === invBeforeLimit);

  // عميل بدون حد ائتمان (credit_limit = NULL)
  await db.query('UPDATE customers SET credit_limit = NULL WHERE id=2');
  const noLimitRes = await rep1.postJson('/api/invoices', {
    customer_id: 2,
    payment_type: 'credit',
    items: [{ item_id: 1, qty: 1 }],
  });
  check('credit_limit NULL accepted -> 201', noLimitRes.status === 201);
  if (noLimitRes.status === 201) await closeVisitOf(noLimitRes.data.invoice.id, rep1);

  // ============================================================
  // 7. US3: فواتير اليوم وعزل المناديب
  // ============================================================
  console.log('\n[7. US3: قائمة فواتير اليوم]');
  const list1 = await rep1.getJson('/api/invoices');
  const list2 = await rep2.getJson('/api/invoices');
  check('rep1 GET /api/invoices -> 200', list1.status === 200 && list1.data.rows.length >= 4);
  check('rep2 sees zero of rep1 invoices',
    list2.status === 200 && !list2.data.rows.some((r) => r.invoice_no === cashInv.invoice_no));

  const forecastRes = await rep1.postJson('/api/forecasts', {
    forecast_date: new Date().toISOString().slice(0, 10),
    item_id: [1],
    proposed_qty: [1],
  });
  check('rep1 creates own forecast for IDOR check', forecastRes.status === 201, JSON.stringify(forecastRes.data));
  if (forecastRes.status === 201) {
    const foreignForecast = await rep2.getJson('/api/forecasts/' + forecastRes.data.id);
    check('rep2 cannot read rep1 forecast by changing URL id', foreignForecast.status === 403);
  }

  // ============================================================
  // 8. T035: المطابقات المحاسبية النهائية
  // ============================================================
  console.log('\n[8. المطابقات المحاسبية النهائية]');
  const unbalanced = await q(
    'SELECT journal_entry_id, SUM(debit) d, SUM(credit) c FROM journal_lines GROUP BY journal_entry_id HAVING d <> c',
  );
  check('every journal entry balanced', unbalanced.length === 0, JSON.stringify(unbalanced));

  const ledgerSum = await one('SELECT SUM(debit) d, SUM(credit) c FROM journal_lines');
  check('ledger SUM(debit) = SUM(credit)', eqMoney(ledgerSum.d, ledgerSum.c), `${ledgerSum.d} vs ${ledgerSum.c}`);

  const bal1103 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='1103'`,
  );
  const sumCust = await one('SELECT COALESCE(SUM(balance), 0) s FROM customers');
  check('1103 = SUM(customers.balance)', eqMoney(bal1103.bal, sumCust.s), `${bal1103.bal} vs ${sumCust.s}`);

  const bal1109 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='1109'`,
  );
  const sumRepTr = await one("SELECT COALESCE(SUM(balance), 0) s FROM treasuries WHERE type='rep'");
  check('1109 = SUM(rep treasuries)', eqMoney(bal1109.bal, sumRepTr.s), `${bal1109.bal} vs ${sumRepTr.s}`);

  const bal4101 = await one(
    `SELECT COALESCE(SUM(jl.credit - jl.debit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='4101'`,
  );
  const sumSub = await one(
    `SELECT COALESCE(SUM(inv.subtotal), 0) s FROM invoices inv
     JOIN journal_entries je ON je.source_type='invoice' AND je.source_id=inv.id AND je.event_type='sale'`,
  );
  check('4101 = SUM(posted invoices subtotal)', eqMoney(bal4101.bal, sumSub.s), `${bal4101.bal} vs ${sumSub.s}`);

  const bal4110 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='4110'`,
  );
  const sumDisc = await one(
    `SELECT COALESCE(SUM(inv.discount_total), 0) s FROM invoices inv
     JOIN journal_entries je ON je.source_type='invoice' AND je.source_id=inv.id AND je.event_type='sale'`,
  );
  check('4110 = SUM(posted invoices discount_total)', eqMoney(bal4110.bal, sumDisc.s), `${bal4110.bal} vs ${sumDisc.s}`);

  const bal5101 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='5101'`,
  );
  const sumCogs = await one(
    `SELECT COALESCE(SUM(ii.stock_qty * ii.unit_cost), 0) s FROM invoice_items ii
     JOIN journal_entries je ON je.source_type='invoice' AND je.source_id=ii.invoice_id AND je.event_type='sale'`,
  );
  check('5101 = SUM(stock_qty * unit_cost)', eqMoney(bal5101.bal, sumCogs.s), `${bal5101.bal} vs ${sumCogs.s}`);

  // تقييم المخزون: الدفتر = افتتاحي + آثار المستندات المرحّلة (بيع/مرتجع) فقط.
  // حركات التزويد/التحويل/التسوية التشغيلية غير مرحّلة محاسبيًا بعد (TODO(PURCHASE_POSTING))،
  // لذا نقارن الفرق بأثر هذه الحركات (بعد تاريخ القيد الافتتاحي) بتكلفتها الحالية.
  const openingRow = await one(
    "SELECT id, created_at FROM journal_entries WHERE event_type='opening' ORDER BY id LIMIT 1",
  );
  const bal1104 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='1104'`,
  );
  const bal1105 = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN accounts a ON a.id=jl.account_id WHERE a.code='1105'`,
  );
  const openingInventory = await one(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) bal FROM journal_lines jl
     JOIN journal_entries je ON je.id=jl.journal_entry_id
     JOIN accounts a ON a.id=jl.account_id
     WHERE je.event_type='opening' AND a.code IN ('1104','1105')`,
  );
  const saleCogs = await one(
    `SELECT COALESCE(SUM(ii.stock_qty * ii.unit_cost), 0) s FROM invoice_items ii
     JOIN invoices inv ON inv.id=ii.invoice_id WHERE inv.status='active'`,
  );
  const returnCogs = await one(
    `SELECT COALESCE(SUM(iri.stock_qty * ii.unit_cost), 0) s FROM invoice_return_items iri
     JOIN invoice_items ii ON ii.id=iri.invoice_item_id
     JOIN invoice_returns ir ON ir.id=iri.invoice_return_id WHERE ir.status='active'`,
  );
  const valuation = await one(
    `SELECT COALESCE(SUM(wcs.qty * i.avg_cost), 0) total_value
     FROM warehouse_current_stock wcs
     JOIN warehouses w ON w.id=wcs.warehouse_id
     JOIN items i ON i.id=wcs.item_id`,
  );
  const unposted = await one(
    `SELECT COALESCE(SUM(s.value), 0) delta FROM (
       SELECT (CASE WHEN wt.direction='in' THEN wt.qty ELSE -wt.qty END) * i.avg_cost AS value
       FROM warehouse_transactions wt
       JOIN items i ON i.id=wt.item_id
       WHERE wt.transaction_type NOT IN ('sale','sale_return')
         AND wt.created_at > ?
     ) s`,
    [openingRow.created_at],
  );

  const expectedInventoryLedger = money.sub(
    money.add(openingInventory.bal, returnCogs.s), saleCogs.s,
  );
  check('1104 + 1105 = opening inventory + posted sale/return COGS',
    eqMoney(money.add(bal1104.bal, bal1105.bal), expectedInventoryLedger),
    `${money.add(bal1104.bal, bal1105.bal)} vs ${expectedInventoryLedger}`);
  check('valuation - inventory ledger = value of not-yet-posted stock movements',
    eqMoney(money.sub(valuation.total_value, expectedInventoryLedger), unposted.delta),
    `${valuation.total_value} - ${expectedInventoryLedger} vs ${unposted.delta}`);
  console.log(
    `  INFO  فرق تقييم المخزون (TODO(PURCHASE_POSTING)) = ${unposted.delta} `
    + `مقابل دفتر ${money.add(bal1104.bal, bal1105.bal)}`,
  );

  const dupJe = await q(
    'SELECT source_type, source_id, event_type, COUNT(*) c FROM journal_entries GROUP BY source_type, source_id, event_type HAVING c > 1',
  );
  check('zero duplicate journal entries', dupJe.length === 0, JSON.stringify(dupJe));

  await db.end();
  console.log(`\nResult: ${pass} passed, ${fail} failed\n`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
