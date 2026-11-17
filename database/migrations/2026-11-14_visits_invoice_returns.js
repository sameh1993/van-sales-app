/**
 * ترحيل قاعدة بيانات موجودة لإضافة الزيارات ومرتجع العميل:
 *
 * 1. جدول `visits` (زيارة مندوب لعميل).
 * 2. `invoices.visit_id` — ربط الفاتورة بالزيارة.
 * 3. `invoice_returns` / `invoice_return_items` — ربط المرتجع بالزيارة والفاتورة
 *    والسطر الأصلي، وتسجيل نوع الاسترداد وحالة الإشعار.
 * 4. إضافة `sale_return_cash` لنوع حركة الخزنة (رد كاش لعميل).
 *
 * التشغيل:
 *   node database/migrations/2026-11-14_visits_invoice_returns.js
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

async function columnInfo(table, column) {
  const [[row]] = await pool.query(
    `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]);
  return row || null;
}

async function columnExists(table, column) {
  return Boolean(await columnInfo(table, column));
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

/** يضيف عمود ويرجّع true لو العمود كان ناقص فعلاً (مفيد للـ backfill) */
async function addColumn(table, column, definition) {
  if (await columnExists(table, column)) return false;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`  + ${table}.${column}`);
  return true;
}

async function modifyColumn(table, column, definition) {
  await pool.query(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${definition}`);
  console.log(`  ~ ${table}.${column}`);
}

async function addForeignKey(table, name, definition) {
  if (await constraintExists(table, name)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` ${definition}`);
  console.log(`  + FK ${table}.${name}`);
}

async function addIndex(table, name, columns) {
  if (await indexExists(table, name)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (${columns})`);
  console.log(`  + INDEX ${table}.${name}`);
}

async function step(title, fn) {
  process.stdout.write(`\n[${title}]\n`);
  await fn();
}

