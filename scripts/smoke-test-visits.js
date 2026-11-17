/**
 * فحص سريع لتجربة الزيارة ومرتجع العميل:
 *
 *   زيارة → فاتورة مربوطة بالزيارة → مرتجع كاش مربوط بالزيارة والفاتورة
 *   → مرتجع آجل → منع الزيادة على الكمية → منع تكرار المرتجع.
 *
 * التشغيل بعد تشغيل السيرفر على داتابيز الاختبار:
 *   DB_NAME=van_sales_refactor BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-visits.js
 *
 * السكربت بيهيّئ رصيد بضاعة في مخزن المندوب عن طريق stockService
 * (نفس مسار الحركة الحقيقي) عشان الـ Ledger يبقى متسق.
 */
const mysql = require('mysql2/promise');
const money = require('../services/money');
const stock = require('../services/stockService');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

const REP_WAREHOUSE = 2;   // مخزن المندوب sayed.rep
const REP_TREASURY = 2;    // خزنة المندوب sayed.rep
const REP_ID = 1;
const ITEM = 1;
const CASH_CUSTOMER = 1;   // شريحة أسعار wholesale → سعر الوحدة 65
const CREDIT_CUSTOMER = 2; // شريحة أسعار wholesale → سعر الوحدة 65
const UNIT_PRICE = '65.0000';

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}
function eqMoney(actual, expected) {
  return actual !== null && actual !== undefined && money.isZero(money.sub(actual, expected));
}

/** يبني body يدعم المصفوفات (item_id[] / qty[]) */
function buildBody(data) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else params.append(key, value);
  }
  return params;
}

