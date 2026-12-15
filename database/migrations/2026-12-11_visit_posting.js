require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]
  );
  return Number(row.n) > 0;
}

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`, [table, index]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }

  if (!(await hasColumn('visits', 'visit_type'))) {
    await pool.query("ALTER TABLE visits ADD COLUMN visit_type ENUM('scheduled','unscheduled') NOT NULL DEFAULT 'unscheduled' AFTER visit_date");
  }
  await pool.query('ALTER TABLE visits MODIFY COLUMN visit_date DATE NULL');
  if (!(await hasColumn('visits', 'scheduled_for'))) {
    await pool.query('ALTER TABLE visits ADD COLUMN scheduled_for DATETIME NULL AFTER visit_type');
  }
  await pool.query("ALTER TABLE visits MODIFY COLUMN status ENUM('scheduled','open','completed','cancelled') NOT NULL DEFAULT 'open'");

  if (!(await hasColumn('visits', 'client_uuid'))) {
    await pool.query('ALTER TABLE visits ADD COLUMN client_uuid CHAR(36) NULL AFTER status');
  }
  if (!(await hasIndex('visits', 'uq_visits_client_uuid'))) {
    await pool.query('ALTER TABLE visits ADD UNIQUE KEY uq_visits_client_uuid (client_uuid)');
  }
  if (!(await hasIndex('visits', 'idx_visit_rep_schedule'))) {
    await pool.query('ALTER TABLE visits ADD INDEX idx_visit_rep_schedule (rep_id,status,scheduled_for)');
  }

  for (const table of ['invoices', 'invoice_returns']) {
    await pool.query(`ALTER TABLE \`${table}\` MODIFY COLUMN status ENUM('draft','active','cancelled') NOT NULL DEFAULT 'active'`);
    if (!(await hasColumn(table, 'client_uuid'))) {
      await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN client_uuid CHAR(36) NULL AFTER status`);
    }
  }
  if (!(await hasColumn('invoices', 'returned_amount'))) {
    await pool.query('ALTER TABLE invoices ADD COLUMN returned_amount DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER paid_amount');
  }
  await pool.query("UPDATE invoices SET remaining_amount=GREATEST(grand_total-paid_amount-returned_amount,0), payment_status=CASE WHEN grand_total-paid_amount-returned_amount<=0 THEN 'paid' WHEN paid_amount>0 OR returned_amount>0 THEN 'partial' ELSE 'unpaid' END");
  if (!(await hasIndex('invoices', 'uq_invoices_client_uuid'))) {
    await pool.query('ALTER TABLE invoices ADD UNIQUE KEY uq_invoices_client_uuid (client_uuid)');
  }
  if (!(await hasIndex('invoice_returns', 'uq_invoice_returns_client_uuid'))) {
    await pool.query('ALTER TABLE invoice_returns ADD UNIQUE KEY uq_invoice_returns_client_uuid (client_uuid)');
  }

  if (!(await hasColumn('customer_receipts', 'status'))) {
    await pool.query("ALTER TABLE customer_receipts ADD COLUMN status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'posted' AFTER amount");
  }
  if (!(await hasColumn('customer_receipts', 'client_uuid'))) {
    await pool.query('ALTER TABLE customer_receipts ADD COLUMN client_uuid CHAR(36) NULL AFTER status');
  }
  if (!(await hasIndex('customer_receipts', 'uq_customer_receipts_client_uuid'))) {
    await pool.query('ALTER TABLE customer_receipts ADD UNIQUE KEY uq_customer_receipts_client_uuid (client_uuid)');
  }

  await pool.query(`INSERT INTO permissions (code,module,description,is_active)
    VALUES ('visit.schedule','visits','إدارة جدول الزيارات المجدولة',1)
    ON DUPLICATE KEY UPDATE description=VALUES(description),is_active=1`);
  await pool.query(`INSERT IGNORE INTO role_permissions (role_id,permission_id)
    SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='visit.schedule'
    WHERE r.name IN ('مدير مبيعات','مشرف')`);
  const [[visitModes]] = await pool.query("SELECT id FROM settings WHERE setting_key='visit_modes' LIMIT 1");
  if (!visitModes) await pool.query(
    "INSERT INTO settings (setting_key,setting_value,effective_from) VALUES ('visit_modes','both',CURDATE())"
  );

  console.log(`تم ترحيل دورة إقفال الزيارة على ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
