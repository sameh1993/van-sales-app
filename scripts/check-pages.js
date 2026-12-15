/**
 * فحص الصفحات (smoke للـ views) — بيسجّل دخول كـ admin ويجيب كل صفحة.
 * بيفشل لو أي صفحة رجّعت 500 أو أكتر.
 *
 * التشغيل بعد تشغيل السيرفر:
 *   BASE_URL=http://127.0.0.1:3101 node scripts/check-pages.js
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

const PAGES = [
  '/dashboard',
  '/warehouses', '/warehouses/new', '/warehouses/1/items',
  '/items', '/items/new',
  '/customers', '/customers/new',
  '/suppliers', '/suppliers/new',
  '/users', '/users/new', '/users/1/edit',
  '/forecasts', '/forecasts/new',
  '/issue-vouchers', '/issue-vouchers/1',
  '/receipt-vouchers', '/receipt-vouchers/new',
  '/return-vouchers', '/return-vouchers/new',
  '/transfers', '/transfers/new',
  '/invoices', '/invoices/new',
  '/visits', '/visits/new',
  '/invoice-returns', '/invoice-returns/new',
  '/settlements', '/settlements/new', '/settlements/1',
  '/cash-remittances', '/cash-remittances/new',
  '/treasuries', '/treasuries/1',
  '/price-lists', '/price-lists/new',
  '/promotions', '/promotions/new',
];

const REPORTS = [
  'sales_by_rep', 'sales_by_item', 'sales_by_customer', 'customer_balances',
  'rep_performance', 'inventory_variance', 'top_items', 'warehouse_ledger',
  'rep_stock', 'treasury_balances', 'treasury_ledger', 'sales_discounts',
  'promotion_usage', 'lost_sales',
];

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
  return { request };
}

(async () => {
  const client = makeClient();

  const loginPage = await client.request('/login');
  const loginHtml = await loginPage.text();
  const csrf = loginHtml.match(/name="_csrf" value="([^"]+)"/)?.[1];
  const login = await client.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'admin', password: '123456', _csrf: csrf || '' }),
  });
  check('admin login', login.status === 302 || login.status === 200, String(login.status));

  for (const path of PAGES) {
    const res = await client.request(path);
    check(`GET ${path}`, res.status < 500, String(res.status));
  }

  for (const type of REPORTS) {
    const res = await client.request('/reports?type=' + type);
    check(`REPORT ${type}`, res.status < 500, String(res.status));
  }

  console.log(`\n${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((err) => {
  console.error('ERR', err.message);
  process.exit(1);
});
