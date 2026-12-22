/**
 * مخازن + رصيد المخزن اللحظي (قراءة).
 * ملاحظة: الكتابة على المخزون بتمر على services/stockService.js
 */
const { db } = require('./base');

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, code, type FROM warehouses WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}

async function findTypes(fromId, toId, conn) {
  const [rows] = await db(conn).query(
    'SELECT id, type FROM warehouses WHERE id IN (?, ?)', [fromId, toId]
  );
  const byId = new Map(rows.map((row) => [Number(row.id), row.type]));
  return { fromType: byId.get(Number(fromId)) || null, toType: byId.get(Number(toId)) || null };
}

async function findAll(conn) {
  const [rows] = await db(conn).query('SELECT * FROM warehouses ORDER BY type, name');
  return rows;
}

async function findActive(conn) {
  const [rows] = await db(conn).query('SELECT * FROM warehouses WHERE is_active = 1 ORDER BY type, name');
  return rows;
}

/** المخزن الرئيسي (لازم يكون موجود) */
async function findMain(conn) {
  const [rows] = await db(conn).query("SELECT * FROM warehouses WHERE type='main' ORDER BY id LIMIT 1");
  return rows[0] || null;
}

/** أصناف مخزن معيّن ورصيدها اللحظي (يُستبعد الأصناف التي رصيدها صفر) */
async function stockItems(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT i.id, i.sku, i.name, i.unit, wcs.qty
     FROM warehouse_current_stock wcs
     JOIN items i ON i.id = wcs.item_id
     WHERE wcs.warehouse_id = ? AND wcs.qty > 0
     ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/** رصيد صنف في مخزن مع قفل الصف — لازم يتنادى جوه transaction */
async function stockForUpdate(warehouseId, itemId, conn) {
  const [rows] = await db(conn).query(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
    [warehouseId, itemId]
  );
  return rows[0] || null;
}

/** رصيد مجموعة أصناف في مخزن (قراءة مجمّعة بدون قفل، للمعاينة) */
async function stockMapForItems(warehouseId, itemIds, conn) {
  if (!itemIds.length) return new Map();
  const [rows] = await db(conn).query(
    'SELECT item_id, qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id IN (?)',
    [warehouseId, itemIds]
  );
  return new Map(rows.map((row) => [Number(row.item_id), Number(row.qty)]));
}

module.exports = { findById, findTypes, findAll, findActive, findMain, stockItems, stockForUpdate, stockMapForItems };
