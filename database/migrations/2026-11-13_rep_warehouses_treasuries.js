/**
 * ترحيل قاعدة بيانات موجودة إلى تصميم 1.5:
 * مخزن لكل مندوب + خزنة لكل مندوب، وإلغاء rep_custody.
 *
 * التشغيل:
 *   node database/migrations/2026-11-13_rep_warehouses_treasuries.js
 *
 * السكربت آمن للتشغيل أكثر من مرة (Idempotent).
 */
require('dotenv').config();
const pool = require('../../config/db');

async function tableExists(name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`, [name]);
  return Number(row.c) > 0;
}

async function columnExists(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]);
  return Number(row.c) > 0;
}

async function constraintExists(table, name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [table, name]);
  return Number(row.c) > 0;
}

async function indexExists(table, name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, name]);
  return Number(row.c) > 0;
}

async function addColumn(table, column, definition) {
  if (await columnExists(table, column)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`  + ${table}.${column}`);
}

async function addIndex(table, name, cols) {
  if (await indexExists(table, name)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (${cols})`);
  console.log(`  + index ${table}.${name}`);
}

async function addForeignKey(table, name, definition) {
  if (await constraintExists(table, name)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` ${definition}`);
  console.log(`  + FK ${table}.${name}`);
}

async function step(title, fn) {
  process.stdout.write(`\n[${title}]\n`);
  await fn();
}

