/**
 * مرتجعات المخزن (تالف / منتهي / عيب صناعة).
 * ملاحظة: الترقيم لسه بالطريقة القديمة (آخر رقم + 1) زي السلوك الأصلي.
 */
const { db } = require('./base');

const LIST_SQL = `SELECT rv.*, w.name as warehouse_name, s.name as supplier_name
  FROM return_vouchers rv
  JOIN warehouses w ON w.id=rv.warehouse_id
  LEFT JOIN suppliers s ON s.id=rv.supplier_id`;

async function list(conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY rv.id DESC`);
  return rows;
}

/** آخر رقم مرتجع في نفس السنة — جوه transaction */
async function lastVoucherNo(year, conn) {
  const [rows] = await db(conn).query(
    'SELECT voucher_no FROM return_vouchers WHERE voucher_no LIKE ? ORDER BY id DESC LIMIT 1',
    [`RTN-${year}-%`]
  );
  return rows[0] ? rows[0].voucher_no : null;
}

async function insert(voucher, conn) {
  const { voucherNo, warehouseId, returnType, disposition, supplierId, userId, notes } = voucher;
  const [result] = await db(conn).query(
    `INSERT INTO return_vouchers (voucher_no, warehouse_id, return_type, disposition, supplier_id, voucher_date, created_by, notes)
     VALUES (?,?,?,?,?,CURDATE(),?,?)`,
    [voucherNo, warehouseId, returnType, disposition, supplierId, userId, notes || null]
  );
  return result.insertId;
}

async function insertItem(line, conn) {
  const { voucherId, itemId, qty, unitCost = 0 } = line;
  await db(conn).query(
    'INSERT INTO return_voucher_items (return_voucher_id, item_id, qty, unit_cost) VALUES (?,?,?,?)',
    [voucherId, itemId, qty, unitCost]
  );
}

module.exports = { list, lastVoucherNo, insert, insertItem };
