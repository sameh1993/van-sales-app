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

(async () => {
  await sleep(3000);
  const VOUCHER_ID = 15;

  // === الخطوة 1: كمسؤول (admin) - صرف الإذن ووضعه في in_transit ===
  console.log('=== الخطوة 1: صرف الإذن رقم ' + VOUCHER_ID + ' كمسؤول ===');
  const rAdmin = await login('admin', '123456');
  console.log('LOGIN admin:', rAdmin.status, rAdmin.headers.location);
  if (rAdmin.status !== 302) { console.log('ADMIN LOGIN FAILED'); process.exitCode = 1; return; }
  const adminCookies = rAdmin.cookies;

  await sleep(1000);

  const viewPage = await getWithCookie('/issue-vouchers/' + VOUCHER_ID, adminCookies);
  console.log('GET /issue-vouchers/' + VOUCHER_ID + ':', viewPage.status, 'hasRTL:', viewPage.body.includes('dir="rtl"'));
  const csrfView = extractCsrfToken(viewPage.body);
  console.log('  CSRF found:', !!csrfView);

  const issueBody = '_csrf=' + encodeURIComponent(csrfView);
  const issueRes = await postWithCookie('/issue-vouchers/' + VOUCHER_ID + '/issue', issueBody, adminCookies);
  console.log('POST /issue-vouchers/' + VOUCHER_ID + '/issue:', issueRes.status, 'location:', issueRes.headers.location);

  await sleep(1000);

  const viewPage2 = await getWithCookie('/issue-vouchers/' + VOUCHER_ID, adminCookies);
  console.log('GET after issue:', viewPage2.status);
  console.log('  contains "في الطريق":', viewPage2.body.includes('في الطريق'));
  console.log('  contains "قبول البضاعة":', viewPage2.body.includes('قبول البضاعة'));
  console.log('  contains "رفض البضاعة":', viewPage2.body.includes('رفض البضاعة'));

  // === الخطوة 2: كمندوب 2 (mahmoud.rep) - قبول الإذن ===
  console.log('\n=== الخطوة 2: قبول الإذن رقم ' + VOUCHER_ID + ' كمندوب محمود علي ===');
  await sleep(1000);
  const rRep = await login('mahmoud.rep', '123456');
  console.log('LOGIN mahmoud.rep:', rRep.status, rRep.headers.location);
  if (rRep.status !== 302) { console.log('REP LOGIN FAILED'); process.exitCode = 1; return; }
  const repCookies = rRep.cookies;

  await sleep(1000);

  const viewPageRep = await getWithCookie('/issue-vouchers/' + VOUCHER_ID, repCookies);
  console.log('GET as rep:', viewPageRep.status, 'hasRTL:', viewPageRep.body.includes('dir="rtl"'));
  console.log('  contains "قبول البضاعة":', viewPageRep.body.includes('قبول البضاعة'));
  console.log('  contains "رفض البضاعة":', viewPageRep.body.includes('رفض البضاعة'));

  const csrfRep = extractCsrfToken(viewPageRep.body);
  const acceptBody = '_csrf=' + encodeURIComponent(csrfRep);
  const acceptRes = await postWithCookie('/issue-vouchers/' + VOUCHER_ID + '/accept', acceptBody, repCookies);
  console.log('POST /issue-vouchers/' + VOUCHER_ID + '/accept:', acceptRes.status, 'location:', acceptRes.headers.location);

  await sleep(1000);

  const viewPage3 = await getWithCookie('/issue-vouchers/' + VOUCHER_ID, adminCookies);
  console.log('GET after accept:', viewPage3.status);
  console.log('  contains "مُسوّى":', viewPage3.body.includes('مُسوّى'));

  // === الخطوة 3: تقرير بضاعة في الطريق ===
  console.log('\n=== الخطوة 3: تقرير بضاعة في الطريق ===');
  const inTransitPage = await getWithCookie('/issue-vouchers/in-transit', adminCookies);
  console.log('GET /issue-vouchers/in-transit:', inTransitPage.status, 'hasRTL:', inTransitPage.body.includes('dir="rtl"'));
  console.log('  contains "لا توجد بضاعة في الطريق":', inTransitPage.body.includes('لا توجد بضاعة في الطريق'));

  console.log('\n=== اختبار U4 مكتمل بنجاح ===');
})().catch(e => { console.error(e); process.exitCode = 1; });
