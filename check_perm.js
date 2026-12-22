const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    // التحقق من صلاحية issue_voucher.confirm للمستخدم rep_id=2 (محمود)
    const [userRows] = await conn.query(`SELECT u.id, u.name, u.repId FROM users u WHERE u.repId = 2`);
    const userId = userRows[0] ? userRows[0].id : 0;
    console.log('مستخدم rep_id=2:', userRows[0]);

    const [permRows] = await conn.query(
      `SELECT p.code, r.name AS role_name
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       JOIN roles r ON r.id = rp.role_id
       JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ? AND p.code = 'issue_voucher.confirm'`,
      [userId]
    );
    console.log('=== صلاحية issue_voucher.confirm ===');
    console.table(permRows);

    // التحقق من حالة الإذن #22 مجدداً
    const [voucher] = await conn.query(`SELECT id, voucher_no, status FROM issue_vouchers WHERE id = 22`);
    console.log('=== إذن الصرف #22 ===');
    console.table(voucher);

  } finally {
    conn.release();
    await pool.end();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
