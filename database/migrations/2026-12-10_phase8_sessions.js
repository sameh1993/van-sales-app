/** جدول جلسات MySQL للمرحلة 8 — idempotent. */
require('dotenv').config();
const pool = require('../../config/db');

async function main() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      sid VARCHAR(128) NOT NULL PRIMARY KEY,
      sess JSON NOT NULL,
      expires DATETIME NOT NULL,
      INDEX idx_sessions_expires (expires)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  console.log('تم تجهيز جدول sessions.');
  await pool.end();
}
main().catch(async (err) => { console.error('فشل ترحيل sessions:', err.message); await pool.end(); process.exit(1); });