async function main() {
  console.log('ترحيل قاعدة البيانات إلى تصميم المخازن والخزائن (1.5) ...');

  // ============================================================
  // 1. الجداول الجديدة
  // ============================================================
  await step('document_sequences', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_sequences (
        prefix   VARCHAR(10) NOT NULL,
        year     SMALLINT UNSIGNED NOT NULL,
        last_no  INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (prefix, year)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('treasuries', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS treasuries (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name       VARCHAR(150) NOT NULL,
        code       VARCHAR(20) NOT NULL UNIQUE,
        type       ENUM('main','rep') NOT NULL DEFAULT 'main',
        rep_id     INT UNSIGNED NULL UNIQUE,
        balance    DECIMAL(18,4) NOT NULL DEFAULT 0,
        is_active  TINYINT(1) NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (rep_id) REFERENCES reps(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('treasury_transactions', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS treasury_transactions (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        from_treasury_id  INT UNSIGNED NULL,
        to_treasury_id    INT UNSIGNED NULL,
        amount            DECIMAL(18,4) NOT NULL,
        transaction_type  ENUM('opening','sale_cash','collection','remittance',
                               'expense','settlement_variance','adjustment') NOT NULL,
        reference_table   VARCHAR(50) NULL,
        reference_id      INT UNSIGNED NULL,
        transaction_date  DATE NOT NULL,
        description       VARCHAR(255),
        created_by        INT UNSIGNED NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
        FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        INDEX idx_tt_date (transaction_date),
        INDEX idx_tt_ref (reference_table, reference_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('treasury_daily_closings', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS treasury_daily_closings (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        treasury_id     INT UNSIGNED NOT NULL,
        closing_date    DATE NOT NULL,
        opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
        total_collected DECIMAL(18,4) NOT NULL DEFAULT 0,
        total_paid_out  DECIMAL(18,4) NOT NULL DEFAULT 0,
        closing_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
        status          ENUM('closed','reopened') NOT NULL DEFAULT 'closed',
        closed_by       INT UNSIGNED NOT NULL,
        closed_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        notes           VARCHAR(255),
        UNIQUE KEY uq_treasury_date (treasury_id, closing_date),
        FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
        FOREIGN KEY (closed_by) REFERENCES users(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  // ============================================================
  // 2. تعديل الأعمدة والجداول الموجودة
  // ============================================================
  await step('warehouses.type + rep', async () => {
    await pool.query(`
      ALTER TABLE warehouses
      MODIFY COLUMN type ENUM('main','rep','branch') NOT NULL DEFAULT 'main'`);
  });

  await step('issue_vouchers.to_warehouse_id', async () => {
    await addColumn('issue_vouchers', 'to_warehouse_id',
      "INT UNSIGNED NULL COMMENT 'مخزن المندوب الهدف' AFTER warehouse_id");
    await addForeignKey('issue_vouchers', 'fk_iv_to_warehouse',
      'FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id)');
  });

  await step('invoices.warehouse_id/treasury_id/created_by', async () => {
    await addColumn('invoices', 'warehouse_id',
      "INT UNSIGNED NULL COMMENT 'مخزن المندوب اللي اتخصمت منه البضاعة' AFTER customer_id");
    await addColumn('invoices', 'treasury_id',
      "INT UNSIGNED NULL COMMENT 'خزنة المندوب لو بيع كاش' AFTER warehouse_id");
    await addColumn('invoices', 'created_by', 'INT UNSIGNED NULL AFTER status');

    await addForeignKey('invoices', 'fk_inv_warehouse',
      'FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)');
    await addForeignKey('invoices', 'fk_inv_treasury',
      'FOREIGN KEY (treasury_id) REFERENCES treasuries(id)');
    await addForeignKey('invoices', 'fk_inv_created_by',
      'FOREIGN KEY (created_by) REFERENCES users(id)');
  });

  await step('forecasts carry-forward', async () => {
    await addColumn('forecasts', 'carried_to_forecast_id',
      "INT UNSIGNED NULL COMMENT 'الفوركاست اللي اترحّل له فرق الفاقد' AFTER converted_issue_voucher_id");
    await addColumn('forecast_items', 'carried_qty',
      "DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'فرق فوركاست سابق مترحّل' AFTER proposed_qty");
  });

  await step('warehouse_transactions enum', async () => {
    await pool.query(`
      ALTER TABLE warehouse_transactions
      MODIFY COLUMN transaction_type ENUM(
        'receipt','issue','issue_in','sale','sale_return',
        'return_expired','return_quality','return_defect',
        'transfer_out','transfer_in','settlement_return','settlement_adjustment'
      ) NOT NULL`);
  });

  await step('settlements', async () => {
    await pool.query('ALTER TABLE settlements MODIFY COLUMN issue_voucher_id INT UNSIGNED NULL');
    await addColumn('settlements', 'warehouse_id', 'INT UNSIGNED NULL AFTER issue_voucher_id');
    await addColumn('settlements', 'treasury_id', 'INT UNSIGNED NULL AFTER warehouse_id');
    await addColumn('settlements', 'system_cash', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER settlement_date');
    await addColumn('settlements', 'counted_cash', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER system_cash');
    await addColumn('settlements', 'cash_variance', 'DECIMAL(18,4) NOT NULL DEFAULT 0 AFTER counted_cash');
    await addColumn('settlements', 'notes', 'VARCHAR(255) NULL');

    await addForeignKey('settlements', 'fk_set_warehouse',
      'FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)');
    await addForeignKey('settlements', 'fk_set_treasury',
      'FOREIGN KEY (treasury_id) REFERENCES treasuries(id)');
  });

  await step('cash_remittances', async () => {
    await pool.query('ALTER TABLE cash_remittances DROP COLUMN IF EXISTS variance');
    await pool.query(`
      ALTER TABLE cash_remittances
      MODIFY COLUMN expected_amount    DECIMAL(18,4) NOT NULL,
      MODIFY COLUMN remitted_amount    DECIMAL(18,4) NOT NULL,
      MODIFY COLUMN received_by        INT UNSIGNED NULL,
      MODIFY COLUMN status ENUM('pending','matched','partial','shortage','excess')
             NOT NULL DEFAULT 'pending'`);
    await pool.query(`
      ALTER TABLE cash_remittances
      ADD COLUMN IF NOT EXISTS variance DECIMAL(18,4)
        GENERATED ALWAYS AS (remitted_amount - expected_amount) STORED`);
    await addColumn('cash_remittances', 'from_treasury_id',
      "INT UNSIGNED NULL COMMENT 'خزنة المندوب' AFTER rep_id");
    await addColumn('cash_remittances', 'to_treasury_id',
      "INT UNSIGNED NULL COMMENT 'الخزنة الرئيسية' AFTER from_treasury_id");
    await addColumn('cash_remittances', 'confirmed_by', 'INT UNSIGNED NULL');
    await addColumn('cash_remittances', 'confirmed_at', 'DATETIME NULL');
    await addColumn('cash_remittances', 'created_by', 'INT UNSIGNED NULL');

    await addForeignKey('cash_remittances', 'fk_cr_from_treasury',
      'FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id)');
    await addForeignKey('cash_remittances', 'fk_cr_to_treasury',
      'FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id)');
    await addForeignKey('cash_remittances', 'fk_cr_confirmed_by',
      'FOREIGN KEY (confirmed_by) REFERENCES users(id)');
    await addForeignKey('cash_remittances', 'fk_cr_created_by',
      'FOREIGN KEY (created_by) REFERENCES users(id)');
  });

  // ============================================================
  // 3. إنشاء الخزنة الرئيسية
  // ============================================================
  await step('main treasury', async () => {
    const [[row]] = await pool.query("SELECT id FROM treasuries WHERE type='main' LIMIT 1");
    if (row) return;
    await pool.query(
      "INSERT INTO treasuries (name, code, type, balance) VALUES ('الخزنة الرئيسية', 'TR-MAIN', 'main', 0)");
    console.log('  + main treasury');
  });

  // ============================================================
  // 4. مخزن وخزنة لكل مندوب موجود
  // ============================================================
  await step('rep warehouses & treasuries', async () => {
    const [reps] = await pool.query(
      `SELECT r.id, r.warehouse_id, u.name,
              (SELECT type FROM warehouses w WHERE w.id = r.warehouse_id) AS wh_type
       FROM reps r JOIN users u ON u.id = r.user_id
       ORDER BY r.id`);

    for (const rep of reps) {
      let warehouseId = rep.warehouse_id;
      if (!warehouseId || rep.wh_type !== 'rep') {
        const [res] = await pool.query(
          "INSERT INTO warehouses (name, code, type) VALUES (?,?,'rep')",
          [`مخزن ${rep.name}`, `REP-${rep.id}`]);
        warehouseId = res.insertId;
        await pool.query('UPDATE reps SET warehouse_id=? WHERE id=?', [warehouseId, rep.id]);
        console.log(`  + warehouse REP-${rep.id} -> rep ${rep.id}`);
      }

      const [[t]] = await pool.query('SELECT id FROM treasuries WHERE rep_id=?', [rep.id]);
      if (!t) {
        await pool.query(
          "INSERT INTO treasuries (name, code, type, rep_id, balance) VALUES (?,?,'rep',?,0)",
          [`خزنة ${rep.name}`, `TR-${rep.id}`, rep.id]);
        console.log(`  + treasury TR-${rep.id} -> rep ${rep.id}`);
      }
    }
  });

  // ============================================================
  // 5. ترحيل عهدة المندوب (rep_custody) إلى مخزن المندوب
  // ============================================================
  if (await tableExists('rep_custody')) {
    await step('migrate rep_custody -> warehouse_current_stock', async () => {
      const [rows] = await pool.query(
        `SELECT rc.rep_id, rc.item_id, rc.qty, r.warehouse_id
         FROM rep_custody rc JOIN reps r ON r.id = rc.rep_id
         WHERE rc.qty > 0`);
      for (const row of rows) {
        await pool.query(
          `INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES (?,?,?)
           ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty)`,
          [row.warehouse_id, row.item_id, row.qty]);
        await pool.query(
          `INSERT INTO warehouse_transactions
             (warehouse_id, item_id, direction, qty, transaction_type, reference_table, reference_id, transaction_date)
           VALUES (?,?,'in',?,'issue_in','migration_rep_custody',?,CURDATE())`,
          [row.warehouse_id, row.item_id, row.qty, row.rep_id]);
      }
      console.log(`  migrated ${rows.length} rep custody rows`);
      await pool.query('DROP TABLE rep_custody');
      console.log('  - dropped rep_custody');
    });
  } else {
    console.log('\n[rep_custody] already removed - skipped');
  }

  // ============================================================
  // 6. تعبئة المستندات القديمة
  // ============================================================
  await step('backfill issue_vouchers.to_warehouse_id', async () => {
    await pool.query(
      `UPDATE issue_vouchers iv JOIN reps r ON r.id = iv.rep_id
       SET iv.to_warehouse_id = r.warehouse_id
       WHERE iv.to_warehouse_id IS NULL`);
  });

  await step('backfill invoices warehouse/treasury/created_by', async () => {
    await pool.query(
      `UPDATE invoices inv
       JOIN reps r ON r.id = inv.rep_id
       LEFT JOIN treasuries t ON t.rep_id = inv.rep_id
       SET inv.warehouse_id = r.warehouse_id,
           inv.treasury_id = IF(inv.payment_type = 'cash', t.id, NULL)
       WHERE inv.warehouse_id IS NULL`);
  });

  await step('backfill cash_remittances treasuries', async () => {
    const main = await pool.query("SELECT id FROM treasuries WHERE type='main' LIMIT 1");
    await pool.query(
      `UPDATE cash_remittances cr
       JOIN treasuries t ON t.rep_id = cr.rep_id
       SET cr.from_treasury_id = t.id,
           cr.to_treasury_id = ?,
           cr.status = CASE
             WHEN cr.status IN ('shortage','excess') THEN cr.status
             WHEN cr.variance = 0 THEN 'matched'
             ELSE 'partial' END
       WHERE cr.from_treasury_id IS NULL`,
      [main[0][0].id]);
  });

  await step('backfill settlements', async () => {
    await pool.query(
      `UPDATE settlements s
       JOIN reps r ON r.id = s.rep_id
       LEFT JOIN treasuries t ON t.rep_id = s.rep_id
       SET s.warehouse_id = r.warehouse_id,
           s.treasury_id = t.id
       WHERE s.warehouse_id IS NULL`);
  });

  // ============================================================
  // 7. عدادات أرقام المستندات (حتى لا تتكرر أرقام قديمة)
  // ============================================================
  await step('document_sequences backfill', async () => {
    const sources = [
      ["SELECT voucher_no FROM issue_vouchers", 'ISS'],
      ["SELECT invoice_no FROM invoices", 'INV'],
      ["SELECT voucher_no FROM cash_remittances", 'CR'],
      ["SELECT voucher_no FROM transfer_vouchers", 'TRF'],
      ["SELECT voucher_no FROM receipt_vouchers", 'REC'],
      ["SELECT voucher_no FROM return_vouchers", 'RET'],
      ["SELECT return_no FROM invoice_returns", 'IR']
    ];
    for (const [sql, prefix] of sources) {
      const [rows] = await pool.query(sql);
      const maxByYear = new Map();
      for (const row of rows) {
        const value = Object.values(row)[0];
        if (!value) continue;
        const m = String(value).match(/^[A-Z]+-(\d{4})-(\d+)$/);
        if (!m) continue;
        const year = Number(m[1]);
        const no = Number(m[2]);
        maxByYear.set(year, Math.max(maxByYear.get(year) || 0, no));
      }
      for (const [year, lastNo] of maxByYear.entries()) {
        await pool.query(
          `INSERT INTO document_sequences (prefix, year, last_no) VALUES (?,?,?)
           ON DUPLICATE KEY UPDATE last_no = GREATEST(last_no, VALUES(last_no))`,
          [prefix, year, lastNo]);
      }
    }
    console.log('  document sequences synced');
  });

  console.log('\nتم الترحيل بنجاح.');
}

main()
  .catch((err) => {
    console.error('\nفشل الترحيل:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