async function main() {
  console.log('ترحيل قاعدة البيانات: الزيارات ومرتجع العميل ...');

  // ============================================================
  // 1. جدول الزيارات
  // ============================================================
  await step('visits', async () => {
    if (await tableExists('visits')) {
      console.log('  = موجود بالفعل');
      return;
    }
    await pool.query(`
      CREATE TABLE visits (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        visit_no    VARCHAR(30) NOT NULL UNIQUE,
        rep_id      INT UNSIGNED NOT NULL,
        customer_id INT UNSIGNED NOT NULL,
        visit_date  DATE NOT NULL,
        status      ENUM('open','completed','cancelled') NOT NULL DEFAULT 'open',
        notes       VARCHAR(255),
        created_by  INT UNSIGNED NULL,
        closed_at   DATETIME NULL,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (rep_id) REFERENCES reps(id),
        FOREIGN KEY (customer_id) REFERENCES customers(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        INDEX idx_visit_rep_date (rep_id, visit_date),
        INDEX idx_visit_customer (customer_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    console.log('  + جدول visits');
  });

  // ============================================================
  // 2. ربط الفاتورة بالزيارة
  // ============================================================
  await step('invoices.visit_id', async () => {
    await addColumn('invoices', 'visit_id',
      "INT UNSIGNED NULL COMMENT 'الزيارة اللي اتسجلت فيها الفاتورة'");
    await addForeignKey('invoices', 'fk_invoices_visit',
      'FOREIGN KEY (visit_id) REFERENCES visits(id)');
    await addIndex('invoices', 'idx_invoices_visit', 'visit_id');
  });

  // ============================================================
  // 3. مرتجع العميل
  // ============================================================
  await step('invoice_returns', async () => {
    const addedRefund = await addColumn('invoice_returns', 'refund_type',
      "ENUM('cash','credit') NOT NULL DEFAULT 'credit' COMMENT 'كاش = رد من الخزنة، آجل = خصم من رصيد العميل'");
    await addColumn('invoice_returns', 'visit_id',
      "INT UNSIGNED NULL COMMENT 'الزيارة اللي اتعمل فيها المرتجع'");
    await addColumn('invoice_returns', 'treasury_id',
      "INT UNSIGNED NULL COMMENT 'خزنة المندوب اللي اترد منها الكاش'");
    await addColumn('invoice_returns', 'status',
      "ENUM('active','cancelled') NOT NULL DEFAULT 'active'");
    await addColumn('invoice_returns', 'notes', 'VARCHAR(255)');
    await addColumn('invoice_returns', 'created_by', 'INT UNSIGNED NULL');

    const grandTotal = await columnInfo('invoice_returns', 'grand_total');
    if (grandTotal && !/decimal\(18,4\)/i.test(grandTotal.type)) {
      await modifyColumn('invoice_returns', 'grand_total', 'DECIMAL(18,4) NOT NULL DEFAULT 0');
    }

    await addForeignKey('invoice_returns', 'fk_invoice_returns_visit',
      'FOREIGN KEY (visit_id) REFERENCES visits(id)');
    await addForeignKey('invoice_returns', 'fk_invoice_returns_treasury',
      'FOREIGN KEY (treasury_id) REFERENCES treasuries(id)');
    await addForeignKey('invoice_returns', 'fk_invoice_returns_created_by',
      'FOREIGN KEY (created_by) REFERENCES users(id)');
    await addIndex('invoice_returns', 'idx_invoice_return_date', 'return_date');
    await addIndex('invoice_returns', 'idx_invoice_return_visit', 'visit_id');

    // بيانات قديمة: نوع الاسترداد يتبع نوع دفع الفاتورة الأصلية
    if (addedRefund) {
      await pool.query(`
        UPDATE invoice_returns ir
        JOIN invoices inv ON inv.id = ir.invoice_id
        SET ir.refund_type = inv.payment_type`);
      console.log('  ~ backfill refund_type من invoices.payment_type');
    }
  });

  await step('invoice_return_items', async () => {
    await addColumn('invoice_return_items', 'invoice_item_id',
      "INT UNSIGNED NULL COMMENT 'سطر الفاتورة الأصلية (لتتبع المرتجع لكل سطر)'");

    const unitPrice = await columnInfo('invoice_return_items', 'unit_price');
    if (unitPrice && !/decimal\(18,4\)/i.test(unitPrice.type)) {
      await modifyColumn('invoice_return_items', 'unit_price',
        'DECIMAL(18,4) NOT NULL COMMENT \'صافي سعر الوحدة بعد خصم الفاتورة (Snapshot)\'');
    }

    const lineTotal = await columnInfo('invoice_return_items', 'line_total');
    if (lineTotal && !/decimal\(18,4\)/i.test(lineTotal.type)) {
      await modifyColumn('invoice_return_items', 'line_total', 'DECIMAL(18,4) NOT NULL');
    }

    await addForeignKey('invoice_return_items', 'fk_return_items_invoice_item',
      'FOREIGN KEY (invoice_item_id) REFERENCES invoice_items(id)');
    await addIndex('invoice_return_items', 'idx_return_item', 'invoice_item_id');

    // بيانات قديمة: اربط سطر المرتجع بأقرب سطر فاتورة مطابق
    await pool.query(`
      UPDATE invoice_return_items iri
      JOIN invoice_returns ir ON ir.id = iri.invoice_return_id
      JOIN invoice_items ii
        ON ii.invoice_id = ir.invoice_id
       AND ii.item_id = iri.item_id
       AND ii.is_bonus = 0
      SET iri.invoice_item_id = ii.id
      WHERE iri.invoice_item_id IS NULL`);
  });

  // ============================================================
  // 4. نوع حركة خزنة جديد: رد كاش لعميل
  // ============================================================
  await step('treasury_transactions.sale_return_cash', async () => {
    const type = await columnInfo('treasury_transactions', 'transaction_type');
    if (type && type.type.includes('sale_return_cash')) {
      console.log('  = موجود بالفعل');
      return;
    }
    await modifyColumn('treasury_transactions', 'transaction_type',
      `ENUM(
        'opening',
        'sale_cash',
        'sale_return_cash',
        'collection',
        'remittance',
        'expense',
        'settlement_variance',
        'adjustment'
      ) NOT NULL`);
  });

  console.log('\nتم الترحيل بنجاح.');
  await pool.end();
}

main().catch(async (err) => {
  console.error('\nفشل الترحيل:', err.message);
  try { await pool.end(); } catch (_) { /* ignore */ }
  process.exit(1);
});
