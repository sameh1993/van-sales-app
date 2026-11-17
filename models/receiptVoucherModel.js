/**
 * أذون الإضافة (توريد من مورد للمخزن).
 * ملاحظة: الترقيم هنا لسه بالطريقة القديمة (آخر رقم + 1) زي السلوك الأصلي.
 */
const { db } = require('./base');

const LIST_SQL = `SELECT rv.*, s.name as supplier_name, w.name as warehouse_name
  FROM receipt_vouchers rv
  JOIN suppliers s ON s.id=rv.supplier_id
  JOIN warehouses w ON w.id=rv.warehouse_id`;

async function list(conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY rv.id DESC`);
  return rows;
}

/** آخر رقم إذن في نفس السنة (لتوليد الرقم اللي بعده) — جوه transaction */
async function lastVoucherNo(year, conn) {
  const [rows] = await db(conn).query(
    'SELECT voucher_no FROM receipt_vouchers WHERE voucher_no LIKE ? ORDER BY id DESC LIMIT 1',
    [`REC-${year}-%`]
  );
  return rows[0] ? rows[0].voucher_no : null;
}

async function insert(voucher, conn) {
  const { voucherNo, warehouseId, supplierId, supplierInvoiceNo, paymentType, userId } = voucher;
  const [result] = await db(conn).query(
    `INSERT INTO receipt_vouchers (voucher_no, warehouse_id, supplier_id, supplier_invoice_no, payment_type, voucher_date, created_by)
     VALUES (?,?,?,?,?,CURDATE(),?)`,
    [voucherNo, warehouseId, supplierId, supplierInvoiceNo || null, paymentType, userId]
  );
  return result.insertId;
}

async function insertItem(line, conn) {
  const { voucherId, itemId, qty, unitCost } = line;
  await db(conn).query(
    'INSERT INTO receipt_voucher_items (receipt_voucher_id, item_id, qty, unit_cost) VALUES (?,?,?,?)',
    [voucherId, itemId, qty, unitCost]
  );
}

module.exports = { list, lastVoucherNo, insert, insertItem };
