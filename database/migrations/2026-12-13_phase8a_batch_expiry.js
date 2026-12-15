require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
async function hasTable(table) {
  const [[r]] = await pool.query('SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [table]);
  return Number(r.n) > 0;
}
async function hasColumn(table, column) {
  const [[r]] = await pool.query('SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?', [table, column]);
  return Number(r.n) > 0;
}
async function main() {
  const database = process.env.DB_NAME || productionDb;
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }
  if (!(await hasTable('item_batches'))) await pool.query(`CREATE TABLE item_batches (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, item_id INT UNSIGNED NOT NULL,
    batch_no VARCHAR(80) NOT NULL, expiry_date DATE NULL, unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_item_batch (item_id,batch_no), INDEX idx_batch_expiry (item_id,expiry_date),
    FOREIGN KEY (item_id) REFERENCES items(id)
  ) ENGINE=InnoDB`);
  if (!(await hasTable('warehouse_batch_stock'))) await pool.query(`CREATE TABLE warehouse_batch_stock (
    warehouse_id INT UNSIGNED NOT NULL, batch_id INT UNSIGNED NOT NULL,
    qty DECIMAL(12,2) NOT NULL DEFAULT 0, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (warehouse_id,batch_id), FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (batch_id) REFERENCES item_batches(id)
  ) ENGINE=InnoDB`);
  if (!(await hasColumn('warehouse_transactions', 'batch_id'))) {
    await pool.query('ALTER TABLE warehouse_transactions ADD COLUMN batch_id INT UNSIGNED NULL AFTER item_id');
    await pool.query('ALTER TABLE warehouse_transactions ADD INDEX idx_batch_id (batch_id)');
  }
  if (!(await hasColumn('receipt_voucher_items', 'batch_no'))) await pool.query('ALTER TABLE receipt_voucher_items ADD COLUMN batch_no VARCHAR(80) NULL AFTER unit_cost');
  if (!(await hasColumn('receipt_voucher_items', 'expiry_date'))) await pool.query('ALTER TABLE receipt_voucher_items ADD COLUMN expiry_date DATE NULL AFTER batch_no');
  // Existing stock remains traceable through a neutral opening batch per item/warehouse.
  await pool.query(`INSERT INTO item_batches (item_id,batch_no,expiry_date,unit_cost)
    SELECT DISTINCT w.item_id, CONCAT('OPENING-',w.warehouse_id,'-',w.item_id), NULL, COALESCE(i.avg_cost,0)
    FROM warehouse_current_stock w JOIN items i ON i.id=w.item_id
    WHERE w.qty > 0 ON DUPLICATE KEY UPDATE batch_no=VALUES(batch_no)`);
  await pool.query(`INSERT INTO warehouse_batch_stock (warehouse_id,batch_id,qty)
    SELECT w.warehouse_id,b.id,w.qty FROM warehouse_current_stock w
    JOIN item_batches b ON b.item_id=w.item_id AND b.batch_no=CONCAT('OPENING-',w.warehouse_id,'-',w.item_id)
    WHERE w.qty > 0 ON DUPLICATE KEY UPDATE qty=VALUES(qty)`);
  console.log(`تم تطبيق ترحيل الدفعات والصلاحية على ${database}.`);
}
main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
