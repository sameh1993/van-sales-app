/**
 * ترحيل Idempotent: إنشاء جدول item_categories وإضافة عمود category_id لجدول items
 * لتنفيذ تصنيف الأصناف في الفاتورة (1.12.12).
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?`,
    [table]
  );
  return Number(row.n) > 0;
}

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

    // 1. إنشاء جدول item_categories
    if (!(await hasTable('item_categories'))) {
      await conn.query(`
        CREATE TABLE item_categories (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          sort_order INT UNSIGNED NOT NULL DEFAULT 0,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_item_cat_name (name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      console.log('✓ تم إنشاء جدول item_categories');
    } else {
      console.log('ℹ جدول item_categories موجود مسبقاً');
    }

    // 2. إضافة عمود category_id لجدول items
    if (!(await hasColumn('items', 'category_id'))) {
      await conn.query(`
        ALTER TABLE items
        ADD COLUMN category_id INT UNSIGNED NULL,
        ADD CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES item_categories(id) ON DELETE SET NULL
      `);
      console.log('✓ تم إضافة عمود category_id لجدول items');
    } else {
      console.log('ℹ عمود category_id موجود مسبقاً في جدول items');
    }

    await conn.commit();
    console.log('✓ تم تطبيق ترحيل item_categories بنجاح.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل ترحيل item_categories:', err.message);
  process.exit(1);
});
