/**
 * أذون الصرف (تحويل بضاعة من المخزن الرئيسي لمخزن المندوب).
 */
const { db } = require('./base');

const LIST_SQL = `SELECT iv.*, u.name as rep_name, w.name as warehouse_name, tw.name as to_warehouse_name
  FROM issue_vouchers iv
  JOIN reps r ON r.id=iv.rep_id JOIN users u ON u.id=r.user_id
  JOIN warehouses w ON w.id=iv.warehouse_id
  LEFT JOIN warehouses tw ON tw.id=iv.to_warehouse_id`;

async function list(conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY iv.id DESC`);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE iv.id=?`, [id]);
  return rows[0] || null;
}

async function items(voucherId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ivi.*, i.name, i.sku
     FROM issue_voucher_items ivi JOIN items i ON i.id=ivi.item_id
     WHERE ivi.issue_voucher_id=?`,
    [voucherId]
  );
  return rows;
}

/** الإذن مع قفل الصف — لازم يتنادى جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT iv.*, r.warehouse_id AS rep_warehouse_id
     FROM issue_vouchers iv JOIN reps r ON r.id=iv.rep_id
     WHERE iv.id=? FOR UPDATE`,
    [id]
  );
  return rows[0] || null;
}

async function markIssued(id, { toWarehouseId, userId }, conn) {
  await db(conn).query(
    `UPDATE issue_vouchers
     SET status='issued', to_warehouse_id=?, issued_by=?, issued_at=NOW()
     WHERE id=?`,
    [toWarehouseId, userId, id]
  );
}

/** إنشاء إذن صرف draft (عند اعتماد الفوركاست) */
async function insertDraft({ voucherNo, warehouseId, toWarehouseId, repId, forecastId }, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO issue_vouchers (voucher_no, warehouse_id, to_warehouse_id, rep_id, forecast_id, status, voucher_date)
     VALUES (?,?,?,?,?,'draft', CURDATE())`,
    [voucherNo, warehouseId, toWarehouseId, repId, forecastId]
  );
  return result.insertId;
}

async function insertItem({ voucherId, itemId, qty }, conn) {
  await db(conn).query(
    'INSERT INTO issue_voucher_items (issue_voucher_id, item_id, qty) VALUES (?,?,?)',
    [voucherId, itemId, qty]
  );
}

module.exports = {
  list,
  findDetail,
  items,
  findForUpdate,
  markIssued,
  insertDraft,
  insertItem,
};
