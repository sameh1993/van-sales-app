/**
 * Phase 6 (U6): معدلات ضريبة القيمة المضافة الفعلية (مصري).
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 *
 * يضيف معدل ضريبة القيمة المضافة القياسي 14% لسجل tax_rates مع تاريخ سريان.
 * दर ضريبة المبيعات القديمة 10% للتاريخ قبل سبتمبر 2016.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // معدل ضريبة القيمة المضافة المصري القياسي 14% من 1 سبتمبر 2016
    await conn.query(
      `INSERT INTO tax_rates (tax_code, rate, effective_from, is_active, updated_by)
       VALUES ('STANDARD', 14.0000, '2016-09-01', 1, NULL)
       ON DUPLICATE KEY UPDATE rate=VALUES(rate), is_active=VALUES(is_active)`,
    );

    // معدل ضريبة المبيعات القديمة 10% للتاريخ قبل سبتمبر 2016 (للإشارة التاريخية)
    await conn.query(
      `INSERT INTO tax_rates (tax_code, rate, effective_from, is_active, updated_by)
       VALUES ('STANDARD', 10.0000, '2000-01-01', 1, NULL)
       ON DUPLICATE KEY UPDATE rate=VALUES(rate), is_active=VALUES(is_active)`,
    );

    await conn.commit();
    console.log('تم إضافة معدلات ضريبة القيمة المضافة الفعلية (14% معيار، 10% مبيعات قديمة).');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    pool.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
