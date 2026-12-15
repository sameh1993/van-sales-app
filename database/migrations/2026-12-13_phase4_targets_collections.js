require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]);
  return Number(row.n) > 0;
}

async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?`, [table]);
  return Number(row.n) > 0;
}

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`, [table, index]);
  return Number(row.n) > 0;
}

async function main() {
  const database = process.env.DB_NAME || productionDb;
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }

  if (!(await hasColumn('invoices', 'paid_amount'))) {
    await pool.query("ALTER TABLE invoices ADD COLUMN paid_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER grand_total");
  }
  if (!(await hasColumn('invoices', 'returned_amount'))) {
    await pool.query("ALTER TABLE invoices ADD COLUMN returned_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER paid_amount");
  }
  if (!(await hasColumn('invoices', 'remaining_amount'))) {
    await pool.query("ALTER TABLE invoices ADD COLUMN remaining_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER returned_amount");
  }
  if (!(await hasColumn('invoices', 'payment_status'))) {
    await pool.query("ALTER TABLE invoices ADD COLUMN payment_status ENUM('unpaid','partial','paid') NOT NULL DEFAULT 'unpaid' AFTER remaining_amount");
  }

  if (!(await hasTable('rep_targets'))) await pool.query(`CREATE TABLE rep_targets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, rep_id INT UNSIGNED NOT NULL, target_month DATE NOT NULL,
    target_type ENUM('value','quantity') NOT NULL, item_id INT UNSIGNED NULL,
    target_value DECIMAL(18,4) NOT NULL DEFAULT 0, created_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rep_target (rep_id,target_month,target_type,item_id),
    FOREIGN KEY (rep_id) REFERENCES reps(id), FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);

  if (!(await hasTable('customer_receipts'))) await pool.query(`CREATE TABLE customer_receipts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, receipt_no VARCHAR(30) NOT NULL UNIQUE,
    visit_id INT UNSIGNED NULL, rep_id INT UNSIGNED NOT NULL, customer_id INT UNSIGNED NOT NULL,
    treasury_id INT UNSIGNED NOT NULL, amount DECIMAL(18,4) NOT NULL,
    status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'posted', client_uuid CHAR(36) NULL,
    receipt_date DATE NOT NULL, notes VARCHAR(255), created_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_customer_receipts_client_uuid (client_uuid), FOREIGN KEY (visit_id) REFERENCES visits(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id), FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id), FOREIGN KEY (created_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
  if (!(await hasColumn('customer_receipts', 'status'))) {
    await pool.query("ALTER TABLE customer_receipts ADD COLUMN status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'posted' AFTER amount");
  }
  if (!(await hasColumn('customer_receipts', 'client_uuid'))) {
    await pool.query('ALTER TABLE customer_receipts ADD COLUMN client_uuid CHAR(36) NULL AFTER status');
  }
  if (!(await hasIndex('customer_receipts', 'uq_customer_receipts_client_uuid'))) {
    await pool.query('ALTER TABLE customer_receipts ADD UNIQUE KEY uq_customer_receipts_client_uuid (client_uuid)');
  }
  if (!(await hasTable('receipt_allocations'))) await pool.query(`CREATE TABLE receipt_allocations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, receipt_id INT UNSIGNED NOT NULL,
    invoice_id INT UNSIGNED NOT NULL, amount DECIMAL(18,4) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_receipt_invoice (receipt_id,invoice_id),
    FOREIGN KEY (receipt_id) REFERENCES customer_receipts(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id)
  ) ENGINE=InnoDB`);

  // Backfill safely: posted receipt allocations are the source of paid_amount.
  await pool.query(`UPDATE invoices i
    LEFT JOIN (SELECT ra.invoice_id, SUM(ra.amount) paid
      FROM receipt_allocations ra JOIN customer_receipts cr ON cr.id=ra.receipt_id
      WHERE cr.status='posted' GROUP BY ra.invoice_id) p ON p.invoice_id=i.id
    SET i.paid_amount=LEAST(i.grand_total,COALESCE(p.paid, i.paid_amount, 0)),
        i.remaining_amount=GREATEST(i.grand_total-COALESCE(i.returned_amount,0)-LEAST(i.grand_total,COALESCE(p.paid, i.paid_amount, 0)),0),
        i.payment_status=CASE WHEN GREATEST(i.grand_total-COALESCE(i.returned_amount,0)-LEAST(i.grand_total,COALESCE(p.paid, i.paid_amount, 0)),0)=0 THEN 'paid'
          WHEN LEAST(i.grand_total,COALESCE(p.paid, i.paid_amount, 0))>0 OR COALESCE(i.returned_amount,0)>0 THEN 'partial' ELSE 'unpaid' END
    WHERE i.status IN ('active','draft')`);

  console.log(`تم تطبيق ترحيل المرحلة 4 على ${database}.`);
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
