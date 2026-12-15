require('dotenv').config();
const pool = require('../../config/db');

async function main() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_attempts (
      attempt_key CHAR(64) NOT NULL PRIMARY KEY,
      window_started_at DATETIME NOT NULL,
      attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      INDEX idx_login_attempts_expires (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  console.log('تم تجهيز جدول محاولات الدخول.');
  await pool.end();
}

main().catch(async (err) => {
  console.error('فشل ترحيل محاولات الدخول:', err.message);
  await pool.end();
  process.exit(1);
});
