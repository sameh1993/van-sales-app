/**
 * حركات المخزون على مستوى SQL.
 * كل الدوال دي بتتندى جوه transaction من services/stockService.js
 */
const { db } = require('./base');

/** يتأكد إن صف الرصيد اللحظي موجود (بـ 0) من غير ما يغيّر كمية */
async function ensureRow(warehouseId, itemId, conn) {
  await db(conn).query(
    `INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES (?,?,0)
     ON DUPLICATE KEY UPDATE qty = qty`,
    [warehouseId, itemId]
  );
}

/** رصيد الصنف في المخزن مع قفل الصف (FOR UPDATE) */
async function lockQty(warehouseId, itemId, conn) {
  const [rows] = await db(conn).query(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
    [warehouseId, itemId]
  );
  return rows[0] ? Number(rows[0].qty) : null;
}

/** يعدّل الكمية بمقدار موجب أو سالب */
async function addQty(warehouseId, itemId, delta, conn) {
  await db(conn).query(
    'UPDATE warehouse_current_stock SET qty = qty + ? WHERE warehouse_id=? AND item_id=?',
    [delta, warehouseId, itemId]
  );
}

/** إضافة كمية مع إنشاء الصف لو مش موجود (إذن إضافة/توريد) */
async function addQtyUpsert(warehouseId, itemId, qty, conn) {
  await db(conn).query(
    `INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty)`,
    [warehouseId, itemId, qty]
  );
}

/** تسجيل حركة في الـ Ledger */
async function insertMovement(movement, conn) {
  const { warehouseId, itemId, direction, qty, type, refTable, refId } = movement;
  const date = movement.date || new Date();

  await db(conn).query(
    `INSERT INTO warehouse_transactions
       (warehouse_id, item_id, direction, qty, transaction_type, reference_table, reference_id, transaction_date)
     VALUES (?,?,?,?,?,?,?,?)`,
    [warehouseId, itemId, direction, qty, type, refTable, refId, date]
  );
}

module.exports = { ensureRow, lockQty, addQty, addQtyUpsert, insertMovement };
