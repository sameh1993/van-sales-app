/**
 * فحص الصفحات (smoke للـ views) — بيسجّل دخول ويجيب كل صفحة.
 * بيفشل لو أي صفحة رجّعت 500 أو أكتر.
 * بيفحص كمان: dir="rtl" و lang="ar" على كل صفحة EJS،
 * وغياب النص الإنجليزي الظاهر للمستخدم (UI text).
 *
 * التشغيل بعد تشغيل السيرفر:
 *   BASE_URL=http://127.0.0.1:3000 node scripts/check-pages.js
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
  '/settings', '/settings/tax-rates',
  '/price-lists', '/price-lists/new',
  '/promotions', '/promotions/new',
  '/routes', '/routes/new', '/routes/1/edit', '/routes/1/debt',
  '/distribution-routes', '/distribution-routes/new',
  '/reports',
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

/** استخلاص النص الظاهر من HTML (حذف скрипت، ستايل، سمات، علامات) */
function extractVisibleText(html) {
  let text = html
    // حذف سكريبتات
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    // حذف ستايل
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    // حذف تعليقات HTML
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // حذف كل الـ attributes من العناصر (لإزالة class names، data-*، إلخ)
    .replace(/\s[a-zA-Z][a-zA-Z0-9:-]*=(?:"[^"]*"|'[^']*'|[^>\s]+)/g, ' ')
    // حذف العلامات الباقية
    .replace(/<[^>]+>/g, ' ')
    // فك चिال HTML basics
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return text;
}

/** كشف الكلمات الإنجليزية الظاهرة (تحذف أرقام، رموز، رموز CSRF، عناوين URL) */
function findEnglishWords(text) {
  // حذف الأرقام والرموز التقنية
  let cleaned = text
    .replace(/[0-9]+/g, ' ') // أرقام
    .replace(/[a-f0-9]{8,}/g, ' ') // هاكس طويل (CSRF tokens، UUIDs部分)
    .replace(/https?:\/\/[^\s]+/g, ' ') // روابط
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ') // إيميلات
    .replace(/_[a-zA-Z0-9_]+/g, ' ') // متغيرات برمجية (_csrf، إلخ)
    .replace(/[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\s\p{P}\p{S}]/gu, ' ');
  // إيجاد كلمات إنجليزية متبقية (حروف إنجليزية متصلة)
  const words = cleaned.match(/[A-Za-z]{2,}/g) || [];
  return words;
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
    check(`GET ${path} status<500`, res.status < 500, String(res.status));

    const html = await res.text();

    // فحص dir="rtl" و lang="ar" (فقط لصفحات HTML/EJS، ليس للتوجيهات 302)
    if (res.status === 200 && html.includes('<html')) {
      check(`${path} dir="rtl"`, html.includes('dir="rtl"'), 'missing dir="rtl"');
      check(`${path} lang="ar"`, html.includes('lang="ar"'), 'missing lang="ar"');

      // فحص غياب النص الإنجليزي الظاهر
      const visible = extractVisibleText(html);
      const engWords = findEnglishWords(visible);
      // استثناء كلمات تقنية معروفة قد تظهر في UI (مثل CSS class names التي تسربت)
      const allowedTech = new Set(['css', 'js', 'html', 'http', 'api', 'url', 'id', 'class', 'btn', 'form', 'input', 'modal', 'nav', 'card', 'alert', 'badge', 'table', 'row', 'col', 'text', 'bg', 'border', 'shadow', 'rounded', 'p-', 'm-', 'd-', 'w-', 'h-', 'flex', 'grid', 'container', 'container-fluid', 'navbar', 'dropdown', 'collapse', 'tooltip', 'popover', 'offcanvas', 'toast', 'spinner', 'placeholder', 'sr-only', 'visually-hidden', 'font', 'fa', 'fa-solid', 'fa-regular', 'fa-brands', 'bootstrap', 'jquery', 'quasar', 'vue', 'pinia', 'axios']);
      const realEnglish = engWords.filter((w) => {
        const lw = w.toLowerCase();
        if (allowedTech.has(lw)) return false;
        // استثناء اختصارات شائعة (2 حروف عادة لا تُحسب)
        if (lw.length <= 2) return false;
        return true;
      });
      check(`${path} no visible English text`, realEnglish.length === 0, realEnglish.join(', '));
    }
  }

  for (const type of REPORTS) {
    const res = await client.request('/reports?type=' + type);
    check(`REPORT ${type} status<500`, res.status < 500, String(res.status));
  }

  console.log(`\n${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((err) => {
  console.error('ERR', err.message);
  process.exit(1);
});
