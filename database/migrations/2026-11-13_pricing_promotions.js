/**
 * ترحيل قاعدة بيانات موجودة إلى قسم 1.6:
 * شرائح الأسعار (price_lists / item_prices) والعروض (promotions)،
 * وربط العملاء بشريحة سعر، وتسجيل العرض والخصم على الفاتورة.
 *
 * التشغيل:
 *   node database/migrations/2026-11-13_pricing_promotions.js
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

async function addColumn(table, column, definition) {
  if (await columnExists(table, column)) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`  + ${table}.${column}`);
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
  console.log('ترحيل قاعدة البيانات إلى التسعير والعروض (1.6) ...');

  // ============================================================
  // 1. الجداول الجديدة
  // ============================================================
  await step('price_lists', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS price_lists (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name       VARCHAR(100) NOT NULL,
        code       VARCHAR(30) NOT NULL UNIQUE,
        is_default TINYINT(1) NOT NULL DEFAULT 0,
        is_active  TINYINT(1) NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('item_prices', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS item_prices (
        id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        item_id       INT UNSIGNED NOT NULL,
        price_list_id INT UNSIGNED NOT NULL,
        price         DECIMAL(18,4) NOT NULL,
        updated_by    INT UNSIGNED NULL,
        updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_item_pricelist (item_id, price_list_id),
        FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
        FOREIGN KEY (price_list_id) REFERENCES price_lists(id) ON DELETE CASCADE,
        FOREIGN KEY (updated_by) REFERENCES users(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('promotions', async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS promotions (
        id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name              VARCHAR(150) NOT NULL,
        code              VARCHAR(30) NULL UNIQUE,
        promotion_type    ENUM('percent_invoice','quantity_offer') NOT NULL,
        price_list_id     INT UNSIGNED NULL,
        item_id           INT UNSIGNED NULL,
        discount_percent  DECIMAL(5,2) NULL,
        min_invoice_total DECIMAL(18,4) NOT NULL DEFAULT 0,
        buy_qty           DECIMAL(12,2) NULL,
        bonus_qty         DECIMAL(12,2) NULL,
        start_date        DATE NOT NULL,
        end_date          DATE NULL,
        priority          INT NOT NULL DEFAULT 0,
        is_active         TINYINT(1) NOT NULL DEFAULT 1,
        created_by        INT UNSIGNED NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (price_list_id) REFERENCES price_lists(id),
        FOREIGN KEY (item_id) REFERENCES items(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        INDEX idx_promo_dates (start_date, end_date, is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  // ============================================================
  // 2. ربط العملاء بشريحة سعر
  // ============================================================
  await step('customers.price_list_id', async () => {
    await addColumn('customers', 'price_list_id',
      "INT UNSIGNED NULL COMMENT 'شريحة سعر العميل' AFTER default_rep_id");
    await addForeignKey('customers', 'fk_customer_price_list',
      'FOREIGN KEY (price_list_id) REFERENCES price_lists(id)');
  });

  // ============================================================
  // 3. حقول العرض على الفاتورة والسطور
  // ============================================================
  await step('invoices.promotion_id', async () => {
    await addColumn('invoices', 'promotion_id',
      "INT UNSIGNED NULL COMMENT 'العرض اللي اتطبق' AFTER subtotal");
    await addForeignKey('invoices', 'fk_invoice_promotion',
      'FOREIGN KEY (promotion_id) REFERENCES promotions(id)');
  });

  await step('invoice_items promotion/bonus', async () => {
    await addColumn('invoice_items', 'promotion_id',
      "INT UNSIGNED NULL AFTER line_total");
    await addColumn('invoice_items', 'is_bonus',
      "TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'سطر كمية مجانية' AFTER promotion_id");
    await addForeignKey('invoice_items', 'fk_item_promotion',
      'FOREIGN KEY (promotion_id) REFERENCES promotions(id)');
  });

  // ============================================================
  // 4. توحيد أنواع المبالغ إلى DECIMAL(18,4)
  // ============================================================
  await step('upgrade money columns', async () => {
    await pool.query(`
      ALTER TABLE invoices
        MODIFY COLUMN subtotal       DECIMAL(18,4) NOT NULL DEFAULT 0,
        MODIFY COLUMN discount_total DECIMAL(18,4) NOT NULL DEFAULT 0,
        MODIFY COLUMN tax_total      DECIMAL(18,4) NOT NULL DEFAULT 0,
        MODIFY COLUMN grand_total    DECIMAL(18,4) NOT NULL DEFAULT 0`);
    await pool.query(`
      ALTER TABLE invoice_items
        MODIFY COLUMN unit_price DECIMAL(18,4) NOT NULL,
        MODIFY COLUMN discount   DECIMAL(18,4) NOT NULL DEFAULT 0,
        MODIFY COLUMN line_total DECIMAL(18,4) NOT NULL`);
  });

  // ============================================================
  // 5. الشرائح الافتراضية
  // ============================================================
  await step('seed price lists', async () => {
    const lists = [
      ['جملة', 'wholesale', 0],
      ['تجزئة', 'retail', 1],
      ['توريدات', 'supplies', 0],
      ['هايبر', 'hyper', 0],
      ['نصف جملة', 'half_wholesale', 0]
    ];
    for (const [name, code, isDefault] of lists) {
      const [[row]] = await pool.query('SELECT id FROM price_lists WHERE code=?', [code]);
      if (row) continue;
      await pool.query(
        'INSERT INTO price_lists (name, code, is_default, is_active) VALUES (?,?,?,1)',
        [name, code, isDefault]);
      console.log(`  + price list ${code}`);
    }
  });

  // ============================================================
  // 6. تعبئة أسعار الشريحة الافتراضية من items.sale_price
  // ============================================================
  await step('backfill default item prices', async () => {
    let [[def]] = await pool.query(
      'SELECT id FROM price_lists WHERE is_default=1 AND is_active=1 LIMIT 1');
    if (!def) {
      [[def]] = await pool.query('SELECT id FROM price_lists ORDER BY id LIMIT 1');
    }
    if (!def) return;
    const [items] = await pool.query('SELECT id, sale_price FROM items');
    for (const item of items) {
      await pool.query(
        `INSERT IGNORE INTO item_prices (item_id, price_list_id, price)
         VALUES (?,?,?)`,
        [item.id, def.id, item.sale_price]);
    }
    console.log(`  default list ${def.id}: ${items.length} items priced`);
  });

  // ============================================================
  // 7. تعيين شريحة افتراضية للعملاء اللي من غير شريحة
  // ============================================================
  await step('backfill customer price lists', async () => {
    let [[def]] = await pool.query(
      'SELECT id FROM price_lists WHERE is_default=1 AND is_active=1 LIMIT 1');
    if (!def) {
      [[def]] = await pool.query('SELECT id FROM price_lists ORDER BY id LIMIT 1');
    }
    if (!def) return;
    const [result] = await pool.query(
      'UPDATE customers SET price_list_id=? WHERE price_list_id IS NULL', [def.id]);
    console.log(`  customers updated: ${result.affectedRows}`);
  });

  console.log('\nتم الترحيل بنجاح.');
}

main()
  .catch((err) => {
    console.error('\nفشل الترحيل:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
