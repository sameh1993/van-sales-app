/** إصلاحات الأساس للمرحلة 1 — ترحيل قابل لإعادة التشغيل. */
require('dotenv').config();
const pool = require('../../config/db');

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(rows[0].count) > 0;
}

async function addColumn(conn, table, column, definition) {
  if (!(await columnExists(conn, table, column))) {
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function main() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await addColumn(conn, 'items', 'tax_code', "VARCHAR(30) NOT NULL DEFAULT 'STANDARD'");
    await addColumn(conn, 'invoice_items', 'tax_code', "VARCHAR(30) NOT NULL DEFAULT 'STANDARD'");
    await addColumn(conn, 'invoice_items', 'tax_rate', 'DECIMAL(9,4) NOT NULL DEFAULT 0');
    await addColumn(conn, 'invoice_items', 'tax_total', 'DECIMAL(18,4) NOT NULL DEFAULT 0');
    await addColumn(conn, 'invoices', 'cancelled_at', 'DATETIME NULL');
    await addColumn(conn, 'invoices', 'cancelled_by', 'INT UNSIGNED NULL');
    await addColumn(conn, 'invoices', 'cancellation_reason', 'VARCHAR(255) NULL');
    await addColumn(conn, 'invoice_returns', 'cancelled_at', 'DATETIME NULL');
    await addColumn(conn, 'invoice_returns', 'cancelled_by', 'INT UNSIGNED NULL');
    await addColumn(conn, 'invoice_returns', 'cancellation_reason', 'VARCHAR(255) NULL');
    await addColumn(conn, 'invoice_returns', 'tax_total', 'DECIMAL(18,4) NOT NULL DEFAULT 0');
    await addColumn(conn, 'invoice_return_items', 'tax_rate', 'DECIMAL(9,4) NOT NULL DEFAULT 0');
    await addColumn(conn, 'invoice_return_items', 'tax_total', 'DECIMAL(18,4) NOT NULL DEFAULT 0');
    await addColumn(conn, 'return_vouchers', 'cancelled_at', 'DATETIME NULL');
    await addColumn(conn, 'return_vouchers', 'cancelled_by', 'INT UNSIGNED NULL');
    await addColumn(conn, 'return_vouchers', 'cancellation_reason', 'VARCHAR(255) NULL');
    await conn.query("UPDATE items SET tax_code='STANDARD' WHERE tax_code IS NULL OR tax_code=''");
    await conn.query("INSERT INTO tax_rates (tax_code, rate, effective_from, is_active) VALUES ('STANDARD',0,'2000-01-01',1) ON DUPLICATE KEY UPDATE tax_code=VALUES(tax_code)");
    await conn.commit();
    console.log('تم تطبيق ترحيل إصلاحات الأساس للمرحلة 1.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => { console.error('فشل ترحيل المرحلة 1:', err.message); process.exit(1); });
