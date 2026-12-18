/**
 * ترحيل ميزة كود خط sier اليدوي وإسقاط كود خط التوزيع (009-manual-route-code)
 * أقسام 1.13.4 و 1.13.5 من PROJECT_CONTEXT.md
 *
 * - إسقاط عمود code من جدول distribution_routes (خط التوزيع يُعرف بالاسم + يوم الأسبوع + route_id فقط)
 * - ضمان قيد UNIQUE على routes.code (موجود أصلاً في schema.sql)
 * - ترحيل Idempotent لا يمس الأكواد الحالية لخطوط sier الموجودة
 * - حماية قاعدة الإنتاج ما لم يُضبط ALLOW_PRODUCTION_MIGRATION=1
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(rows[0].count) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('يرفض التشغيل على قاعدة الإنتاج بدون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // إسقاط عمود code من distribution_routes إذا كان موجوداً (قسم 1.13.5)
    if (await columnExists(conn, 'distribution_routes', 'code')) {
      await conn.query('ALTER TABLE distribution_routes DROP COLUMN code');
      console.log('تم إسقاط عمود code من جدول distribution_routes.');
    } else {
      console.log('عمود code غير موجود في جدول distribution_routes (مُسقط مسبقاً).');
    }

    await conn.commit();
    console.log('تم تطبيق ترحيل ميزة كود خط sier اليدوي وإسقاط كود خط التوزيع.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل ترحيل ميزة كود خط sier اليدوي:', err.message);
  process.exit(1);
});
