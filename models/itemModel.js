/**
 * الأصناف (Master data) — قراءة وتكلفة الاستلام.
 */
const { db } = require('./base');
const money = require('../lib/money');

async function findById(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM items WHERE id = ?', [id]);
  return rows[0] || null;
}

async function findActive(conn) {
  const [rows] = await db(conn).query('SELECT * FROM items WHERE is_active = 1 ORDER BY name');
  return rows;
}

async function accountingCost(id, conn) {
  const [[row]] = await db(conn).query(
    'SELECT COALESCE(NULLIF(avg_cost,0), purchase_price) AS unit_cost FROM items WHERE id=?', [id]
  );
  return row || null;
}

/**
 * يحدّث متوسط التكلفة المتحرك بعد استلام بضاعة (FR-026).
 * يُنادى بعد إدخال الكمية للمخزون، ويحسب على مستوى الشركة كلها
 * (مخزون المناديب ملك الشركة)، ولا يُستخدم عند التحويل بين المخازن.
 *
 * avg_cost = (الكمية السابقة × المتوسط السابق + الكمية الداخلة × تكلفة الوحدة)
 *            ÷ (الكمية السابقة + الكمية الداخلة)
 *
 * @param {object} conn اتصال transaction
 * @param {object} inbound { itemId, qty, unitCost }
 * @returns {Promise<string|null>} المتوسط الجديد
 */
async function applyInboundCost(conn, { itemId, qty, unitCost = 0 }) {
  const inQty = Number(qty);
  if (!itemId || !(inQty > 0)) return null;

  const [[stock]] = await db(conn).query(
    'SELECT COALESCE(SUM(qty),0) AS total_qty FROM warehouse_current_stock WHERE item_id = ?',
    [itemId]
  );
  const [[item]] = await db(conn).query(
    'SELECT avg_cost FROM items WHERE id = ? FOR UPDATE', [itemId]
  );
  if (!item) throw new Error('الصنف غير موجود');

  const totalQty = Number(stock.total_qty);
  const previousQty = totalQty - inQty;

  let avgCost;
  if (previousQty <= 0) {
    avgCost = money.round(unitCost, 4);
  } else {
    const previousValue = money.mul(previousQty, item.avg_cost);
    const inboundValue = money.mul(inQty, unitCost);
    avgCost = money.round(
      money.div(money.add(previousValue, inboundValue), previousQty + inQty),
      4
    );
  }

  await db(conn).query('UPDATE items SET avg_cost = ? WHERE id = ?', [avgCost, itemId]);
  return avgCost;
}

module.exports = { findById, findActive, accountingCost, applyInboundCost };
