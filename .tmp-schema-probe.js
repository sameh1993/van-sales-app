require('dotenv').config();
const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  for (const t of ['rep_targets', 'settlements', 'settlement_items', 'cash_remittances', 'visits', 'roles', 'reps']) {
    const [r] = await c.query('SHOW CREATE TABLE ' + t);
    console.log('==== ' + t + ' ====');
    console.log(r[0]['Create Table']);
  }
  const [p] = await c.query(
    "SELECT code, name FROM permissions WHERE code LIKE 'settle%' OR code LIKE 'remit%' OR code LIKE 'target%' OR code LIKE 'visit%' OR code LIKE 'treasury%' OR code LIKE 'car%' OR code LIKE 'report%' OR code LIKE 'invoice%' OR code LIKE 'forecast%' ORDER BY code",
  );
  console.log('PERMS', JSON.stringify(p));
  const [rp] = await c.query(
    'SELECT r.code role_code, p.code perm, rp.scope FROM role_permissions rp JOIN roles r ON r.id=rp.role_id JOIN permissions p ON p.id=rp.permission_id ORDER BY r.code, p.code',
  );
  console.log('ROLE PERMS', JSON.stringify(rp));
  await c.end();
})().catch((e) => {
  console.error('ERR', e.code, e.message);
});
