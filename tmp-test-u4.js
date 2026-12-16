const http = require('http');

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

let sessionCookies = null;
(async () => {
  await sleep(3000);

  // اختبار كالأدمن (has all permissions)
  const r = await login('admin', '123456');
  console.log('LOGIN as admin status:', r.status, 'location:', r.headers.location);
  if (r.status !== 302) { console.log('LOGIN FAILED'); process.exitCode = 1; return; }
  sessionCookies = r.cookies;

  await sleep(1000);

  // صفحة أذون الصرف
  const listPage = await getWithCookie('/issue-vouchers', sessionCookies);
  console.log('\nGET /issue-vouchers ->', listPage.status, 'len=', listPage.body.length, 'hasRTL:', listPage.body.includes('dir="rtl"'), 'hasArabic:', /[\u0600-\u06FF]/.test(listPage.body));

  // صفحة بضاعة في الطريق
  const inTransitPage = await getWithCookie('/issue-vouchers/in-transit', sessionCookies);
  console.log('GET /issue-vouchers/in-transit ->', inTransitPage.status, 'len=', inTransitPage.body.length, 'hasRTL:', inTransitPage.body.includes('dir="rtl"'), 'hasArabic:', /[\u0600-\u06FF]/.test(inTransitPage.body));
  console.log('  contains "ببضاعة في الطريق":', inTransitPage.body.includes('ببضاعة في الطريق'));
  console.log('  contains "لا توجد بضاعة في الطريق":', inTransitPage.body.includes('لا توجد بضاعة في الطريق'));

  // استخراج معرف إذن صرف من الصفحة (إذا وجد)
  const voucherMatch = listPage.body.match(/href="\/issue-vouchers\/(\d+)"/);
  if (voucherMatch) {
    const voucherId = voucherMatch[1];
    console.log('\nFound voucher ID:', voucherId);
    const viewPage = await getWithCookie('/issue-vouchers/' + voucherId, sessionCookies);
    console.log('GET /issue-vouchers/' + voucherId + ' ->', viewPage.status, 'len=', viewPage.body.length, 'hasRTL:', viewPage.body.includes('dir="rtl"'));
    console.log('  contains "في الطريق":', viewPage.body.includes('في الطريق'));
    console.log('  contains "قبول البضاعة":', viewPage.body.includes('قبول البضاعة'));
    console.log('  contains "رفض البضاعة":', viewPage.body.includes('رفض البضاعة'));
  } else {
    console.log('\nNo vouchers found in list page.');
  }

  // اختبار كمندوب (sayed.rep)
  await sleep(1000);
  const r2 = await login('sayed.rep', '123456');
  console.log('\nLOGIN as sayed.rep status:', r2.status, 'location:', r2.headers.location);
  if (r2.status === 302) {
    const repCookies = r2.cookies;
    const repInTransit = await getWithCookie('/issue-vouchers/in-transit', repCookies);
    console.log('GET /issue-vouchers/in-transit as rep ->', repInTransit.status, 'len=', repInTransit.body.length, 'hasRTL:', repInTransit.body.includes('dir="rtl"'));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
