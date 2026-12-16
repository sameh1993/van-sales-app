/**
 * فحص سريع لتجربة الزيارة ومرتجع العميل:
 *
 *   زيارة → فاتورة مربوطة بالزيارة → مرتجع كاش مربوط بالزيارة والفاتورة
 *   → مرتجع آجل → منع الزيادة على الكمية → منع تكرار المرتجع.
 *
 * الترحيل التشغيلي والمالي يتم عند إقفال الزيارة (PROJECT_CONTEXT 1.9)،
 * لذلك تُنشأ المستندات كمسودات ثم تُفحص آثارها بعد الإقفال.
 *
 * التشغيل بعد تشغيل السيرفر على داتابيز الاختبار:
 *   DB_NAME=van_sales_refactor BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-visits.js
 *
 * السكربت بيهيّئ رصيد بضاعة في مخزن المندوب عن طريق stockModel
 * (نفس مسار الحركة الحقيقي) عشان الـ Ledger يبقى متسق.
 */
const mysql = require('mysql2/promise');
const money = require('../services/money');
const stock = require('../services/stockService');
const { createTestClient } = require('./testClient');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

const REP_WAREHOUSE = 2;   // مخزن المندوب sayed.rep
const REP_TREASURY = 2;    // خزنة المندوب sayed.rep
const REP_ID = 1;
const ITEM = 1;
const CASH_CUSTOMER = 1;   // عميل شريحة الجملة
const CREDIT_CUSTOMER = 2; // عميل شريحة الجملة
const INITIAL_REP_STOCK = 200;

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}
function eqMoney(actual, expected) {
  return actual !== null && actual !== undefined && money.isZero(money.sub(actual, expected));
}

