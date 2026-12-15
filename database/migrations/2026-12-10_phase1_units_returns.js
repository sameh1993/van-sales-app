require('dotenv').config();
const pool = require('../../config/db');

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (!(await hasColumn('items', 'package_unit'))) {
    await pool.query("ALTER TABLE items ADD COLUMN package_unit VARCHAR(30) NULL COMMENT 'وحدة الشراء مثل كرتونة' AFTER unit");
  }
  if (!(await hasColumn('items', 'units_per_package'))) {
    await pool.query("ALTER TABLE items ADD COLUMN units_per_package DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'عدد وحدات الأساس داخل عبوة الشراء' AFTER package_unit");
  }
  if (!(await hasColumn('return_voucher_items', 'unit_cost'))) {
    await pool.query("ALTER TABLE return_voucher_items ADD COLUMN unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'لقطة تكلفة وحدة الأساس وقت المرتجع' AFTER qty");
  }
  await pool.query('ALTER TABLE suppliers MODIFY COLUMN balance DECIMAL(18,4) NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE receipt_voucher_items MODIFY COLUMN qty DECIMAL(18,4) NOT NULL');
  await pool.query('ALTER TABLE receipt_voucher_items MODIFY COLUMN unit_cost DECIMAL(18,4) NOT NULL');
  if (!(await hasColumn('item_prices', 'sale_unit'))) {
    await pool.query("ALTER TABLE item_prices ADD COLUMN sale_unit VARCHAR(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع في هذه الشريحة' AFTER price");
  }
  if (!(await hasColumn('item_prices', 'units_per_sale'))) {
    await pool.query("ALTER TABLE item_prices ADD COLUMN units_per_sale DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'وحدات الأساس داخل وحدة البيع' AFTER sale_unit");
  }
  if (!(await hasColumn('invoice_items', 'sale_unit'))) {
    await pool.query("ALTER TABLE invoice_items ADD COLUMN sale_unit VARCHAR(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع وقت الفاتورة' AFTER unit_price");
  }
  if (!(await hasColumn('invoice_items', 'units_per_sale'))) {
    await pool.query("ALTER TABLE invoice_items ADD COLUMN units_per_sale DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'معامل تحويل وحدة البيع لوحدة الأساس' AFTER sale_unit");
  }
  if (!(await hasColumn('invoice_items', 'stock_qty'))) {
    await pool.query("ALTER TABLE invoice_items ADD COLUMN stock_qty DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الكمية المخصومة من المخزون بوحدة الأساس' AFTER units_per_sale");
    await pool.query('UPDATE invoice_items SET stock_qty=qty WHERE stock_qty=0');
  }
  if (!(await hasColumn('invoice_return_items', 'stock_qty'))) {
    await pool.query("ALTER TABLE invoice_return_items ADD COLUMN stock_qty DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الكمية المرتجعة للمخزون بوحدة الأساس' AFTER unit_price");
    await pool.query('UPDATE invoice_return_items SET stock_qty=qty WHERE stock_qty=0');
  }
  await pool.query(
    `UPDATE item_prices ip
     JOIN items i ON i.id=ip.item_id
     JOIN price_lists pl ON pl.id=ip.price_list_id
     SET ip.price=ROUND(ip.price * i.units_per_package, 4),
         ip.sale_unit=COALESCE(i.package_unit, i.unit),
         ip.units_per_sale=i.units_per_package
     WHERE pl.code='wholesale' AND ip.sale_unit='قطعة' AND ip.units_per_sale=1`
  );
  console.log('تم تطبيق ترحيل وحدات الأساس وتكلفة المرتجع بأمان.');
}

main().catch((err) => { console.error('فشل ترحيل المرحلة 1:', err.message); process.exitCode = 1; }).finally(() => pool.end());
