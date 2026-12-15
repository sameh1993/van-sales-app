const { db } = require('./base');

async function list({ warehouseId = null, itemId = null, days = 30 } = {}, conn) {
  const where = ['wbs.qty > 0']; const params = [];
  if (warehouseId) { where.push('wbs.warehouse_id=?'); params.push(warehouseId); }
  if (itemId) { where.push('b.item_id=?'); params.push(itemId); }
  params.push(Math.max(0, Number(days) || 30));
  const [rows] = await db(conn).query(
    `SELECT wbs.warehouse_id,w.name AS warehouse_name,b.id AS batch_id,b.batch_no,b.expiry_date,
            b.item_id,i.name AS item_name,i.unit,wbs.qty,
            CASE WHEN b.expiry_date IS NULL THEN NULL ELSE DATEDIFF(b.expiry_date,CURDATE()) END AS days_to_expiry
       FROM warehouse_batch_stock wbs JOIN item_batches b ON b.id=wbs.batch_id
       JOIN warehouses w ON w.id=wbs.warehouse_id JOIN items i ON i.id=b.item_id
      WHERE ${where.join(' AND ')}
        AND (b.expiry_date IS NULL OR b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY))
      ORDER BY (b.expiry_date IS NULL),b.expiry_date,i.name`, params,
  );
  return rows;
}

module.exports = { list };
