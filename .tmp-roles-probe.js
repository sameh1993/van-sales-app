require('dotenv').config();
const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: 'van_sales_refactor',
  });
  const [u] = await c.query(
    `SELECT u.id, u.name, u.username, r.name role_name, ur.scope
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
      WHERE u.is_active=1 ORDER BY u.id`,
  );
  console.log('USER ROLES', JSON.stringify(u, null, 1));
  const [rp] = await c.query(
    `SELECT r.name role_name, p.code perm, rp.approval_limit
       FROM role_permissions rp JOIN roles r ON r.id=rp.role_id
       JOIN permissions p ON p.id=rp.permission_id
      WHERE r.is_active=1 ORDER BY r.name, p.code`,
  );
  const byRole = {};
  for (const row of rp) (byRole[row.role_name] ||= []).push(`${row.perm}${row.approval_limit ? ':' + row.approval_limit : ''}`);
  for (const [role, perms] of Object.entries(byRole)) console.log(`=== ${role} ===\n${perms.join(', ')}\n`);
  const [reps] = await c.query('SELECT id, user_id, supervisor_id, warehouse_id FROM reps');
  console.log('REPS', JSON.stringify(reps));
  await c.end();
})().catch((e) => { console.error(e.code, e.message); process.exit(1); });
