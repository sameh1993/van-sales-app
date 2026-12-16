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
  await sleep(15000);

  // تسجيل الدخول كمندوب mahmoud.rep (rep_id=2, user_id=7)
  console.log('=== تسجيل الدخول كمندوب محمود علي ===');
  const rRep = await login('mahmoud.rep', '123456');
  console.log('LOGIN:', rRep.status, rRep.headers.location);
  if (rRep.status !== 302) { console.log('LOGIN FAILED'); process.exitCode = 1; return; }
  const repCookies = rRep.cookies;

  await sleep(1000);

  // صفحة إنشاء تحويل جديد
  console.log('\n=== صفحة إنشاء تحويل جديد ===');
  const newPage = await getWithCookie('/rep-transfers/new', repCookies);
  console.log('GET /rep-transfers/new:', newPage.status, 'hasRTL:', newPage.body.includes('dir="rtl"'), 'hasArabic:', /[\u0600-\u06FF]/.test(newPage.body));
  const csrfNew = extractCsrfToken(newPage.body);
  console.log('CSRF found:', !!csrfNew);
  console.log('Contains "تحويل بين مندوبين":', newPage.body.includes('تحويل بين مندوبين'));
  console.log('Contains "من مندوب":', newPage.body.includes('من مندوب'));
  console.log('Contains "إلى مندوب":', newPage.body.includes('إلى مندوب'));

  // استخراج معرف الصنف الأول من الصفحة
  const itemMatch = newPage.body.match(/name="item_ids" value="(\d+)"/);
  if (!itemMatch) {
    console.log('No items found in form');
    return;
  }
  const itemId = itemMatch[1];
  console.log('Found item ID:', itemId);

  // إنشاء تحويل (POST)
  const body = 'client_uuid=test-u5-' + Date.now() + '&from_rep_id=2&to_rep_id=1&item_ids=' + itemId + '&qtys=5&notes=test+transfer&_csrf=' + encodeURIComponent(csrfNew);
  const createRes = await postWithCookie('/rep-transfers', body, repCookies);
  console.log('\nPOST /rep-transfers:', createRes.status, 'location:', createRes.headers.location);

  await sleep(1000);

  // إذا تم الإنشاء بنجاح، عرض تفاصيل التحويل
  if (createRes.status === 302 && createRes.headers.location) {
    const transferId = createRes.headers.location.split('/').pop();
    console.log('\nTransfer ID:', transferId);

    const viewPage = await getWithCookie('/rep-transfers/' + transferId, repCookies);
    console.log('GET /rep-transfers/' + transferId + ':', viewPage.status, 'hasRTL:', viewPage.body.includes('dir="rtl"'));
    console.log('Contains "الكود السري":', viewPage.body.includes('الكود السري'));
    console.log('Contains "تأكيد":', viewPage.body.includes('تأكيد'));
    console.log('Contains "رفض":', viewPage.body.includes('رفض'));

    // استخراج الكود السري من الصفحة (للمرسل فقط)
    const secretMatch = viewPage.body.match(/text-monospace">(\d{6})</);
    if (secretMatch) {
      const secretCode = secretMatch[1];
      console.log('\nSecret code found:', secretCode);

      // تسجيل الدخول كمندوب المستقبل sayed.rep (rep_id=1, user_id=6) للتأكيد
      console.log('\n=== تسجيل الدخول كمندوب المستقبل sayed.rep ===');
      await sleep(1000);
      const rToRep = await login('sayed.rep', '123456');
      console.log('LOGIN sayed.rep:', rToRep.status, rToRep.headers.location);
      if (rToRep.status !== 302) { console.log('LOGIN FAILED'); process.exitCode = 1; return; }
      const toRepCookies = rToRep.cookies;

      await sleep(1000);
      const viewPageTo = await getWithCookie('/rep-transfers/' + transferId, toRepCookies);
      console.log('GET as recipient:', viewPageTo.status);
      console.log('Contains "تأكيد":', viewPageTo.body.includes('تأكيد'));
      const csrfTo = extractCsrfToken(viewPageTo.body);

      // تأكيد التحويل
      const confirmBody = 'secret_code=' + encodeURIComponent(secretCode) + '&_csrf=' + encodeURIComponent(csrfTo);
      const confirmRes = await postWithCookie('/rep-transfers/' + transferId + '/confirm', confirmBody, toRepCookies);
      console.log('POST /confirm:', confirmRes.status, 'location:', confirmRes.headers.location);

      await sleep(1000);
      const viewPageAfter = await getWithCookie('/rep-transfers/' + transferId, repCookies);
      console.log('After confirm - "تم التأكيد":', viewPageAfter.body.includes('تم التأكيد'));
    }
  }

  console.log('\n=== اختبار U5 مكتمل ===');
})().catch(e => { console.error(e); process.exitCode = 1; });
