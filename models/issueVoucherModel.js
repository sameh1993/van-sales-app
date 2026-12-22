/**
 * أذون الصرف (تحويل بضاعة من المخزن الرئيسي لمخزن المندوب).
 */
const { db } = require('./base');
const pool = require('../config/db');
const documentSequenceModel = require('./documentSequenceModel');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LIST_SQL = `SELECT iv.*, u.name as rep_name, w.name as warehouse_name, tw.name as to_warehouse_name
  FROM issue_vouchers iv
  JOIN reps r ON r.id=iv.rep_id JOIN users u ON u.id=r.user_id
  JOIN warehouses w ON w.id=iv.warehouse_id
  LEFT JOIN warehouses tw ON tw.id=iv.to_warehouse_id`;

async function list(conn, allowedRepIds = null, status = null) {
  let sql = LIST_SQL;
  const params = [];
  const conditions = [];

  if (Array.isArray(allowedRepIds)) {
    if (!allowedRepIds.length) return [];
    conditions.push('iv.rep_id IN (?)');
    params.push(allowedRepIds);
  }

  if (status) {
    conditions.push('iv.status = ?');
    params.push(status);
  }

  if (conditions.length) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  sql += ' ORDER BY iv.id DESC';

  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findDetail(id, conn, allowedRepIds = null) {
  if (Array.isArray(allowedRepIds)) {
    if (!allowedRepIds.length) return null;
    const [rows] = await db(conn).query(`${LIST_SQL} WHERE iv.id=? AND iv.rep_id IN (?)`, [id, allowedRepIds]);
    return rows[0] || null;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE iv.id=?`, [id]);
  return rows[0] || null;
}

/** أذون الصرف المعلقة بين المخزن والمندوب (pending — بانتظار تأكيد المندوب) */
async function listPendingForRep(conn, repId) {
  const [rows] = await db(conn).query(
    `${LIST_SQL} WHERE iv.status='pending' AND iv.rep_id=? ORDER BY iv.created_at DESC`,
    [repId]
  );
  return rows;
}

/** مستخدمو الإدارة/المخزن المطلوب إشعارهم عند إنشاء إذن صرف جديد */
async function listAdminNotificationUsers(conn) {
  const [rows] = await db(conn).query(
    `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
     WHERE r.name IN ('أدمن','مدير مبيعات','مدير مخزن') AND u.is_active=1 LIMIT 5`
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

/** إصدار إذن الصرف: نقل البضاعة من المخزن الرئيسي ووضع الإذن في حالة pending في انتظار تأكيد المندوب */
async function markPending(id, { toWarehouseId, userId }, conn) {
  const voucher = await findForUpdate(id, conn);
  if (!voucher) throw new Error('إذن الصرف غير موجود');
  if (voucher.status !== 'draft') throw new Error('الإذن ليس في حالة مسودة');

  const toWarehouseIdResolved = toWarehouseId || voucher.to_warehouse_id;
  if (!toWarehouseIdResolved) throw new Error('مخزن المندوب غير محدد');

  await db(conn).query(
    `UPDATE issue_vouchers
     SET status='pending', to_warehouse_id=?, issued_by=?, issued_at=NOW()
     WHERE id=?`,
    [toWarehouseIdResolved, userId, id]
  );
  return { id, status: 'pending' };
}

/** تأكيد استلام إذن الصرف من المندوب: نقل البضاعة من المخزن المصدر إلى مخزن المندوب */
async function confirmVoucher(id, { userId }, conn) {
  const voucher = await findForUpdate(id, conn);
  if (!voucher) throw new Error('إذن الصرف غير موجود');
  if (voucher.status !== 'pending') throw new Error('الإذن ليس في حالة انتظار تأكيد');

  const voucherItems = await items(id, conn);
  if (!voucherItems.length) throw new Error('الإذن مافيهوش أصناف');

  const toWarehouseId = voucher.to_warehouse_id;
  if (!toWarehouseId) throw new Error('مخزن المندوب غير محدد');

  // إعادة فحص رصيد المخزن المصدر لحظة التأكيد
  const warehouseModel = require('./warehouseModel');
  const stockModel = require('./stockModel');
  for (const it of voucherItems) {
    const source = await warehouseModel.stockForUpdate(voucher.warehouse_id, it.item_id, conn);
    if (!source || Number(source.qty) < Number(it.qty)) {
      throw new Error(`رصيد المخزن المصدر غير كافٍ للصنف "${it.item_id}" عند تأكيد الإذن`);
    }
  }

  // نقل الكميات من المخزن المصدر إلى مخزن المندوب
  for (const it of voucherItems) {
    await stockModel.addQty(voucher.warehouse_id, it.item_id, -Number(it.qty), conn);
    await stockModel.addQtyUpsert(toWarehouseId, it.item_id, Number(it.qty), conn);
    await stockModel.insertMovement({
      warehouseId: voucher.warehouse_id, itemId: it.item_id, direction: 'out', qty: it.qty,
      type: 'issue', refTable: 'issue_vouchers', refId: voucher.id
    }, conn);
    await stockModel.insertMovement({
      warehouseId: toWarehouseId, itemId: it.item_id, direction: 'in', qty: it.qty,
      type: 'issue_in', refTable: 'issue_vouchers', refId: voucher.id
    }, conn);

    // تسجيل الكمية المنصرفة فعلياً في جدول الفORKاست إذا كان الإذن مرتبطاً بفORKاست
    if (voucher.forecast_id) {
      await db(conn).query(
        `UPDATE forecast_items
         SET issued_qty = issued_qty + ?
         WHERE forecast_id=? AND item_id=?`,
        [Number(it.qty), voucher.forecast_id, it.item_id]
      );
    }
  }

  await db(conn).query(
    `UPDATE issue_vouchers SET status='completed', confirmed_by=?, confirmed_at=NOW() WHERE id=?`,
    [userId, id]
  );
  return voucher;
}

/** إلغاء إذن صرف pending: لا حركة مخزون لأن الإصدار لم يخرج البضاعة بعد (1.14.1) */
async function cancelVoucher(id, { userId, reason }, conn) {
  const voucher = await findForUpdate(id, conn);
  if (!voucher) throw new Error('إذن الصرف غير موجود');
  if (voucher.status !== 'pending') throw new Error('لا يمكن إلغاء الإذن في حالته الحالية');

  await db(conn).query(
    `UPDATE issue_vouchers SET status='cancelled', confirmed_by=?, confirmed_at=NOW() WHERE id=?`,
    [userId, id]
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

/** بيانات نموذج إنشاء/تعديل إذن صرف (المخزن الرئيسي، المناديب النشطون، الأصناف وأرصدتها) */
async function formMeta(conn = null) {
  const [[mainWarehouse]] = await db(conn).query(
    "SELECT id, name FROM warehouses WHERE type='main' AND is_active=1 ORDER BY id LIMIT 1"
  );
  const [reps] = await db(conn).query(
    `SELECT r.id, r.warehouse_id, u.name
     FROM reps r
     JOIN users u ON u.id = r.user_id
     WHERE r.is_active = 1 AND u.is_active = 1
     ORDER BY u.name`
  );
  const mainId = mainWarehouse ? mainWarehouse.id : 0;
  const [catalog] = await db(conn).query(
    `SELECT i.id, i.sku, i.name, i.unit, COALESCE(wcs.qty, 0) AS stock_qty
     FROM items i
     LEFT JOIN warehouse_current_stock wcs ON wcs.item_id = i.id AND wcs.warehouse_id = ?
     WHERE i.is_active = 1
     ORDER BY i.name`,
    [mainId]
  );
  return { mainWarehouse: mainWarehouse || null, reps, catalog };
}

function mergeLineItems(itemIds, qtys) {
  const toArray = (v) => (Array.isArray(v) ? v : (v === undefined || v === null ? [] : [v]));
  const ids = toArray(itemIds);
  const qArr = toArray(qtys);
  const merged = new Map();
  for (let i = 0; i < ids.length; i++) {
    const itemId = Number(ids[i]);
    if (!itemId) continue;
    const qty = Number(qArr[i] || 0);
    if (!Number.isFinite(qty) || qty < 0) throw new Error('الكمية غير صالحة');
    if (qty === 0) continue;
    merged.set(itemId, (merged.get(itemId) || 0) + qty);
  }
  if (!merged.size) throw new Error('أضف صنفًا واحدًا بكمية موجبة على الأقل');
  return merged;
}

/** إنشاء إذن صرف مسودة مباشر من المخزن الرئيسي إلى مخزن المندوب */
async function createDraft({ repId, itemIds, qtys, clientUuid = null }) {
  const merged = mergeLineItems(itemIds, qtys);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (clientUuid) {
      const existing = await findByClientUuid(clientUuid, conn);
      if (existing) {
        await conn.commit();
        return { id: Number(existing.id), voucherNo: existing.voucher_no };
      }
    }

    const [[mainWarehouse]] = await db(conn).query(
      "SELECT id FROM warehouses WHERE type='main' AND is_active=1 ORDER BY id LIMIT 1"
    );
    if (!mainWarehouse) throw new Error('المخزن الرئيسي غير مهيّأ');

    const [[rep]] = await db(conn).query(
      `SELECT r.id, r.warehouse_id
       FROM reps r JOIN users u ON u.id=r.user_id
       WHERE r.id=? AND r.is_active=1 AND u.is_active=1`,
      [repId]
    );
    if (!rep || !rep.warehouse_id) throw new Error('المندوب أو مخزنه غير موجود أو غير نشط');

    const voucherNo = await documentSequenceModel.nextNumber(conn, 'ISS');
    const voucherId = await insertDraft({
      voucherNo,
      warehouseId: mainWarehouse.id,
      toWarehouseId: rep.warehouse_id,
      repId: rep.id,
      forecastId: null,
      clientUuid,
    }, conn);

    for (const [itemId, qty] of merged.entries()) {
      await insertItem({ voucherId, itemId, qty }, conn);
    }

    await conn.commit();
    return { id: Number(voucherId), voucherNo };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** تعديل أصناف وكميات إذن صرف مسودة قبل إرساله للمندوب */
async function updateDraft({ voucherId, itemIds, qtys }) {
  const merged = mergeLineItems(itemIds, qtys);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const voucher = await findForUpdate(voucherId, conn);
    if (!voucher) throw new Error('إذن الصرف غير موجود');
    if (voucher.status !== 'draft') throw new Error('لا يمكن تعديل إذن صرف بعد إرساله أو اعتماده');

    await db(conn).query('DELETE FROM issue_voucher_items WHERE issue_voucher_id=?', [voucherId]);
    for (const [itemId, qty] of merged.entries()) {
      await insertItem({ voucherId, itemId, qty }, conn);
    }

    await conn.commit();
    return { id: Number(voucherId), voucherNo: voucher.voucher_no };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** الحصول على الكميات المصروفة من إذن صرف معين (للفوركاست) */
async function getDispatchedQuantities(issueVoucherId, conn) {
  const [rows] = await db(conn).query(
    `SELECT item_id, qty FROM issue_voucher_items WHERE issue_voucher_id=?`,
    [issueVoucherId]
  );
  const map = {};
  rows.forEach((r) => { map[r.item_id] = Number(r.qty); });
  return map;
}

module.exports = {
  list,
  findDetail,
  listPendingForRep,
  listAdminNotificationUsers,
  items,
  findForUpdate,
  markPending,
  confirmVoucher,
  cancelVoucher,
  insertDraft,
  insertItem,
  findByClientUuid,
  formMeta,
  createDraft,
  updateDraft,
  getDispatchedQuantities,
};
