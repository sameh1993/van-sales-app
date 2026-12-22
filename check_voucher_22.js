const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    // حالة إذن الصرف #22
    const [rows] = await conn.query(
      `SELECT id, voucher_no, status, rep_id, warehouse_id, to_warehouse_id, issued_by, issued_at, confirmed_by, confirmed_at FROM issue_vouchers WHERE id = 22`
    );
    console.table(rows);

    // هيكل عمود status
    const [cols] = await conn.query("SHOW COLUMNS FROM issue_vouchers WHERE Field = 'status'");
    console.log('=== هيكل عمود status ===');
    console.table(cols);
  } finally {
    conn.release();
    await pool.end();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
