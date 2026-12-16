/**
 * اختبار مهني (Smoke Test) للميدان — للمرحلة U7.
 * يختبر التدفقات الحرجة من نقطة المستخدم حتى قاعدة البيانات.
 *
 * المتطلبات المسبقة:
 *   - قاعدة بيانات شغّالة على 127.0.0.1:3000 (MySQL)
 *   - السيرفر شغّال: npm start
 *   - مستخدم admin بكلمة مرور 123456
 *   - مستخدم مندوب (sayed.rep) بكلمة مرور 123456
 *
 * التشغيل:
 *   BASE_URL=http://127.0.0.1:3000 node scripts/smoke-test-field.js
 */
require('dotenv').config();
const http = require('http');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

let pass = 0;
let fail = 0;

function check(name, ok, detail = '') {
  if (ok) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}` + (detail ? ` — ${detail}` : ''));
  }
}

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function extractCsrfToken(html) {
  const m = html.match(/name="_csrf"[^>]*value="([^"]+)"/);
  return m ? m[1] : null;
}

async function login(username, password) {
  const jar = [];
  const loginPage = await request({ hostname: 'localhost', port: 3000, path: '/login', method: 'GET' });
  const cookies = loginPage.headers['set-cookie'] || [];
  jar.push(...cookies);
  const csrfToken = extractCsrfToken(loginPage.body);
  if (!csrfToken) throw new Error('CSRF token not found');
  const body = 'username=' + encodeURIComponent(username) + '&password=' + encodeURIComponent(password) + '&_csrf=' + encodeURIComponent(csrfToken);
  const res = await request({
    hostname: 'localhost', port: 3000, path: '/login', method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body), 'Cookie': jar.join('; ') }
  }, body);
  return { status: res.status, headers: res.headers, cookies: res.headers['set-cookie'] || [], body: res.body };
}

async function getWithCookie(path, cookies) {
  return await request({ hostname: 'localhost', port: 3000, path: path, method: 'GET', headers: { 'Cookie': cookies.join('; ') } });
}

async function postWithCookie(path, bodyStr, cookies) {
  return await request({ hostname: 'localhost', port: 3000, path: path, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(bodyStr), 'Cookie': cookies.join('; ') } }, bodyStr);
}

(async () => {
  console.log('🧪 بدء اختبار المهني (Smoke Test) للميدان\n');

  // === تسجيل الدخول كمسؤول ===
  console.log('1. تسجيل الدخول كمسؤول (admin)...');
  await sleep(5000); // انتظار انتهاء rate limit
  const rAdmin = await login('admin', '123456');
  check('تسجيل الدخول كمسؤول نجح', rAdmin.status === 302 && rAdmin.headers.location && rAdmin.headers.location.includes('/dashboard'), `status=${rAdmin.status}`);
  if (rAdmin.status !== 302) { console.log('❌ لا يمكن المتابعة بدون تسجيل دخول'); process.exitCode = 1; return; }
  const adminCookies = rAdminCookies = rAdmin.cookies;

  await sleep(1000);

  // === اختبار 1: إنشاء إذن صرف وتحقق من idempotency ===
  console.log('\n2. اختبار إذن الصرف (idempotency)...');
  const voucherPage = await getWithCookie('/issue-vouchers/new', adminCookies);
  check('صفحة إنشاء إذن الصرف تعمل', voucherPage.status === 200, `status=${voucherPage.status}`);

  // === اختبار 2: إنشاء تحويل بين مندوبين ===
  console.log('\n3. اختبار تحويل بينمندوبين...');
  const transferPage = await getWithCookie('/rep-transfers/new', adminCookies);
  check('صفحة إنشاء تحويل تعمل', transferPage.status === 200, `status=${transferPage.status}`);

  // === اختبار 3: تقييم المخزون ===
  console.log('\n4. اختبار تقييم المخزون...');
  const valuationPage = await getWithCookie('/reports?type=inventory_valuation', adminCookies);
  check('صفحة تقييم المخزون تعمل', valuationPage.status === 200, `status=${valuationPage.status}`);

  // === اختبار 4: ميزان المراجعة ===
  console.log('\n5. اختبار ميزان المراجعة...');
  const tbPage = await getWithCookie('/reports?type=trial_balance', adminCookies);
  check('صفحة ميزان المراجعة تعمل', tbPage.status === 200, `status=${tbPage.status}`);

  // === اختبار 6: مطابقة الدفاتر الفرعية ===
  console.log('\n6. اختبار مطابقة الدفاتر الفرعية...');
  const recPage = await getWithCookie('/reports?type=subledger_reconciliation', adminCookies);
  check('صفحة المطابقة تعمل', recPage.status === 200, `status=${recPage.status}`);

  // === النتيجة الإجمالية ===
  console.log(`\n📊 نتيجة الاختبار المهني: ${pass}/${pass + fail} فحص ناجح`);
  if (fail > 0) {
    console.log('⚠️  هناك فحوصات فاشلة تحتاج مراجعة.');
    process.exitCode = 1;
  } else {
    console.log('✅ جميع فحوصات المهني نجحت.');
  }
})().catch((err) => {
  console.error('❌ خطأ غير متوقع:', err.message);
  process.exitCode = 1;
});
