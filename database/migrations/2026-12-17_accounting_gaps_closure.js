/**
 * 010-accounting-gaps-closure
 * Additive migration: opening balances, cash receipts/expenses, supplier payment
 * requests, treasury transfers, manual journal docs, treasury closing extensions,
 * user approval limit, and RBAC permissions.
 *
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(row.n) > 0;
}

async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return Number(row.n) > 0;
}

async function addColumnIfMissing(table, column, ddl) {
  if (await hasColumn(table, column)) {
    console.log(`column exists: ${table}.${column}`);
    return;
  }
  await pool.query(ddl);
  console.log(`added column: ${table}.${column}`);
}

async function ensurePermission(code, moduleName, description) {
  await pool.query(
    `INSERT INTO permissions (code, module, description)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE module = VALUES(module), description = VALUES(description)`,
    [code, moduleName, description]
  );
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  // --- users: supplier approval limit ---
  await addColumnIfMissing(
    'users',
    'supplier_payment_approval_limit',
    `ALTER TABLE users
       ADD COLUMN supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL
       COMMENT 'حد اعتماد سداد المورد لكل مستخدم (NULL/0 = لا يمكنه الاعتماد)' AFTER is_active`
  );

  // --- treasury_daily_closings extensions ---
  await addColumnIfMissing('treasury_daily_closings', 'actual_cash_amount',
    `ALTER TABLE treasury_daily_closings ADD COLUMN actual_cash_amount DECIMAL(18,4) NULL COMMENT 'النقد الفعلي المعدود (للخزائن غير مندوب)' AFTER closing_balance`);
  await addColumnIfMissing('treasury_daily_closings', 'variance_amount',
    `ALTER TABLE treasury_daily_closings ADD COLUMN variance_amount DECIMAL(18,4) NULL COMMENT 'فرق الجرد actual-expected' AFTER actual_cash_amount`);
  await addColumnIfMissing('treasury_daily_closings', 'variance_journal_entry_id',
    `ALTER TABLE treasury_daily_closings ADD COLUMN variance_journal_entry_id BIGINT UNSIGNED NULL COMMENT 'قيد فرق الإقفال' AFTER variance_amount`);
  await addColumnIfMissing('treasury_daily_closings', 'settlement_id',
    `ALTER TABLE treasury_daily_closings ADD COLUMN settlement_id INT UNSIGNED NULL COMMENT 'مرجع تسوية المندوب لنفس اليوم' AFTER variance_journal_entry_id`);
  await addColumnIfMissing('treasury_daily_closings', 'approved_by',
    `ALTER TABLE treasury_daily_closings ADD COLUMN approved_by INT UNSIGNED NULL AFTER closed_by`);
  await addColumnIfMissing('treasury_daily_closings', 'approved_at',
    `ALTER TABLE treasury_daily_closings ADD COLUMN approved_at DATETIME NULL AFTER approved_by`);
  await addColumnIfMissing('treasury_daily_closings', 'counting_notes',
    `ALTER TABLE treasury_daily_closings ADD COLUMN counting_notes VARCHAR(255) NULL AFTER notes`);

  // --- opening balances ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS opening_balance_batches (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      batch_no VARCHAR(30) NOT NULL UNIQUE,
      opening_date DATE NOT NULL,
      status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'draft',
      total_debit DECIMAL(18,4) NOT NULL DEFAULT 0,
      total_credit DECIMAL(18,4) NOT NULL DEFAULT 0,
      notes VARCHAR(255) NULL,
      journal_entry_id BIGINT UNSIGNED NULL,
      posted_by INT UNSIGNED NULL,
      posted_at DATETIME NULL,
      created_by INT UNSIGNED NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_ob_status (status),
      INDEX idx_ob_journal (journal_entry_id),
      CONSTRAINT fk_ob_created_by FOREIGN KEY (created_by) REFERENCES users(id),
      CONSTRAINT fk_ob_posted_by FOREIGN KEY (posted_by) REFERENCES users(id),
      CONSTRAINT fk_ob_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: opening_balance_batches');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS opening_balance_lines (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      batch_id BIGINT UNSIGNED NOT NULL,
      account_id INT UNSIGNED NOT NULL,
      party_type ENUM('customer','supplier','rep_treasury') NULL,
      party_id INT UNSIGNED NULL,
      debit DECIMAL(18,4) NOT NULL DEFAULT 0,
      credit DECIMAL(18,4) NOT NULL DEFAULT 0,
      line_note VARCHAR(255) NULL,
      UNIQUE KEY uq_ob_line_party (batch_id, account_id, party_type, party_id),
      INDEX idx_ob_line_batch (batch_id),
      INDEX idx_ob_line_account (account_id),
      CONSTRAINT fk_ob_line_batch FOREIGN KEY (batch_id) REFERENCES opening_balance_batches(id) ON DELETE CASCADE,
      CONSTRAINT fk_ob_line_account FOREIGN KEY (account_id) REFERENCES accounts(id),
      CONSTRAINT chk_ob_line_amount CHECK ((debit = 0 OR credit = 0) AND (debit + credit) > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: opening_balance_lines');

  // --- cash receipts (customer collection / advance / other income) ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cash_receipts (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      receipt_no VARCHAR(30) NOT NULL UNIQUE,
      receipt_date DATE NOT NULL,
      treasury_id INT UNSIGNED NOT NULL,
      kind ENUM('customer_collection','customer_advance','other_income') NOT NULL,
      customer_id INT UNSIGNED NULL,
      amount DECIMAL(18,4) NOT NULL,
      payment_method ENUM('cash') NOT NULL DEFAULT 'cash',
      reference_no VARCHAR(60) NULL,
      notes VARCHAR(255) NULL,
      status ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
      journal_entry_id BIGINT UNSIGNED NULL,
      client_uuid CHAR(36) NULL,
      created_by INT UNSIGNED NOT NULL,
      cancelled_by INT UNSIGNED NULL,
      cancelled_at DATETIME NULL,
      cancel_reason VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_cash_receipts_client_uuid (client_uuid),
      INDEX idx_cash_receipts_date (receipt_date),
      INDEX idx_cash_receipts_treasury (treasury_id, receipt_date),
      INDEX idx_cash_receipts_customer (customer_id, receipt_date),
      CONSTRAINT fk_cash_receipts_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
      CONSTRAINT fk_cash_receipts_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
      CONSTRAINT fk_cash_receipts_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
      CONSTRAINT fk_cash_receipts_created_by FOREIGN KEY (created_by) REFERENCES users(id),
      CONSTRAINT chk_cash_receipts_amount CHECK (amount > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: cash_receipts');

  // --- cash expenses ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cash_expenses (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      expense_no VARCHAR(30) NOT NULL UNIQUE,
      expense_date DATE NOT NULL,
      treasury_id INT UNSIGNED NOT NULL,
      expense_category VARCHAR(100) NOT NULL,
      beneficiary VARCHAR(150) NULL,
      amount DECIMAL(18,4) NOT NULL,
      vat_rate DECIMAL(7,4) NULL,
      vat_amount DECIMAL(18,4) NOT NULL DEFAULT 0,
      net_amount DECIMAL(18,4) NOT NULL,
      notes VARCHAR(255) NULL,
      status ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
      journal_entry_id BIGINT UNSIGNED NULL,
      client_uuid CHAR(36) NULL,
      created_by INT UNSIGNED NOT NULL,
      cancelled_by INT UNSIGNED NULL,
      cancelled_at DATETIME NULL,
      cancel_reason VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_cash_expenses_client_uuid (client_uuid),
      INDEX idx_cash_expenses_date (expense_date),
      INDEX idx_cash_expenses_treasury (treasury_id, expense_date),
      CONSTRAINT fk_cash_expenses_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
      CONSTRAINT fk_cash_expenses_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
      CONSTRAINT fk_cash_expenses_created_by FOREIGN KEY (created_by) REFERENCES users(id),
      CONSTRAINT chk_cash_expenses_amount CHECK (amount > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: cash_expenses');

  // --- supplier payment requests ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS supplier_payment_requests (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      request_no VARCHAR(30) NOT NULL UNIQUE,
      supplier_id INT UNSIGNED NOT NULL,
      treasury_id INT UNSIGNED NOT NULL,
      amount DECIMAL(18,4) NOT NULL,
      request_date DATE NOT NULL,
      reason VARCHAR(255) NULL,
      notes VARCHAR(255) NULL,
      status ENUM('draft','pending_approval','approved','rejected','executed','cancelled') NOT NULL DEFAULT 'pending_approval',
      requested_by INT UNSIGNED NOT NULL,
      approved_by INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      rejected_by INT UNSIGNED NULL,
      rejected_at DATETIME NULL,
      rejection_reason VARCHAR(255) NULL,
      executed_by INT UNSIGNED NULL,
      executed_at DATETIME NULL,
      treasury_transaction_id BIGINT UNSIGNED NULL,
      journal_entry_id BIGINT UNSIGNED NULL,
      client_uuid CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_spr_client_uuid (client_uuid),
      INDEX idx_spr_status_date (status, request_date),
      INDEX idx_spr_supplier (supplier_id),
      CONSTRAINT fk_spr_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
      CONSTRAINT fk_spr_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
      CONSTRAINT fk_spr_requested_by FOREIGN KEY (requested_by) REFERENCES users(id),
      CONSTRAINT fk_spr_approved_by FOREIGN KEY (approved_by) REFERENCES users(id),
      CONSTRAINT fk_spr_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
      CONSTRAINT chk_spr_amount CHECK (amount > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: supplier_payment_requests');

  // --- treasury transfers ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS treasury_transfers (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      transfer_no VARCHAR(30) NOT NULL UNIQUE,
      from_treasury_id INT UNSIGNED NOT NULL,
      to_treasury_id INT UNSIGNED NOT NULL,
      amount DECIMAL(18,4) NOT NULL,
      transfer_date DATE NOT NULL,
      status ENUM('pending','confirmed','rejected','cancelled') NOT NULL DEFAULT 'pending',
      notes VARCHAR(255) NULL,
      requested_by INT UNSIGNED NOT NULL,
      confirmed_by INT UNSIGNED NULL,
      confirmed_at DATETIME NULL,
      rejected_by INT UNSIGNED NULL,
      rejected_at DATETIME NULL,
      rejection_reason VARCHAR(255) NULL,
      out_transaction_id BIGINT UNSIGNED NULL,
      in_transaction_id BIGINT UNSIGNED NULL,
      journal_entry_id BIGINT UNSIGNED NULL,
      client_uuid CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_tt_client_uuid (client_uuid),
      INDEX idx_tt_status_date (status, transfer_date),
      INDEX idx_tt_from (from_treasury_id),
      INDEX idx_tt_to (to_treasury_id),
      CONSTRAINT fk_tt_from FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
      CONSTRAINT fk_tt_to FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
      CONSTRAINT fk_tt_requested_by FOREIGN KEY (requested_by) REFERENCES users(id),
      CONSTRAINT chk_tt_amount CHECK (amount > 0),
      CONSTRAINT chk_tt_distinct CHECK (from_treasury_id <> to_treasury_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: treasury_transfers');

  // --- manual journal docs ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manual_journal_docs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      doc_no VARCHAR(30) NOT NULL UNIQUE,
      entry_date DATE NOT NULL,
      description VARCHAR(255) NOT NULL,
      status ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
      journal_entry_id BIGINT UNSIGNED NULL,
      created_by INT UNSIGNED NOT NULL,
      cancelled_by INT UNSIGNED NULL,
      cancelled_at DATETIME NULL,
      cancel_reason VARCHAR(255) NULL,
      client_uuid CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_mjd_client_uuid (client_uuid),
      INDEX idx_mjd_date (entry_date),
      CONSTRAINT fk_mjd_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
      CONSTRAINT fk_mjd_created_by FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('table ready: manual_journal_docs');

  // --- RBAC permissions ---
  const permissions = [
    ['opening_balance.manage', 'accounting', 'إدارة واعتماد الأرصدة الافتتاحية'],
    ['cash_receipt.view', 'treasury', 'عرض سندات القبض والإيرادات الأخرى'],
    ['cash_receipt.create', 'treasury', 'إنشاء/إلغاء سند قبض'],
    ['cash_expense.view', 'treasury', 'عرض سندات الصرف والمصروفات'],
    ['cash_expense.create', 'treasury', 'إنشاء/إلغاء سند صرف/مصروف'],
    ['supplier_payment.view', 'suppliers', 'عرض طلبات وسداد الموردين'],
    ['supplier_payment.request', 'suppliers', 'إنشاء طلب سداد مورد'],
    ['supplier_payment.approve', 'suppliers', 'اعتماد أو رفض طلب سداد مورد'],
    ['supplier_payment.execute', 'suppliers', 'تنفيذ سداد مورد معتمد'],
    ['treasury_transfer.view', 'treasury', 'عرض تحويلات الخزائن'],
    ['treasury_transfer.request', 'treasury', 'إنشاء طلب تحويل بين خزائن'],
    ['treasury_transfer.confirm', 'treasury', 'تأكيد أو رفض تحويل خزينة'],
    ['treasury.close', 'treasury', 'إقفال يومي للخزنة واعتماد الإقفال'],
    ['manual_journal.view', 'accounting', 'عرض القيود اليدوية'],
    ['manual_journal.create', 'accounting', 'إنشاء/عكس قيد يدوي'],
    ['accounts.manage', 'accounting', 'إدارة دليل الحسابات'],
    ['period.view', 'accounting', 'عرض الفترات المحاسبية'],
    ['period.close', 'accounting', 'إقفال فترة محاسبية'],
    ['period.reopen', 'accounting', 'إعادة فتح فترة محاسبية'],
    ['customer.statement.view', 'reports', 'عرض كشف حساب عميل'],
    ['supplier.statement.view', 'reports', 'عرض كشف حساب مورد'],
    ['rep.statement.view', 'reports', 'عرض كشف حساب مندوب/عهدة'],
    ['aging.view', 'reports', 'عرض تقرير أعمار ديون العملاء'],
  ];
  for (const [code, mod, desc] of permissions) {
    await ensurePermission(code, mod, desc);
  }
  console.log(`permissions ensured: ${permissions.length}`);

  console.log(`Migration 010-accounting-gaps-closure applied on ${database}.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
}).finally(() => pool.end());
