/**
 * الفوركاست (اقتراح المندوب → اعتماد المدير → إذن صرف).
 */
const { db } = require('./base');

async function list({ repId = null } = {}, conn) {
  const base = `SELECT f.*, r.id as rep_id, u.name as rep_name
    FROM forecasts f JOIN reps r ON r.id=f.rep_id JOIN users u ON u.id=r.user_id`;

  if (repId) {
    const [rows] = await db(conn).query(`${base} WHERE f.rep_id = ? ORDER BY f.id DESC`, [repId]);
    return rows;
  }
  const [rows] = await db(conn).query(`${base} ORDER BY f.id DESC`);
  return rows;
}

/**
 * فاقد البيع المترحّل: الفرق بين المعتمد واللي اتورّد فعلاً في الفوركاستات
 * اللي اتحولت لإذن صرف ولسه فاقدها ماترحّلش لفوركاست جديد.
 */
async function carriedShortfalls(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT fi.item_id,
            SUM(GREATEST(
              COALESCE(fi.approved_qty, fi.proposed_qty) - COALESCE((
                SELECT SUM(ivi.qty) FROM issue_voucher_items ivi
                WHERE ivi.issue_voucher_id = f.converted_issue_voucher_id
              ), 0), 0
            )) AS shortfall
     FROM forecasts f
     JOIN forecast_items fi ON fi.forecast_id = f.id
     WHERE f.rep_id = ? AND f.status = 'converted' AND f.carried_to_forecast_id IS NULL
       AND EXISTS (SELECT 1 FROM issue_vouchers iv
                   WHERE iv.id = f.converted_issue_voucher_id AND iv.status IN ('issued','settled'))
     GROUP BY fi.item_id
     HAVING shortfall > 0`,
    [repId]
  );
  return rows;
}

async function markCarried(repId, newForecastId, conn) {
  await db(conn).query(
    `UPDATE forecasts SET carried_to_forecast_id = ?
     WHERE rep_id = ? AND status = 'converted' AND carried_to_forecast_id IS NULL
       AND EXISTS (SELECT 1 FROM issue_vouchers iv
                   WHERE iv.id = forecasts.converted_issue_voucher_id AND iv.status IN ('issued','settled'))`,
    [newForecastId, repId]
  );
}

async function insert({ repId, forecastDate }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO forecasts (rep_id, forecast_date, status) VALUES (?,?,?)',
    [repId, forecastDate, 'proposed']
  );
  return result.insertId;
}

async function insertItem({ forecastId, itemId, proposedQty, carriedQty }, conn) {
  await db(conn).query(
    'INSERT INTO forecast_items (forecast_id, item_id, proposed_qty, carried_qty) VALUES (?,?,?,?)',
    [forecastId, itemId, proposedQty, carriedQty]
  );
}

async function findOwnRep(id, conn) {
  const [rows] = await db(conn).query('SELECT rep_id FROM forecasts WHERE id=?', [id]);
  return rows[0] || null;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT f.*, u.name as rep_name, w.name as warehouse_name, r.warehouse_id
     FROM forecasts f JOIN reps r ON r.id=f.rep_id JOIN users u ON u.id=r.user_id
     JOIN warehouses w ON w.id=r.warehouse_id WHERE f.id=?`,
    [id]
  );
  return rows[0] || null;
}

async function items(forecastId, conn) {
  const [rows] = await db(conn).query(
    `SELECT fi.*, i.name, i.sku FROM forecast_items fi
     JOIN items i ON i.id=fi.item_id WHERE fi.forecast_id=?`,
    [forecastId]
  );
  return rows;
}

/** الفوركاست مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT f.*, r.warehouse_id AS rep_warehouse_id
     FROM forecasts f JOIN reps r ON r.id=f.rep_id
     WHERE f.id=? FOR UPDATE`,
    [id]
  );
  return rows[0] || null;
}

async function updateApprovedQty({ forecastId, itemId, approvedQty }, conn) {
  await db(conn).query(
    'UPDATE forecast_items SET approved_qty=? WHERE forecast_id=? AND item_id=?',
    [approvedQty, forecastId, itemId]
  );
}

async function countApprovedPositive(forecastId, conn) {
  const [rows] = await db(conn).query(
    'SELECT COUNT(*) AS c FROM forecast_items WHERE forecast_id=? AND approved_qty > 0',
    [forecastId]
  );
  return Number(rows[0].c);
}

async function approvedItems(forecastId, conn) {
  const [rows] = await db(conn).query(
    'SELECT item_id, approved_qty FROM forecast_items WHERE forecast_id=? AND approved_qty > 0',
    [forecastId]
  );
  return rows;
}

async function markConverted({ id, userId, issueVoucherId }, conn) {
  await db(conn).query(
    `UPDATE forecasts SET status='converted', approved_by=?, approved_at=NOW(), converted_issue_voucher_id=? WHERE id=?`,
    [userId, issueVoucherId, id]
  );
}

async function markRejected({ id, userId }, conn) {
  await db(conn).query(
    `UPDATE forecasts SET status='rejected', approved_by=?, approved_at=NOW() WHERE id=?`,
    [userId, id]
  );
}

module.exports = {
  list,
  carriedShortfalls,
  markCarried,
  insert,
  insertItem,
  findOwnRep,
  findDetail,
  items,
  findForUpdate,
  updateApprovedQty,
  countApprovedPositive,
  approvedItems,
  markConverted,
  markRejected,
};
