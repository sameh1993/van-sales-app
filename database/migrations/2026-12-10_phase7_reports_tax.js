/** تأسيس معدلات الضرائب والتقارير المالية للمرحلة 7 — idempotent. */
require('dotenv').config();
const pool = require('../../config/db');

async function main() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tax_rates (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      tax_code VARCHAR(30) NOT NULL,
      rate DECIMAL(9,4) NOT NULL,
      effective_from DATE NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      updated_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tax_code_date (tax_code, effective_from),
      FOREIGN KEY (updated_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  console.log('تم تجهيز جدول tax_rates. أضف المعدلات المعتمدة من المحاسب قبل تفعيل الضريبة.');
  await pool.end();
}
main().catch(async (err) => { console.error('فشل ترحيل المرحلة 7:', err.message); await pool.end(); process.exit(1); });
