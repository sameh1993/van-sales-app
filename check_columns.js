const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    const [cols] = await conn.query("SHOW COLUMNS FROM issue_vouchers");
    console.log('=== أعمدة جدول issue_vouchers ===');
    console.table(cols.map(c => ({ field: c.Field, type: c.Type, null: c.Null, default: c.Default, extra: c.Extra })));
  } finally {
    conn.release();
    await pool.end();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
