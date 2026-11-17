/**
 * التسعير والعروض — كل SQL الشرائح والأسعار والعروض.
 * منطق الحساب نفسه في services/pricing.js
 */
const { db } = require('./base');

// ── شرائح الأسعار ───────────────────────────────────────────

async function findDefaultPriceListId(conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE is_default=1 AND is_active=1 ORDER BY id LIMIT 1'
  );
  return rows[0] ? rows[0].id : null;
}

async function findFirstActivePriceListId(conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE is_active=1 ORDER BY id LIMIT 1'
  );
  return rows[0] ? rows[0].id : null;
}

async function findActivePriceListId(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE id=? AND is_active=1', [id]
  );
  return rows[0] ? rows[0].id : null;
}

/** أسعار أصناف محددة في شريحة معيّنة */
async function itemPricesForList(priceListId, itemIds, conn) {
  if (!priceListId || !itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT item_id, price FROM item_prices WHERE price_list_id=? AND item_id IN (?)',
    [priceListId, itemIds]
  );
  return rows;
}

/** أسعار البيع الافتراضية لأصناف محددة */
async function itemSalePrices(itemIds, conn) {
  if (!itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT id, sale_price FROM items WHERE id IN (?)', [itemIds]
  );
  return rows;
}

/** أسعار البيع لكل الأصناف النشطة (للـ fallback في شاشة الفاتورة) */
async function activeItemsSalePrices(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, sale_price FROM items WHERE is_active=1'
  );
  return rows;
}

/** أسعار عدة شرائح مرة واحدة */
async function itemPricesByLists(priceListIds, conn) {
  if (!priceListIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT item_id, price_list_id, price FROM item_prices WHERE price_list_id IN (?)',
    [priceListIds]
  );
  return rows;
}

async function listPriceLists(conn) {
  const [rows] = await db(conn).query('SELECT * FROM price_lists ORDER BY id');
  return rows;
}

/** الشرائح مع عدد الأصناف وعدد العملاء (شاشة القائمة) */
async function listPriceListsWithCounts(conn) {
  const [rows] = await db(conn).query(
    `SELECT pl.*,
            (SELECT COUNT(*) FROM item_prices ip WHERE ip.price_list_id=pl.id) AS item_count,
            (SELECT COUNT(*) FROM customers c WHERE c.price_list_id=pl.id) AS customer_count
     FROM price_lists pl ORDER BY pl.id`
  );
  return rows;
}

async function findPriceList(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM price_lists WHERE id=?', [id]);
  return rows[0] || null;
}

async function insertPriceList({ name, code, isDefault }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO price_lists (name, code, is_default, is_active) VALUES (?,?,?,1)',
    [name, code, isDefault]
  );
  return result.insertId;
}

async function updatePriceList(id, { name, code, isDefault, isActive }, conn) {
  await db(conn).query(
    'UPDATE price_lists SET name=?, code=?, is_default=?, is_active=? WHERE id=?',
    [name, code, isDefault, isActive, id]
  );
}

/** شريحة افتراضية واحدة بس — نصفّر الباقي */
async function clearDefaultExcept(id, conn) {
  await db(conn).query('UPDATE price_lists SET is_default=0 WHERE id<>?', [id]);
}

async function hasDefault(conn) {
  const [rows] = await db(conn).query('SELECT id FROM price_lists WHERE is_default=1 LIMIT 1');
  return rows.length > 0;
}

async function listItemPrices(priceListId, conn) {
  const [rows] = await db(conn).query(
    'SELECT item_id, price FROM item_prices WHERE price_list_id=?', [priceListId]
  );
  return rows;
}

async function upsertItemPrice({ itemId, priceListId, price, userId }, conn) {
  await db(conn).query(
    `INSERT INTO item_prices (item_id, price_list_id, price, updated_by)
     VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE price=VALUES(price), updated_by=VALUES(updated_by)`,
    [itemId, priceListId, price, userId]
  );
}

/** أصناف نشطة (id فقط) — لتحديث أسعار الشريحة */
async function activeItemIds(conn) {
  const [rows] = await db(conn).query('SELECT id FROM items WHERE is_active=1');
  return rows;
}

/** أصناف نشطة للقوائم المنسدلة ولشاشة أسعار الشريحة */
async function activeItemsLite(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, sku, sale_price FROM items WHERE is_active=1 ORDER BY name'
  );
  return rows;
}

// ── العروض ──────────────────────────────────────────────────

/** العروض السارية في تاريخ معيّن لشريحة سعر معيّنة */
async function activePromotionsFor(date, priceListId, conn) {
  const [rows] = await db(conn).query(
    `SELECT * FROM promotions
     WHERE is_active=1
       AND start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
       AND (price_list_id IS NULL OR price_list_id = ?)
     ORDER BY priority DESC, id DESC`,
    [date, date, priceListId || 0]
  );
  return rows;
}

async function listPromotions(conn) {
  const [rows] = await db(conn).query(
    `SELECT p.*, pl.name AS price_list_name, i.name AS item_name,
            (SELECT COUNT(*) FROM invoices inv WHERE inv.promotion_id=p.id) AS usage_count
     FROM promotions p
     LEFT JOIN price_lists pl ON pl.id=p.price_list_id
     LEFT JOIN items i ON i.id=p.item_id
     ORDER BY p.is_active DESC, p.id DESC`
  );
  return rows;
}

async function findPromotion(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM promotions WHERE id=?', [id]);
  return rows[0] || null;
}

async function insertPromotion(values, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO promotions
       (name, code, promotion_type, price_list_id, item_id, discount_percent,
        min_invoice_total, buy_qty, bonus_qty, start_date, end_date, priority, is_active, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    values
  );
  return result.insertId;
}

async function updatePromotion(id, values, conn) {
  await db(conn).query(
    `UPDATE promotions SET
       name=?, code=?, promotion_type=?, price_list_id=?, item_id=?, discount_percent=?,
       min_invoice_total=?, buy_qty=?, bonus_qty=?, start_date=?, end_date=?,
       priority=?, is_active=?
     WHERE id=?`,
    [...values, id]
  );
}

async function togglePromotion(id, conn) {
  await db(conn).query('UPDATE promotions SET is_active = IF(is_active=1,0,1) WHERE id=?', [id]);
}

module.exports = {
  findDefaultPriceListId,
  findFirstActivePriceListId,
  findActivePriceListId,
  itemPricesForList,
  itemSalePrices,
  activeItemsSalePrices,
  itemPricesByLists,
  listPriceLists,
  listPriceListsWithCounts,
  findPriceList,
  insertPriceList,
  updatePriceList,
  clearDefaultExcept,
  hasDefault,
  listItemPrices,
  upsertItemPrice,
  activeItemIds,
  activeItemsLite,
  activePromotionsFor,
  listPromotions,
  findPromotion,
  insertPromotion,
  updatePromotion,
  togglePromotion,
};
