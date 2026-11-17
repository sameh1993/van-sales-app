/**
 * فحص سريع لتدفقات تصميم 1.5 (مخازن وخزائن المناديب).
 * التشغيل بعد تشغيل السيرفر: node scripts/smoke-test-15.js
 */
const mysql = require('mysql2/promise');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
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
    const body = new URLSearchParams({ username, password });
    const res = await request('/login', { method: 'POST', body });
    return res;
  }
  async function post(path, data) {
    return request(path, { method: 'POST', body: new URLSearchParams(data) });
  }
  async function get(path) { return request(path); }
  return { request, login, post, get };
}

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'van_sales_system',
    dateStrings: true
  });

  async function q(sql, params = []) {
    const [rows] = await db.query(sql, params);
    return rows;
  }
  async function one(sql, params = []) {
    return (await q(sql, params))[0];
  }

  const admin = makeClient();
  const rep = makeClient();
  const keeper = makeClient();
  const acc = makeClient();

  console.log('\n[تسجيل الدخول]');
  check('admin login', (await admin.login('admin')).status === 302);
  check('rep login', (await rep.login('sayed.rep')).status === 302);
  check('keeper login', (await keeper.login('hossam.wk')).status === 302);
  check('accountant login', (await acc.login('ahmed.acc')).status === 302);

  check('rep dashboard 200', (await rep.get('/dashboard')).status === 200);
  check('admin dashboard 200', (await admin.get('/dashboard')).status === 200);

  console.log('\n[فوركاست -> اعتماد -> إذن صرف]');
  const beforeMainStock = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=1 AND item_id=1");
  const fore = await rep.post('/forecasts', {
    forecast_date: '2026-11-14', item_id: '1', proposed_qty: '10'
  });
  check('rep creates forecast', fore.status === 302);
  const forecast = await one('SELECT * FROM forecasts ORDER BY id DESC LIMIT 1');
  check('forecast proposed', forecast && forecast.status === 'proposed', JSON.stringify(forecast));

  const approve = await admin.post(`/forecasts/${forecast.id}/approve`, {
    item_id: '1', approved_qty: '10'
  });
  check('admin approves forecast', approve.status === 302);
  const voucher = await one('SELECT * FROM issue_vouchers ORDER BY id DESC LIMIT 1');
  check('issue voucher created draft', voucher && voucher.status === 'draft', JSON.stringify(voucher));
  check('voucher targets rep warehouse', voucher && voucher.to_warehouse_id === 2, voucher && String(voucher.to_warehouse_id));

  const issue = await keeper.post(`/issue-vouchers/${voucher.id}/issue`, {});
  check('keeper issues voucher', issue.status === 302);
  const afterMainStock = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=1 AND item_id=1");
  const repStock = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=2 AND item_id=1");
  check('main stock -10', Number(beforeMainStock.qty) - Number(afterMainStock.qty) === 10,
    `${beforeMainStock.qty} -> ${afterMainStock.qty}`);
  check('rep stock +10', Number(repStock.qty) === 10, String(repStock.qty));

  console.log('\n[فاتورة كاش من مخزن المندوب]');
  const beforeTreasury = await one('SELECT balance FROM treasuries WHERE id=2');
  const cashInv = await rep.post('/invoices', {
    customer_id: '1', payment_type: 'cash', item_id: ['1'], qty: ['2']
  });
  check('cash invoice saved', cashInv.status === 302);
  const inv1 = await one('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
  check('invoice total 130.00', inv1 && Number(inv1.grand_total) === 130, inv1 && inv1.grand_total);
  check('invoice linked to rep warehouse', inv1 && inv1.warehouse_id === 2);
  check('invoice linked to rep treasury', inv1 && inv1.treasury_id === 2);
  const afterTreasury = await one('SELECT balance FROM treasuries WHERE id=2');
  check('treasury +130', Number(afterTreasury.balance) - Number(beforeTreasury.balance) === 130,
    `${beforeTreasury.balance} -> ${afterTreasury.balance}`);
  const repStock2 = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=2 AND item_id=1");
  check('rep stock -2', Number(repStock2.qty) === 8, String(repStock2.qty));

  console.log('\n[فاتورة آجل]');
  const cust2Before = await one('SELECT balance FROM customers WHERE id=2');
  const creditInv = await rep.post('/invoices', {
    customer_id: '2', payment_type: 'credit', item_id: ['1'], qty: ['3']
  });
  check('credit invoice saved', creditInv.status === 302);
  const cust2After = await one('SELECT balance FROM customers WHERE id=2');
  check('customer balance +195',
    Number(cust2After.balance) - Number(cust2Before.balance) === 195,
    `${cust2Before.balance} -> ${cust2After.balance}`);

  console.log('\n[منع البيع بأكثر من الرصيد]');
  const oversell = await rep.post('/invoices', {
    customer_id: '1', payment_type: 'cash', item_id: ['1'], qty: ['99']
  });
  const invCount = await one('SELECT COUNT(*) c FROM invoices');
  check('oversell rejected (no new invoice)', Number(invCount.c) === 2, String(invCount.c));
  check('oversell redirected', oversell.status === 302);

  console.log('\n[تسوية مخزن وخزنة]');
  const settle = await rep.post('/settlements', {
    item_id: ['1'], actual_qty: ['7'], actual_cash: '100', notes: 'فحص'
  });
  check('settlement saved', settle.status === 302);
  const settlement = await one('SELECT * FROM settlements ORDER BY id DESC LIMIT 1');
  check('settlement closed', settlement && settlement.status === 'closed');
  check('cash variance -30', settlement && Number(settlement.cash_variance) === -30,
    settlement && settlement.cash_variance);
  const repStock3 = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=2 AND item_id=1");
  check('stock adjusted to 7', Number(repStock3.qty) === 7, String(repStock3.qty));
  const treasuryAfterSettle = await one('SELECT balance FROM treasuries WHERE id=2');
  check('settlement cash variance applied', Number(treasuryAfterSettle.balance) === 100,
    String(treasuryAfterSettle.balance));

  console.log('\n[توريد نقدية جزئي + تأكيد المحاسب]');
  const mainBefore = await one('SELECT balance FROM treasuries WHERE id=1');
  const remit = await rep.post('/cash-remittances', { amount: '100', notes: 'فحص' });
  check('remittance created', remit.status === 302);
  const cr = await one('SELECT * FROM cash_remittances ORDER BY id DESC LIMIT 1');
  check('remittance pending', cr && cr.status === 'pending', cr && cr.status);
  check('remittance from rep treasury', cr && cr.from_treasury_id === 2);
  const repTreasuryAfterRemit = await one('SELECT balance FROM treasuries WHERE id=2');
  check('rep treasury -100', Number(repTreasuryAfterRemit.balance) === 0,
    String(repTreasuryAfterRemit.balance));
  const mainAfterRemit = await one('SELECT balance FROM treasuries WHERE id=1');
  check('main treasury +100',
    (Number(mainAfterRemit.balance) - Number(mainBefore.balance)) === 100,
    `${mainBefore.balance} -> ${mainAfterRemit.balance}`);

  const confirm = await acc.post(`/cash-remittances/${cr.id}/confirm`, {});
  check('accountant confirms remittance', confirm.status === 302);
  const cr2 = await one('SELECT * FROM cash_remittances WHERE id=?', [cr.id]);
  check('remittance confirmed', cr2.status !== 'pending' && cr2.confirmed_by,
    JSON.stringify({ status: cr2.status, by: cr2.confirmed_by }));

  console.log('\n[إقفال يومي للخزنة]');
  const close = await rep.post('/treasuries/2/close', { closing_date: '2026-11-13' });
  check('treasury daily close', close.status === 302);
  const closing = await one(
    'SELECT * FROM treasury_daily_closings WHERE treasury_id=2 AND closing_date=?', ['2026-11-13']);
  check('closing row saved', !!closing, JSON.stringify(closing));

  console.log('\n[تحويل بين المخازن]');
  const wh3Before = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=3 AND item_id=2");
  const transfer = await keeper.post('/transfers', {
    from_warehouse_id: '1', to_warehouse_id: '3', item_id: ['2'], qty: ['5']
  });
  check('transfer saved', transfer.status === 302);
  const wh3After = await one(
    "SELECT qty FROM warehouse_current_stock WHERE warehouse_id=3 AND item_id=2");
  check('target warehouse +5',
    Number(wh3After ? wh3After.qty : 0) - Number(wh3Before ? wh3Before.qty : 0) === 5,
    `${wh3Before ? wh3Before.qty : 0} -> ${wh3After ? wh3After.qty : 0}`);

  console.log('\n[صفحات]');
  for (const [label, path] of [
    ['forecasts list', '/forecasts'],
    ['issue vouchers', '/issue-vouchers'],
    ['settlements', '/settlements'],
    ['cash remittances', '/cash-remittances'],
    ['treasuries', '/treasuries'],
    ['treasury ledger', '/treasuries/2'],
    ['transfers', '/transfers'],
    ['transfers new', '/transfers/new'],
    ['users', '/users'],
    ['items', '/items']
  ]) {
    const res = await admin.get(path);
    check(label + ' 200', res.status === 200, 'status ' + res.status);
  }

  for (const [label, path] of [
    ['invoices new', '/invoices/new'],
    ['settlements new', '/settlements/new'],
    ['cash remittance new', '/cash-remittances/new'],
    ['rep treasuries', '/treasuries']
  ]) {
    const res = await rep.get(path);
    check(label + ' 200', res.status === 200, 'status ' + res.status);
  }

  const reportTypes = ['sales_by_rep', 'sales_by_item', 'sales_by_customer', 'customer_balances',
    'rep_performance', 'inventory_variance', 'top_items', 'warehouse_ledger',
    'rep_stock', 'treasury_balances', 'treasury_ledger', 'lost_sales'];
  for (const t of reportTypes) {
    const res = await admin.get('/reports?type=' + t + '&from=2026-11-01&to=2026-11-30');
    check('report ' + t, res.status === 200, 'status ' + res.status);
  }

  const repReports = await rep.get('/reports');
  check('rep blocked from reports', repReports.status === 302);

  console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`);
  await db.end();
  process.exitCode = fail ? 1 : 0;
}

main().catch((err) => {
  console.error('خطأ في الفحص:', err);
  process.exitCode = 1;
});
