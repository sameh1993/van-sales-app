/**
 * ترحيل Idempotent: إضافة عمود issued_qty إلى جدول forecast_items
 * لتسجيل الكمية المنصرفة فعلياً عند تأكيد إذن الصرف من المندوب.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('يرفض التشغيل على قاعدة الإنتاج بدون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (!(await hasColumn('forecast_items', 'issued_qty'))) {
      await conn.query(
        `ALTER TABLE forecast_items ADD COLUMN issued_qty DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'الكمية المنصرفة فعلياً عند تأكيد إذن الصرف' AFTER approved_qty`
      );
      console.log('✓ تم إضافة عمود issued_qty إلى جدول forecast_items');
    } else {
      console.log('ℹ عمود issued_qty موجود مسبقاً في جدول forecast_items');
    }

    await conn.commit();
    console.log('✓ تم تطبيق ترحيل issued_qty بنجاح.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل الترحيل:', err.message);
  process.exit(1);
});
