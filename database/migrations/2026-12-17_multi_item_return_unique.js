/**
 * ترحيل ميزة مرتجع العميل بأكتر من صنف (007-multi-item-retrun)
 * إضافة قيد فريد على (invoice_return_id, invoice_item_id) لمنع تكرار سطر الفاتورة داخل المرتجع الواحد.
 * ترحيل Idempotent - يمكن إعادة تشغيله بأمان.
 */
require('dotenv').config();
const pool = require('../../config/db');

async function indexExists(conn, table, indexName) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`,
    [table, indexName]
  );
  return Number(rows[0].count) > 0;
}

async function main() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (!(await indexExists(conn, 'invoice_return_items', 'uq_return_item'))) {
      await conn.query(
        'ALTER TABLE invoice_return_items ADD UNIQUE KEY uq_return_item (invoice_return_id, invoice_item_id)'
      );
      console.log('تم إضافة قيد الفريد uq_return_item على جدول invoice_return_items.');
    } else {
      console.log('قيد الفريد uq_return_item موجود بالفعل على جدول invoice_return_items.');
    }

    await conn.commit();
    console.log('تم تطبيق ترحيل ميزة مرتجع العميل بأكتر من صنف.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => { console.error('فشل ترحيل ميزة المرتجع متعدد الأصناف:', err.message); process.exit(1); });
