/**
 * أذون الصرف (تحويل بضاعة من المخزن الرئيسي لمخزن المندوب).
 */
const { db } = require('./base');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

/** أذون الصرف المعلقة بين المخزن والمندوب (in_transit) */
async function listInTransit(conn) {
  const [rows] = await db(conn).query(
    `${LIST_SQL} WHERE iv.status='in_transit' ORDER BY iv.issued_at DESC, iv.id DESC`
  );
  return rows;
}

/** مستخدمو الإدارة/المخزن المطلوب إشعارهم عند قبول إذن الصرف */
async function listAdminNotificationUsers(conn) {
  const [rows] = await db(conn).query(
    `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
     WHERE r.name IN ('أدمن','مدير مبيعات','مدير مخزن') AND u.is_active=1 LIMIT 5`
  );
  return rows;
}

/** مستخدمو المخزن المصدر المطلوب إشعارهم عند رفض إذن الصرف */
async function listWarehouseNotificationUsers(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT u.id FROM users u
     JOIN user_roles ur ON ur.user_id=u.id
     JOIN roles r ON r.id=ur.role_id
     JOIN user_warehouses uw ON uw.user_id=u.id AND uw.warehouse_id=?
     WHERE r.name IN ('مدير مخزن','أمين مخزن') AND u.is_active=1`,
    [warehouseId]
  );
  return rows;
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

/** وضع الإذن معلقًا بين المخزن والمندوب — البضاعة خرجت من الرئيسي ولم تصل لمخزن المندوب بعد */
async function markInTransit(id, { toWarehouseId, userId }, conn) {
  await db(conn).query(
    `UPDATE issue_vouchers
     SET status='in_transit', to_warehouse_id=?, issued_by=?, issued_at=NOW()
     WHERE id=?`,
    [toWarehouseId, userId, id]
  );
}

/** قبول البضاعة من الإذن المعلق: نقل من المخزن المصدر (مؤقتاً) إلى مخزن المندوب واستكمال الإذن */
async function acceptInTransit(id, { userId }, conn) {
  const voucher = await findForUpdate(id, conn);
  if (!voucher) throw new Error('إذن الصرف غير موجود');
  if (voucher.status !== 'in_transit') throw new Error('الإذن ليس معلّقًا بين المخزن والمندوب');

  const voucherItems = await items(id, conn);
  if (!voucherItems.length) throw new Error('الإذن مافيهوش أصناف');

  const toWarehouseId = voucher.to_warehouse_id;
  if (!toWarehouseId) throw new Error('مخزن المندوب غير محدد');

  // خصم من المخزن المصدر (إرجاع مؤقت) وإضافة إلى مخزن المندوب
  const stockModel = require('./stockModel');
  for (const it of voucherItems) {
    await stockModel.addQty(voucher.warehouse_id, it.item_id, it.qty, conn); // إرجاع للمصدر
    await stockModel.addQtyUpsert(toWarehouseId, it.item_id, it.qty, conn); // إضافة لمخزن المندوب
    await stockModel.insertMovement({
      warehouseId: toWarehouseId, itemId: it.item_id, direction: 'in', qty: it.qty,
      type: 'issue_in', refTable: 'issue_vouchers', refId: voucher.id
    }, conn);
  }

  await db(conn).query(
    `UPDATE issue_vouchers SET status='settled', settled_by=?, settled_at=NOW() WHERE id=?`,
    [userId, id]
  );
  return voucher;
}

/** رفض الإذن المعلق: إعادة البضاعة للمخزن المصدر وإلغاء الإذن */
async function rejectInTransit(id, { userId, reason }, conn) {
  const voucher = await findForUpdate(id, conn);
  if (!voucher) throw new Error('إذن الصرف غير موجود');
  if (voucher.status !== 'in_transit') throw new Error('الإذن ليس معلّقًا بين المخزن والمندوب');

  const items = await items(id, conn);
  if (!items.length) throw new Error('الإذن مافيهوش أصناف');

  // إعادة البضاعة للمخزن المصدر (الكمية كانت خصمت من الرئيسي عند الصرف)
  const stockModel = require('./stockModel');
  for (const it of items) {
    await stockModel.addQty(voucher.warehouse_id, it.item_id, it.qty, conn); // إرجاع للمصدر
    await stockModel.insertMovement({
      warehouseId: voucher.warehouse_id, itemId: it.item_id, direction: 'in', qty: it.qty,
      type: 'issue_return', refTable: 'issue_vouchers', refId: voucher.id
    }, conn);
  }

  await db(conn).query(
    `UPDATE issue_vouchers SET status='rejected', rejected_by=?, rejected_at=NOW(), rejection_reason=? WHERE id=?`,
    [userId, reason || null, id]
  );
  return voucher;
}

/** إنشاء إذن صرف draft (عند اعتماد الفوركاست) */
async function insertDraft({ voucherNo, warehouseId, toWarehouseId, repId, forecastId, clientUuid }, conn) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب الإذن غير صالح');
  const [result] = await db(conn).query(
    `INSERT INTO issue_vouchers (voucher_no, warehouse_id, to_warehouse_id, rep_id, forecast_id, client_uuid, status, voucher_date)
     VALUES (?,?,?,?,?,?,'draft', CURDATE())`,
    [voucherNo, warehouseId, toWarehouseId, repId, forecastId, clientUuid || null]
  );
  return result.insertId;
}

/** البحث عن إذن صرف بمعرّف الطلب (idempotency) */
async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, voucher_no, rep_id, status FROM issue_vouchers WHERE client_uuid=? LIMIT 1', [clientUuid]
  );
  return rows[0] || null;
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
  listInTransit,
  listAdminNotificationUsers,
  listWarehouseNotificationUsers,
  items,
  findForUpdate,
  markIssued,
  markInTransit,
  acceptInTransit,
  rejectInTransit,
  insertDraft,
  insertItem,
  findByClientUuid,
};