function idFromRedirect(res) {
  const loc = res.headers.get('location') || '';
  const match = loc.match(/\/(\d+)(?:\?|$)/);
  return match ? Number(match[1]) : null;
}

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'van_sales_system',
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
      [warehouseId, itemId]
    );
    return row ? Number(row.qty) : 0;
  }
  async function treasuryBalance(id) {
    const row = await one('SELECT balance FROM treasuries WHERE id=?', [id]);
    return row ? row.balance : null;
  }

  // ============================================================
  // التهيئة: بضاعة في مخزن المندوب
  // ============================================================
  console.log('\n[تهيئة: رصيد بضاعة في مخزن المندوب]');
  await db.beginTransaction();
  await stock.applyMove(db, {
    warehouseId: REP_WAREHOUSE, itemId: ITEM, direction: 'in', qty: INITIAL_REP_STOCK,
    type: 'issue_in', refTable: 'smoke_test_visits', refId: 1,
  });
  await db.commit();
  check('rep stock fixture seeded', await stockQty(REP_WAREHOUSE, ITEM) === INITIAL_REP_STOCK);

  const today = (await one('SELECT CURDATE() AS d')).d;

  const rep = createTestClient(BASE);
  const admin = createTestClient(BASE);
  check('rep login', (await rep.login('sayed.rep')).status === 302);
  check('admin login', (await admin.login('admin')).status === 302);

  // ============================================================
  // 1. فتح زيارة
  // ============================================================
  console.log('\n[1. فتح زيارة]');
  check('rep opens /visits/new', (await rep.get('/visits/new')).status === 200);
  check('admin sees /visits', (await admin.get('/visits')).status === 200);

  const visitsBefore = await count('SELECT COUNT(*) c FROM visits');
  const openVisitRes = await rep.post('/visits', {
    customer_id: CASH_CUSTOMER, visit_date: today, notes: 'زيارة اختبار',
  });
  check('open visit redirects', openVisitRes.status === 302);

  const visitA = await one('SELECT * FROM visits ORDER BY id DESC LIMIT 1');
  check('visit created', Boolean(visitA));
  check('visit count +1', (await count('SELECT COUNT(*) c FROM visits')) === visitsBefore + 1);
  check('visit number prefix VIS', visitA && /^VIS-\d{4}-\d{6}$/.test(visitA.visit_no), visitA && visitA.visit_no);
  check('visit status open', visitA && visitA.status === 'open');
  check('visit rep = rep1', visitA && Number(visitA.rep_id) === REP_ID);
  check('visit customer = 1', visitA && Number(visitA.customer_id) === CASH_CUSTOMER);
  check('visit date = today', visitA && String(visitA.visit_date) === String(today));
  check('visit detail page 200', (await rep.get('/visits/' + visitA.id)).status === 200);

  // ============================================================
  // 2. فاتورة كاش مربوطة بالزيارة (مسودة حتى الإقفال)
  // ============================================================
  console.log('\n[2. فاتورة كاش مربوطة بالزيارة]');
  const treasuryBefore = await treasuryBalance(REP_TREASURY);
  const stockBeforeAll = await stockQty(REP_WAREHOUSE, ITEM);
  const invoiceRes = await rep.post('/invoices', {
    customer_id: CASH_CUSTOMER,
    payment_type: 'cash',
    visit_id: visitA.id,
    'item_id[]': [ITEM],
    'qty[]': [2],
  });
  check('invoice saved', invoiceRes.status === 302);

  const cashInvoice = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  check('invoice linked to visit', cashInvoice && Number(cashInvoice.visit_id) === Number(visitA.id));
  check('cash invoice saved as draft', cashInvoice && cashInvoice.status === 'draft');

  const cashItem = await one(
    'SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id LIMIT 1', [cashInvoice.id]
  );
  check('invoice grand total matches its line total',
    cashInvoice && eqMoney(cashInvoice.grand_total, cashItem.line_total), cashInvoice && cashInvoice.grand_total);
  check('invoice item qty 2', cashItem && Number(cashItem.qty) === 2);
  check('invoice item net total matches the saved invoice',
    cashItem && eqMoney(cashItem.line_total, cashInvoice.grand_total), cashItem && cashItem.line_total);
  check('draft invoice has no stock effect yet',
    eqMoney(await stockQty(REP_WAREHOUSE, ITEM), stockBeforeAll));
  check('draft invoice has no treasury effect yet',
    eqMoney(await treasuryBalance(REP_TREASURY), treasuryBefore));

  // فاتورة آجل بدون اختيار زيارة → المفروض تفتح/تستخدم زيارة تلقائية
  console.log('\n[2b. فاتورة آجل بزيارة تلقائية]');
  const custBefore = (await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance;
  const creditInvoiceRes = await rep.post('/invoices', {
    customer_id: CREDIT_CUSTOMER,
    payment_type: 'credit',
    'item_id[]': [ITEM],
    'qty[]': [3],
  });
  check('credit invoice saved', creditInvoiceRes.status === 302);

  const creditInvoice = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  check('credit invoice got a visit', creditInvoice && creditInvoice.visit_id !== null);
  check('credit invoice saved as draft', creditInvoice && creditInvoice.status === 'draft');
  const autoVisit = await one('SELECT * FROM visits WHERE id=?', [creditInvoice.visit_id]);
  check('auto visit customer = 2', autoVisit && Number(autoVisit.customer_id) === CREDIT_CUSTOMER);
  check('auto visit open', autoVisit && autoVisit.status === 'open');
  check('auto visit number prefix VIS', autoVisit && /^VIS-\d{4}-\d{6}$/.test(autoVisit.visit_no));
  const creditItem = await one(
    'SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id LIMIT 1', [creditInvoice.id]
  );
  check('draft credit invoice has no customer balance effect yet',
    eqMoney((await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance, custBefore));

  // زيارة عميل تاني مش مسموح تربطها بفاتورة عميل مختلف
  console.log('\n[2c. رفض زيارة عميل مختلف]');
  const invoicesBeforeMismatch = await count('SELECT COUNT(*) c FROM invoices');
  await rep.post('/invoices', {
    customer_id: CASH_CUSTOMER,
    payment_type: 'cash',
    visit_id: autoVisit.id,
    'item_id[]': [ITEM],
    'qty[]': [1],
  });
  check('mismatched visit rejected (no invoice)',
    (await count('SELECT COUNT(*) c FROM invoices')) === invoicesBeforeMismatch);

  // ============================================================
  // 3. شاشة المرتجع
  // ============================================================
  console.log('\n[3. شاشة المرتجع]');
  check('return list 200', (await rep.get('/invoice-returns')).status === 200);
  check('return form (pick invoice) 200', (await rep.get('/invoice-returns/new')).status === 200);
  const returnForm = await rep.get('/invoice-returns/new?invoice_id=' + cashInvoice.id);
  check('return form (invoice loaded) 200', returnForm.status === 200);

  // ============================================================
  // 4. مرتجع كاش مربوط بالزيارة والفاتورة (مسودة)
  // ============================================================
  console.log('\n[4. مرتجع كاش]');
  const cashReturnsBefore = await count('SELECT COUNT(*) c FROM invoice_returns');
  const returnRes = await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    visit_id: visitA.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [1],
    notes: 'مرتجع كاش اختبار',
  });
  check('cash return saved', returnRes.status === 302);

  const cashReturn = await one('SELECT * FROM invoice_returns ORDER BY id DESC LIMIT 1');
  check('return count +1', (await count('SELECT COUNT(*) c FROM invoice_returns')) === cashReturnsBefore + 1);
  check('return number prefix RET', cashReturn && /^RET-\d{4}-\d{6}$/.test(cashReturn.return_no), cashReturn && cashReturn.return_no);
  check('return linked to invoice', cashReturn && Number(cashReturn.invoice_id) === Number(cashInvoice.id));
  check('return linked to visit', cashReturn && Number(cashReturn.visit_id) === Number(visitA.id));
  check('return refund_type cash', cashReturn && cashReturn.refund_type === 'cash');
  check('cash return saved as draft', cashReturn && cashReturn.status === 'draft');
  check('return total equals the invoiced unit value',
    cashReturn && eqMoney(cashReturn.grand_total, cashItem.unit_price), cashReturn && cashReturn.grand_total);

  const returnItem = await one(
    'SELECT * FROM invoice_return_items WHERE invoice_return_id=? LIMIT 1', [cashReturn.id]
  );
  check('return item qty 1', returnItem && Number(returnItem.qty) === 1);
  check('return item linked to invoice item',
    returnItem && Number(returnItem.invoice_item_id) === Number(cashItem.id));
  check('return item keeps the invoiced unit price snapshot',
    returnItem && eqMoney(returnItem.unit_price, cashItem.unit_price), returnItem && returnItem.unit_price);
  check('return item line total matches its unit snapshot',
    returnItem && eqMoney(returnItem.line_total, returnItem.unit_price));
  check('draft return has no stock effect yet',
    eqMoney(await stockQty(REP_WAREHOUSE, ITEM), stockBeforeAll));
  check('draft return has no treasury effect yet',
    eqMoney(await treasuryBalance(REP_TREASURY), treasuryBefore));

  check('return detail page 200', (await rep.get('/invoice-returns/' + cashReturn.id)).status === 200);
  check('visit detail shows return', (await rep.get('/visits/' + visitA.id)).status === 200);

  // ============================================================
  // 5. منع الزيادة على الكمية
  // ============================================================
  console.log('\n[5. منع الزيادة على الكمية]');
  const returnsBeforeOver = await count('SELECT COUNT(*) c FROM invoice_returns');
  await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [2], // المتاح 1 فقط
  });
  check('over-return rejected (no new return)',
    (await count('SELECT COUNT(*) c FROM invoice_returns')) === returnsBeforeOver);
  check('stock unchanged after rejection', eqMoney(await stockQty(REP_WAREHOUSE, ITEM), stockBeforeAll));
  check('treasury unchanged after rejection', eqMoney(await treasuryBalance(REP_TREASURY), treasuryBefore));

  // ============================================================
  // 6. إرجاع باقي الكمية + مرتجع آجل (كلها مسودات)
  // ============================================================
  console.log('\n[6. إرجاع باقي الكمية ومنع التكرار]');
  await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [1],
  });
  check('remaining qty returned', (await count(
    'SELECT COUNT(*) c FROM invoice_returns WHERE invoice_id=?', [cashInvoice.id]
  )) === 2);
  const secondReturnItem = await one(
    'SELECT iri.* FROM invoice_return_items iri JOIN invoice_returns ir ON ir.id=iri.invoice_return_id WHERE ir.invoice_id=? ORDER BY iri.id DESC LIMIT 1',
    [cashInvoice.id]
  );
  const secondCashReturn = await one(
    'SELECT * FROM invoice_returns WHERE invoice_id=? ORDER BY id DESC LIMIT 1', [cashInvoice.id]
  );

  const returnsBeforeDouble = await count('SELECT COUNT(*) c FROM invoice_returns');
  await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [1],
  });
  check('double return rejected', (await count('SELECT COUNT(*) c FROM invoice_returns')) === returnsBeforeDouble);

  console.log('\n[7. مرتجع آجل → خصم من رصيد العميل]');
  const creditReturnRes = await rep.post('/invoice-returns', {
    invoice_id: creditInvoice.id,
    visit_id: autoVisit.id,
    'invoice_item_id[]': [creditItem.id],
    'qty[]': [2],
  });
  check('credit return saved', creditReturnRes.status === 302);

  const creditReturn = await one('SELECT * FROM invoice_returns ORDER BY id DESC LIMIT 1');
  check('credit return refund_type credit', creditReturn && creditReturn.refund_type === 'credit');
  check('credit return saved as draft', creditReturn && creditReturn.status === 'draft');
  const expectedCreditReturn = money.mulQty(creditItem.unit_price, 2);
  check('credit return total matches returned invoice quantity',
    creditReturn && eqMoney(creditReturn.grand_total, expectedCreditReturn));
  check('credit return has no treasury', creditReturn && creditReturn.treasury_id === null);
  const creditReturnItem = await one(
    'SELECT * FROM invoice_return_items WHERE invoice_return_id=? ORDER BY id LIMIT 1', [creditReturn.id]
  );
  check('draft credit return has no customer balance effect yet',
    eqMoney((await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance, custBefore));

  // ============================================================
  // 8. قفل الزيارة: هنا فقط تُرحّل كل الآثار
  // ============================================================
  console.log('\n[8. قفل الزيارة وترحيل المسودات]');
  const closeRes = await rep.post('/visits/' + visitA.id + '/close', {});
  check('close visit redirects', closeRes.status === 302);
  check('visit status completed',
    (await one('SELECT status FROM visits WHERE id=?', [visitA.id])).status === 'completed');
  const closeAuto = await rep.post('/visits/' + autoVisit.id + '/close', {});
  check('close auto visit redirects', closeAuto.status === 302);
  check('auto visit status completed',
    (await one('SELECT status FROM visits WHERE id=?', [autoVisit.id])).status === 'completed');

  const cashReturnAfter = await one('SELECT * FROM invoice_returns WHERE id=?', [cashReturn.id]);
  const creditReturnAfter = await one('SELECT * FROM invoice_returns WHERE id=?', [creditReturn.id]);
  const cashInvoiceAfter = await one('SELECT * FROM invoices WHERE id=?', [cashInvoice.id]);
  const creditInvoiceAfter = await one('SELECT * FROM invoices WHERE id=?', [creditInvoice.id]);
  check('cash invoice posted on close', cashInvoiceAfter.status === 'active');
  check('credit invoice posted on close', creditInvoiceAfter.status === 'active');
  check('return status active', cashReturnAfter && cashReturnAfter.status === 'active');
  check('credit return status active', creditReturnAfter && creditReturnAfter.status === 'active');

  const expectedStock = Number(stockBeforeAll)
    - Number(cashItem.stock_qty) - Number(creditItem.stock_qty)
    + Number(returnItem.stock_qty) + Number(secondReturnItem.stock_qty) + Number(creditReturnItem.stock_qty);
  check('rep stock reflects posted sale and returns',
    eqMoney(await stockQty(REP_WAREHOUSE, ITEM), expectedStock),
    `${await stockQty(REP_WAREHOUSE, ITEM)} vs ${expectedStock}`);

  const cashReturnsTotal = money.add(cashReturn.grand_total, secondCashReturn.grand_total);
  check('treasury reflects posted cash sale and returns',
    eqMoney(money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore),
      money.sub(cashInvoice.grand_total, cashReturnsTotal)),
    `${await treasuryBalance(REP_TREASURY)} vs ${treasuryBefore} + ${money.sub(cashInvoice.grand_total, cashReturnsTotal)}`);

  check('customer balance reflects posted credit sale and return',
    eqMoney(money.sub((await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance, custBefore),
      money.sub(creditInvoice.grand_total, creditReturn.grand_total)));

  const returnTx = await one(
    `SELECT * FROM treasury_transactions
     WHERE reference_table='invoice_returns' AND reference_id=? ORDER BY id DESC LIMIT 1`, [cashReturn.id]
  );
  check('treasury tx type sale_return_cash', returnTx && returnTx.transaction_type === 'sale_return_cash');
  check('treasury tx from rep treasury', returnTx && Number(returnTx.from_treasury_id) === REP_TREASURY);
  check('treasury tx amount matches the cash return',
    returnTx && eqMoney(returnTx.amount, cashReturn.grand_total));

  const stockMove = await one(
    `SELECT * FROM warehouse_transactions
     WHERE reference_table='invoice_returns' AND reference_id=? AND transaction_type='sale_return'
     ORDER BY id DESC LIMIT 1`, [cashReturn.id]
  );
  check('stock ledger sale_return in', stockMove && stockMove.direction === 'in'
    && eqMoney(stockMove.qty, returnItem.stock_qty));
  check('stock ledger targets rep warehouse', stockMove && Number(stockMove.warehouse_id) === REP_WAREHOUSE);

  const returnedTotal = await one(
    `SELECT COALESCE(SUM(iri.qty),0) AS qty
     FROM invoice_return_items iri JOIN invoice_returns ir ON ir.id=iri.invoice_return_id
     WHERE iri.invoice_item_id=? AND ir.status='active'`, [cashItem.id]
  );
  check('total returned qty = invoice qty (2)', Number(returnedTotal.qty) === 2, String(returnedTotal.qty));
  check('no cash movement for credit return', creditReturnAfter && creditReturnAfter.treasury_id === null);

  // ============================================================
  // 9. منع التسجيل على زيارة مقفولة
  // ============================================================
  console.log('\n[9. منع التسجيل على زيارة مقفولة]');
  const invoicesBeforeClosed = await count('SELECT COUNT(*) c FROM invoices');
  await rep.post('/invoices', {
    customer_id: CASH_CUSTOMER,
    payment_type: 'cash',
    visit_id: visitA.id,
    'item_id[]': [ITEM],
    'qty[]': [1],
  });
  check('invoice on closed visit rejected',
    (await count('SELECT COUNT(*) c FROM invoices')) === invoicesBeforeClosed);

  const returnsBeforeClosed = await count('SELECT COUNT(*) c FROM invoice_returns');
  await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    visit_id: visitA.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [1],
  });
  check('return on closed visit rejected',
    (await count('SELECT COUNT(*) c FROM invoice_returns')) === returnsBeforeClosed);

  // ============================================================
  // 10. إلغاء زيارة فيها حركات ممنوع، وزيارة فاضية تتلغي
  // ============================================================
  console.log('\n[10. إلغاء الزيارة]');
  await rep.post('/visits/' + visitA.id + '/cancel', {});
  check('cancel visit with movements rejected',
    (await one('SELECT status FROM visits WHERE id=?', [visitA.id])).status === 'completed');

  await rep.post('/visits', { customer_id: CASH_CUSTOMER, visit_date: today, notes: 'زيارة للإلغاء' });
  const emptyVisit = await one(
    "SELECT * FROM visits WHERE customer_id=? AND status='open' ORDER BY id DESC LIMIT 1", [CASH_CUSTOMER]
  );
  check('new empty visit created', Boolean(emptyVisit));
  await rep.post('/visits/' + emptyVisit.id + '/cancel', {});
  check('empty visit cancelled',
    (await one('SELECT status FROM visits WHERE id=?', [emptyVisit.id])).status === 'cancelled');

  // ============================================================
  // 11. rollback الذري عند فشل جزء من إقفال الزيارة
  // ============================================================
  console.log('\n[11. rollback الذري لإقفال الزيارة]');
  await rep.post('/visits', { customer_id: CASH_CUSTOMER, visit_date: today, notes: 'زيارة rollback' });
  const rollbackVisit = await one(
    "SELECT * FROM visits WHERE customer_id=? AND status='open' ORDER BY id DESC LIMIT 1", [CASH_CUSTOMER],
  );
  await rep.post('/invoices', {
    customer_id: CASH_CUSTOMER,
    payment_type: 'cash',
    visit_id: rollbackVisit.id,
    'item_id[]': [ITEM],
    'qty[]': [1],
  });
  const rollbackInvoice = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  const rollbackAmount = rollbackInvoice.grand_total;
  await rep.post('/visits/' + rollbackVisit.id + '/collections', {
    customer_id: CASH_CUSTOMER,
    amount: rollbackAmount,
    alloc_invoice_id: [rollbackInvoice.id],
    alloc_amount: [rollbackAmount],
  });
  const rollbackReceipt = await one(
    'SELECT * FROM customer_receipts WHERE visit_id=? ORDER BY id DESC LIMIT 1', [rollbackVisit.id],
  );
  // تعمد فشل التخصيص بعد إدراج المسودة لاختبار rollback داخل close.
  await db.query('UPDATE receipt_allocations SET amount=amount+1 WHERE receipt_id=?', [rollbackReceipt.id]);
  const rollbackStockBefore = await stockQty(REP_WAREHOUSE, ITEM);
  const rollbackTreasuryBefore = await treasuryBalance(REP_TREASURY);
  await rep.post('/visits/' + rollbackVisit.id + '/close', {});
  const rollbackInvoiceAfter = await one('SELECT status FROM invoices WHERE id=?', [rollbackInvoice.id]);
  const rollbackVisitAfter = await one('SELECT status FROM visits WHERE id=?', [rollbackVisit.id]);
  check('إقفال الزيارة الفاشل لا يغيّر حالة الزيارة', rollbackVisitAfter.status === 'open');
  check('إقفال الزيارة الفاشل يعيد الفاتورة لمسودة', rollbackInvoiceAfter.status === 'draft');
  check('rollback يعيد المخزون', eqMoney(await stockQty(REP_WAREHOUSE, ITEM), rollbackStockBefore));
  check('rollback يعيد الخزنة', eqMoney(await treasuryBalance(REP_TREASURY), rollbackTreasuryBefore));

  // ============================================================
  // 12. صفحات القوائم
  // ============================================================
  console.log('\n[11. صفحات القوائم]');
  check('visits list 200 (rep)', (await rep.get('/visits')).status === 200);
  check('invoice-returns list 200 (rep)', (await rep.get('/invoice-returns')).status === 200);
  check('visits list 200 (admin)', (await admin.get('/visits')).status === 200);
  check('invoice-returns list 200 (admin)', (await admin.get('/invoice-returns')).status === 200);
  check('visit detail 200 (admin)', (await admin.get('/visits/' + visitA.id)).status === 200);

  // ============================================================
  // 13. فحص P1 (معيار أ: الرجوع للزيارة، معيار ب: التعديل والقفل بعد الإقفال)
  // ============================================================
  console.log('\n[12. فحص P1: التوجيه للزيارة والتعديل والقفل]');
  // إصلاح تحصيل rollbackVisit وإقفاله أولًا
  await db.query('UPDATE receipt_allocations SET amount=? WHERE receipt_id=?', [rollbackAmount, rollbackReceipt.id]);
  await rep.post('/visits/' + rollbackVisit.id + '/close', {});

  const p1VisitRes = await rep.post('/visits', { customer_id: CREDIT_CUSTOMER, visit_date: today, notes: 'اختبار P1' });
  const p1VisitId = idFromRedirect(p1VisitRes);
  check('فتح زيارة اختبار P1', Boolean(p1VisitId));

  // إنشاء فاتورة آجل عبر EJS والتحقق من redirect إلى /visits/:id
  const p1InvPost = await rep.post('/invoices', {
    customer_id: CREDIT_CUSTOMER,
    payment_type: 'credit',
    visit_id: p1VisitId,
    'item_id[]': [ITEM],
    'qty[]': [2],
  });
  check('EJS حفظ الفاتورة يوجّه إلى /visits/:id (أ)', (p1InvPost.headers.get('location') || '').endsWith(`/visits/${p1VisitId}`));
  const p1Inv = await one('SELECT * FROM invoices WHERE visit_id=? ORDER BY id DESC LIMIT 1', [p1VisitId]);

  const csrfRes = await rep.get('/api/csrf');
  const { csrfToken: csrf } = await csrfRes.json();
  async function putJson(path, body) {
    return rep.request(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(body),
    });
  }

  // تعديل الفاتورة المسودة عبر API
  const editInvRes = await putJson(`/api/invoices/${p1Inv.id}`, {
    customer_id: CREDIT_CUSTOMER,
    visit_id: p1VisitId,
    payment_type: 'credit',
    items: [{ item_id: ITEM, qty: 3 }],
  });
  check('تعديل الفاتورة في زيارة مفتوحة (ب)', editInvRes.status === 200);
  const p1InvAfter = await one('SELECT * FROM invoices WHERE id=?', [p1Inv.id]);
  check('تحديث إجمالي الفاتورة بعد التعديل', Number(p1InvAfter.grand_total) > Number(p1Inv.grand_total));
  check('تسجيل تعديل الفاتورة في audit_log', (await count("SELECT COUNT(*) c FROM audit_log WHERE entity_type='invoice' AND entity_id=? AND action='invoice_draft_updated'", [p1Inv.id])) >= 1);

  // إنشاء تحصيل وتعديله
  const p1ColPost = await rep.post(`/visits/${p1VisitId}/collections`, {
    customer_id: CREDIT_CUSTOMER,
    amount: p1InvAfter.grand_total,
    alloc_invoice_id: [p1Inv.id],
    alloc_amount: [p1InvAfter.grand_total],
  });
  check('EJS حفظ التحصيل يوجّه إلى /visits/:id (أ)', (p1ColPost.headers.get('location') || '').endsWith(`/visits/${p1VisitId}`));
  const p1Col = await one('SELECT * FROM customer_receipts WHERE visit_id=? ORDER BY id DESC LIMIT 1', [p1VisitId]);

  const halfAmt = money.round(money.div(p1InvAfter.grand_total, '2'), 2);
  const editColRes = await putJson(`/api/visits/${p1VisitId}/collections/${p1Col.id}`, {
    amount: halfAmt,
    allocations: [{ invoice_id: p1Inv.id, amount: halfAmt }],
    notes: 'تعديل تحصيل P1',
  });
  check('تعديل التحصيل في زيارة مفتوحة (ب)', editColRes.status === 200);
  check('تسجيل تعديل التحصيل في audit_log', (await count("SELECT COUNT(*) c FROM audit_log WHERE entity_type='customer_receipt' AND entity_id=? AND action='collection_updated'", [p1Col.id])) >= 1);

  // إنشاء مرتجع على فاتورة الفحص وتعديله
  const p1InvLine = await one('SELECT id FROM invoice_items WHERE invoice_id=? LIMIT 1', [p1Inv.id]);
  const p1RetPost = await rep.post('/invoice-returns', {
    invoice_id: p1Inv.id,
    visit_id: p1VisitId,
    'invoice_item_id[]': [p1InvLine.id],
    'qty[]': [1],
    notes: 'مرتجع P1',
  });
  check('EJS حفظ المرتجع يوجّه إلى /visits/:id (أ)', (p1RetPost.headers.get('location') || '').endsWith(`/visits/${p1VisitId}`));
  const p1Ret = await one('SELECT * FROM invoice_returns WHERE visit_id=? ORDER BY id DESC LIMIT 1', [p1VisitId]);

  const editRetRes = await putJson(`/api/visits/${p1VisitId}/returns/${p1Ret.id}`, {
    items: [{ invoice_item_id: p1InvLine.id, qty: 2 }],
    notes: 'تعديل مرتجع P1',
  });
  check('تعديل المرتجع في زيارة مفتوحة (ب)', editRetRes.status === 200);
  check('تسجيل تعديل المرتجع في audit_log', (await count("SELECT COUNT(*) c FROM audit_log WHERE entity_type='invoice_return' AND entity_id=? AND action='invoice_return_updated'", [p1Ret.id])) >= 1);

  // إقفال الزيارة ثم التحقق من رفض التعديل (ب)
  const p1CloseRes = await rep.postJson(`/api/visits/${p1VisitId}/close`, {});
  check('إقفال زيارة P1 بنجاح', p1CloseRes.status === 200);
  check('رفض تعديل الفاتورة بعد إقفال الزيارة (ب)', (await putJson(`/api/invoices/${p1Inv.id}`, {
    customer_id: CREDIT_CUSTOMER, visit_id: p1VisitId, payment_type: 'credit', items: [{ item_id: ITEM, qty: 1 }],
  })).status === 400);
  check('رفض تعديل التحصيل بعد إقفال الزيارة (ب)', (await putJson(`/api/visits/${p1VisitId}/collections/${p1Col.id}`, {
    amount: halfAmt, allocations: [{ invoice_id: p1Inv.id, amount: halfAmt }],
  })).status === 400);
  check('رفض تعديل المرتجع بعد إقفال الزيارة (ب)', (await putJson(`/api/visits/${p1VisitId}/returns/${p1Ret.id}`, {
    items: [{ invoice_item_id: p1InvLine.id, qty: 1 }],
  })).status === 400);

  // ============================================================
  // النتيجة
  // ============================================================
  console.log('\n' + '='.repeat(52));
  console.log(`النتيجة: PASS=${pass}  FAIL=${fail}`);
  console.log('='.repeat(52));

  await db.end();
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nفشل الفحص:', err);
  process.exit(1);
});
