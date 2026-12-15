require('dotenv').config();
const pool = require('../../config/db');

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]);
  return Number(row.n) > 0;
}
async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?`, [table]);
  return Number(row.n) > 0;
}
async function main() {
  if (!(await hasColumn('invoices', 'paid_amount'))) await pool.query("ALTER TABLE invoices ADD COLUMN paid_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER grand_total");
  if (!(await hasColumn('invoices', 'remaining_amount'))) await pool.query("ALTER TABLE invoices ADD COLUMN remaining_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER paid_amount");
  if (!(await hasColumn('invoices', 'payment_status'))) await pool.query("ALTER TABLE invoices ADD COLUMN payment_status ENUM('unpaid','partial','paid') NOT NULL DEFAULT 'unpaid' AFTER remaining_amount");
  await pool.query("UPDATE invoices SET remaining_amount=grand_total-paid_amount, payment_status=CASE WHEN paid_amount>=grand_total THEN 'paid' WHEN paid_amount>0 THEN 'partial' ELSE 'unpaid' END WHERE remaining_amount=0 AND grand_total>0");
  if (!(await hasTable('rep_targets'))) await pool.query(`CREATE TABLE rep_targets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, rep_id INT UNSIGNED NOT NULL, target_month DATE NOT NULL,
    target_type ENUM('value','quantity') NOT NULL, item_id INT UNSIGNED NULL, target_value DECIMAL(18,4) NOT NULL DEFAULT 0,
    created_by INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rep_target (rep_id,target_month,target_type,item_id), FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (item_id) REFERENCES items(id), FOREIGN KEY (created_by) REFERENCES users(id)) ENGINE=InnoDB`);
  if (!(await hasTable('customer_receipts'))) await pool.query(`CREATE TABLE customer_receipts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, receipt_no VARCHAR(30) NOT NULL UNIQUE, visit_id INT UNSIGNED NULL,
    rep_id INT UNSIGNED NOT NULL, customer_id INT UNSIGNED NOT NULL, treasury_id INT UNSIGNED NOT NULL,
    amount DECIMAL(18,4) NOT NULL, receipt_date DATE NOT NULL, notes VARCHAR(255), created_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (visit_id) REFERENCES visits(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id), FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id), FOREIGN KEY (created_by) REFERENCES users(id)) ENGINE=InnoDB`);
  if (!(await hasTable('receipt_allocations'))) await pool.query(`CREATE TABLE receipt_allocations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, receipt_id INT UNSIGNED NOT NULL, invoice_id INT UNSIGNED NOT NULL,
    amount DECIMAL(18,4) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_receipt_invoice (receipt_id,invoice_id), FOREIGN KEY (receipt_id) REFERENCES customer_receipts(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id)) ENGINE=InnoDB`);
  console.log('تم تطبيق ترحيل المرحلة 3.');
}
main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => pool.end());