function makeClient() {
  const jar = new Map();
  async function request(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (jar.size) headers.cookie = [...jar.entries()].map(([k, v]) => k + '=' + v).join('; ');
    const res = await fetch(BASE + path, { ...opts, headers, redirect: 'manual' });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of setCookies) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      jar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    return res;
  }
  async function login(username, password = '123456') {
    return request('/login', { method: 'POST', body: new URLSearchParams({ username, password }) });
  }
  async function post(path, data) {
    return request(path, { method: 'POST', body: buildBody(data) });
  }
  async function get(path) { return request(path); }
  return { request, login, post, get };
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
    warehouseId: REP_WAREHOUSE, itemId: ITEM, direction: 'in', qty: 20,
    type: 'issue_in', refTable: 'smoke_test_visits', refId: 1,
  });
  await db.commit();
  check('rep stock seeded = 20', await stockQty(REP_WAREHOUSE, ITEM) === 20);

  const today = (await one('SELECT CURDATE() AS d')).d;

  const rep = makeClient();
  const admin = makeClient();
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
  // 2. فاتورة كاش مربوطة بالزيارة
  // ============================================================
  console.log('\n[2. فاتورة كاش مربوطة بالزيارة]');
  const treasuryBefore = await treasuryBalance(REP_TREASURY);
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
  check('invoice grand total 130', cashInvoice && eqMoney(cashInvoice.grand_total, '130'), cashInvoice && cashInvoice.grand_total);
  check('treasury +130', eqMoney(money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore), '130'));
  check('rep stock -2 (18)', (await stockQty(REP_WAREHOUSE, ITEM)) === 18);

  const cashItem = await one(
    'SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id LIMIT 1', [cashInvoice.id]
  );
  check('invoice item qty 2', cashItem && Number(cashItem.qty) === 2);
  check('invoice item net total 130', cashItem && eqMoney(cashItem.line_total, '130'), cashItem && cashItem.line_total);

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
  const autoVisit = await one('SELECT * FROM visits WHERE id=?', [creditInvoice.visit_id]);
  check('auto visit customer = 2', autoVisit && Number(autoVisit.customer_id) === CREDIT_CUSTOMER);
  check('auto visit open', autoVisit && autoVisit.status === 'open');
  check('auto visit number prefix VIS', autoVisit && /^VIS-\d{4}-\d{6}$/.test(autoVisit.visit_no));
  check('customer balance +195', eqMoney(
    money.sub((await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance, custBefore), '195'
  ));
  check('rep stock -3 (15)', (await stockQty(REP_WAREHOUSE, ITEM)) === 15);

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
  // 4. مرتجع كاش مربوط بالزيارة والفاتورة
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
  check('return status active', cashReturn && cashReturn.status === 'active');
  check('return grand total 65', cashReturn && eqMoney(cashReturn.grand_total, '65'), cashReturn && cashReturn.grand_total);

  const returnItem = await one(
    'SELECT * FROM invoice_return_items WHERE invoice_return_id=? LIMIT 1', [cashReturn.id]
  );
  check('return item qty 1', returnItem && Number(returnItem.qty) === 1);
  check('return item linked to invoice item',
    returnItem && Number(returnItem.invoice_item_id) === Number(cashItem.id));
  check('return item unit price 65 (server snapshot)',
    returnItem && eqMoney(returnItem.unit_price, UNIT_PRICE), returnItem && returnItem.unit_price);
  check('return item line total 65', returnItem && eqMoney(returnItem.line_total, '65'));

  check('rep stock back +1 (16)', (await stockQty(REP_WAREHOUSE, ITEM)) === 16);

  const returnTx = await one(
    `SELECT * FROM treasury_transactions
     WHERE reference_table='invoice_returns' AND reference_id=? ORDER BY id DESC LIMIT 1`, [cashReturn.id]
  );
  check('treasury tx type sale_return_cash', returnTx && returnTx.transaction_type === 'sale_return_cash');
  check('treasury tx from rep treasury', returnTx && Number(returnTx.from_treasury_id) === REP_TREASURY);
  check('treasury tx amount 65', returnTx && eqMoney(returnTx.amount, '65'));
  check('treasury -65', eqMoney(money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore), '65'));

  const stockMove = await one(
    `SELECT * FROM warehouse_transactions
     WHERE reference_table='invoice_returns' AND reference_id=? AND transaction_type='sale_return'
     ORDER BY id DESC LIMIT 1`, [cashReturn.id]
  );
  check('stock ledger sale_return in', stockMove && stockMove.direction === 'in' && Number(stockMove.qty) === 1);
  check('stock ledger targets rep warehouse', stockMove && Number(stockMove.warehouse_id) === REP_WAREHOUSE);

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
  check('stock unchanged after rejection', (await stockQty(REP_WAREHOUSE, ITEM)) === 16);
  check('treasury unchanged after rejection', eqMoney(
    money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore), '65'
  ));

  // ============================================================
  // 6. إرجاع باقي الكمية ثم منع التكرار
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
  check('stock back to 17', (await stockQty(REP_WAREHOUSE, ITEM)) === 17);
  check('treasury back to 0', eqMoney(money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore), '0'));

  const returnsBeforeDouble = await count('SELECT COUNT(*) c FROM invoice_returns');
  await rep.post('/invoice-returns', {
    invoice_id: cashInvoice.id,
    'invoice_item_id[]': [cashItem.id],
    'qty[]': [1],
  });
  check('double return rejected', (await count('SELECT COUNT(*) c FROM invoice_returns')) === returnsBeforeDouble);

  const returnedTotal = await one(
    `SELECT COALESCE(SUM(iri.qty),0) AS qty
     FROM invoice_return_items iri JOIN invoice_returns ir ON ir.id=iri.invoice_return_id
     WHERE iri.invoice_item_id=? AND ir.status='active'`, [cashItem.id]
  );
  check('total returned qty = invoice qty (2)', Number(returnedTotal.qty) === 2, String(returnedTotal.qty));

  // ============================================================
  // 7. مرتجع آجل → خصم من رصيد العميل
  // ============================================================
  console.log('\n[7. مرتجع آجل]');
  const creditItem = await one(
    'SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id LIMIT 1', [creditInvoice.id]
  );
  const custBeforeReturn = (await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance;

  const creditReturnRes = await rep.post('/invoice-returns', {
    invoice_id: creditInvoice.id,
    visit_id: autoVisit.id,
    'invoice_item_id[]': [creditItem.id],
    'qty[]': [2],
  });
  check('credit return saved', creditReturnRes.status === 302);

  const creditReturn = await one('SELECT * FROM invoice_returns ORDER BY id DESC LIMIT 1');
  check('credit return refund_type credit', creditReturn && creditReturn.refund_type === 'credit');
  check('credit return total 130', creditReturn && eqMoney(creditReturn.grand_total, '130'));
  check('credit return has no treasury', creditReturn && creditReturn.treasury_id === null);
  check('customer balance -130', eqMoney(
    money.sub((await one('SELECT balance FROM customers WHERE id=?', [CREDIT_CUSTOMER])).balance, custBeforeReturn), '-130'
  ));
  check('stock back +2 (19)', (await stockQty(REP_WAREHOUSE, ITEM)) === 19);
  check('no cash movement for credit return', eqMoney(
    money.sub(await treasuryBalance(REP_TREASURY), treasuryBefore), '0'
  ));

  // ============================================================
  // 8. قفل الزيارة ومنع التسجيل عليها
  // ============================================================
  console.log('\n[8. قفل الزيارة]');
  const closeRes = await rep.post('/visits/' + visitA.id + '/close', {});
  check('close visit redirects', closeRes.status === 302);
  check('visit status completed',
    (await one('SELECT status FROM visits WHERE id=?', [visitA.id])).status === 'completed');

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
  // 9. إلغاء زيارة فيها حركات ممنوع، وزيارة فاضية تتلغي
  // ============================================================
  console.log('\n[9. إلغاء الزيارة]');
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
  // 10. صفحات القوائم
  // ============================================================
  console.log('\n[10. صفحات القوائم]');
  check('visits list 200 (rep)', (await rep.get('/visits')).status === 200);
  check('invoice-returns list 200 (rep)', (await rep.get('/invoice-returns')).status === 200);
  check('visits list 200 (admin)', (await admin.get('/visits')).status === 200);
  check('invoice-returns list 200 (admin)', (await admin.get('/invoice-returns')).status === 200);
  check('visit detail 200 (admin)', (await admin.get('/visits/' + visitA.id)).status === 200);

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
