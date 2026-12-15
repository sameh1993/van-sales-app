/** HTTP smoke test for urgent visit assignment, scope, and rep completion. */
require('dotenv').config();
const mysql = require('mysql2/promise');
const { createTestClient } = require('./testClient');

const DB_NAME = process.env.DB_NAME || '';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3102';
if (!/_test$/i.test(DB_NAME)) throw new Error('Urgent visit smoke test requires DB_NAME ending in _test');

let passed = 0;
let failed = 0;
function check(label, ok, extra = '') {
  if (ok) { passed += 1; console.log(`  PASS  ${label}`); }
  else { failed += 1; console.error(`  FAIL  ${label}${extra ? ` — ${extra}` : ''}`); }
}

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: DB_NAME,
  });
  const one = async (sql, params = []) => (await db.query(sql, params))[0][0] || null;
  try {
    const [[manager]] = await db.query("SELECT id FROM users WHERE username='mona.sm' AND is_active=1");
    const [[repOne]] = await db.query("SELECT id,user_id FROM reps WHERE id=1 AND is_active=1");
    const [[repTwo]] = await db.query("SELECT id,user_id FROM reps WHERE id=2 AND is_active=1");
    const [[supervisor]] = await db.query("SELECT id FROM users WHERE username='hossam.wk' AND is_active=1");
    const [[supervisorRole]] = await db.query("SELECT id FROM roles WHERE name='مشرف' AND is_active=1");
    const [[customer]] = await db.query(
      'SELECT id FROM customers WHERE is_active=1 AND (default_rep_id=1 OR default_rep_id IS NULL) ORDER BY id LIMIT 1',
    );
    if (!manager || !repOne || !repTwo || !supervisor || !supervisorRole || !customer) {
      throw new Error('البيانات التجريبية المطلوبة غير موجودة');
    }

    // تجهيز مستخدم أمين المخزن كمشرف لفريق المندوب 1 داخل قاعدة الاختبار فقط.
    await db.query("INSERT IGNORE INTO user_roles (user_id,role_id,scope) VALUES (?,?,'team')", [supervisor.id, supervisorRole.id]);
    await db.query('UPDATE reps SET supervisor_id=? WHERE id=?', [supervisor.id, repOne.id]);

    const managerClient = createTestClient(BASE);
    const supervisorClient = createTestClient(BASE);
    const repOneClient = createTestClient(BASE);
    const repTwoClient = createTestClient(BASE);
    check('sales manager login', (await managerClient.login('mona.sm')).status === 302);
    check('supervisor login', (await supervisorClient.login('hossam.wk')).status === 302);
    check('assigned rep login', (await repOneClient.login('sayed.rep')).status === 302);
    check('other rep login', (await repTwoClient.login('mahmoud.rep')).status === 302);

    check('manager can open urgent visit management', (await managerClient.get('/urgent-visits')).status === 200);
    const createdByManager = await managerClient.post('/urgent-visits', {
      rep_id: repOne.id, customer_id: customer.id, notes: 'زيارة عاجلة من مدير المبيعات',
    });
    check('manager assigns a visit to rep 1', createdByManager.status === 302);
    const managerVisit = await one(
      'SELECT id,visit_no,is_urgent,status,rep_id,created_by FROM visits WHERE created_by=? AND is_urgent=1 ORDER BY id DESC LIMIT 1',
      [manager.id],
    );
    check('manager assignment is stored as urgent and open',
      managerVisit && Number(managerVisit.is_urgent) === 1 && managerVisit.status === 'open'
        && Number(managerVisit.rep_id) === Number(repOne.id));

    const beforeOutsideScope = await one('SELECT COUNT(*) AS n FROM visits WHERE is_urgent=1');
    const deniedTeamAssignment = await supervisorClient.post('/urgent-visits', {
      rep_id: repTwo.id, customer_id: customer.id, notes: 'خارج نطاق فريق المشرف',
    });
    const afterOutsideScope = await one('SELECT COUNT(*) AS n FROM visits WHERE is_urgent=1');
    check('supervisor cannot assign outside the team', deniedTeamAssignment.status === 302
      && Number(afterOutsideScope.n) === Number(beforeOutsideScope.n));

    await supervisorClient.post('/urgent-visits', {
      rep_id: repOne.id, customer_id: customer.id, notes: 'زيارة عاجلة من مشرف الفريق',
    });
    const supervisorVisit = await one(
      'SELECT id,created_by FROM visits WHERE is_urgent=1 AND created_by=? ORDER BY id DESC LIMIT 1',
      [supervisor.id],
    );
    check('supervisor can assign inside the team', Boolean(supervisorVisit));

    const repRows = await repOneClient.getJson('/api/urgent-visits');
    check('assigned rep sees urgent tasks in the sales app', repRows.status === 200
      && repRows.data.rows.some((row) => row.id === Number(managerVisit.id)));
    const otherRows = await repTwoClient.getJson('/api/urgent-visits');
    check('other rep does not see assigned tasks', otherRows.status === 200
      && !otherRows.data.rows.some((row) => row.id === Number(managerVisit.id)));

    const wrongRepCompletion = await repTwoClient.postJson(`/urgent-visits/${managerVisit.id}/complete`, {});
    check('other rep cannot complete an assigned visit', wrongRepCompletion.status === 403);
    const completion = await repOneClient.postJson(`/urgent-visits/${managerVisit.id}/complete`, {});
    const completed = await one('SELECT status,completed_by FROM visits WHERE id=?', [managerVisit.id]);
    check('assigned rep can complete the urgent visit', completion.status === 200
      && completed.status === 'completed' && Number(completed.completed_by) === Number(repOne.user_id));

    const duplicateCompletion = await repOneClient.postJson(`/urgent-visits/${managerVisit.id}/complete`, {});
    check('completed urgent visit cannot be completed twice', duplicateCompletion.status === 400);
    check('manager can review the completed assignment', (await managerClient.get('/urgent-visits')).status === 200);

    console.log(`\nUrgent visit smoke test: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error('Urgent visit smoke test failed:', error.stack || error.message);
  process.exitCode = 1;
});
