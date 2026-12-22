/**
 * نموذج تحويل بين مندوبين (1.12.7 / 1.14.1).
 * تحويل أصناف من مخزن مندوب إلى مخزن مندوب آخر بتأكيد المستلم فقط.
 * بدون كود سري، بدون محاولات إدخال، بدون قفل.
 * الحالات: pending → completed / cancelled فقط.
 */
const { db } = require('./base');
const pool = require('../config/db');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const documentSequenceModel = require('./documentSequenceModel');
const stockModel = require('./stockModel');

/** إنشاء تحويل جديد بين مندوبين (الحالة pending، لا يتحرك مخزون) */
async function create({ fromRepId, toRepId, items, userId, notes, clientUuid }, conn) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التحويل غير صالح');
  if (Number(fromRepId) === Number(toRepId)) {
    throw new Error('لا يمكن التحويل لنفس المندوب');
  }

  // التحقق من وجود المندوبين ومخازنهم
  const [reps] = await conn.query(
    `SELECT r.id, r.warehouse_id, u.name AS rep_name
     FROM reps r JOIN users u ON u.id=r.user_id
     WHERE r.id IN (?,?) AND r.is_active=1 AND u.is_active=1`,
    [fromRepId, toRepId]
  );
  if (reps.length !== 2) {
    throw new Error('أحد المندوبين غير موجود أو غير مفعل');
  }
  const fromRep = reps.find(r => Number(r.id) === Number(fromRepId));
  const toRep = reps.find(r => Number(r.id) === Number(toRepId));
  if (!fromRep.warehouse_id || !toRep.warehouse_id) {
    throw new Error('أحد المندوبين لا يملك مخزنًا');
  }

  // التحقق من توفر المخزون لكل صنف في مخزن المندوب المرسل (لن يتم حجزه حتى التأكيد)
  for (const it of items) {
    const [[stockRow]] = await conn.query(
      'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=?',
      [fromRep.warehouse_id, it.itemId]
    );
    const available = stockRow ? Number(stockRow.qty) : 0;
    if (available < Number(it.qty)) {
      throw new Error(`رصيد غير كافٍ للصنف "${it.itemId}" في مخزن المندوب المرسل`);
    }
  }

  // رقم التحويل
  const transferNo = await documentSequenceModel.nextNumber(conn, 'REPTR');

  const [result] = await conn.query(
    `INSERT INTO rep_transfers
      (transfer_no, from_rep_id, to_rep_id, from_warehouse_id, to_warehouse_id,
       status, created_by, notes, created_at)
     VALUES (?,?,?,?,?,'pending',?,?,NOW())`,
    [transferNo, fromRepId, toRepId, fromRep.warehouse_id, toRep.warehouse_id, userId, notes || null]
  );
  const transferId = result.insertId;

  // إضافة أصناف التحويل (بدون حجز الكميات حتى التأكيد)
  for (const it of items) {
    await conn.query(
      'INSERT INTO rep_transfer_items (rep_transfer_id, item_id, qty) VALUES (?,?,?)',
      [transferId, it.itemId, it.qty]
    );
  }

  await conn.commit();
  return {
    id: transferId,
    transferNo,
    fromRepId,
    toRepId,
    status: 'pending',
  };
}

/** جلب تفاصيل التحويل مع أصنافه */
async function findById(id, conn) {
  const [rows] = await conn.query(
    `SELECT rt.*, ufr.name AS from_rep_name, utr.name AS to_rep_name,
            uc.name AS created_by_name, ucomp.name AS completed_by_name
     FROM rep_transfers rt
     JOIN reps rfr ON rfr.id = rt.from_rep_id JOIN users ufr ON ufr.id = rfr.user_id
     JOIN reps rtr ON rtr.id = rt.to_rep_id JOIN users utr ON utr.id = rtr.user_id
     LEFT JOIN users uc ON uc.id = rt.created_by
     LEFT JOIN users ucomp ON ucomp.id = rt.confirmed_by
     WHERE rt.id = ?`,
    [id]
  );
  if (!rows.length) return null;
  const transfer = rows[0];

  const [items] = await conn.query(
    `SELECT rti.id, rti.item_id, i.name AS item_name, i.sku, rti.qty
     FROM rep_transfer_items rti JOIN items i ON i.id = rti.item_id
     WHERE rti.rep_transfer_id = ?
     ORDER BY rti.id`,
    [id]
  );
  transfer.items = items;
  return transfer;
}

/** قائمة التحويلات مع فلترة حسب الحالة والمندوب */
async function list({ status, repId, limit = 50 } = {}, conn) {
  const where = [];
  const params = [];
  if (status) { where.push('rt.status = ?'); params.push(status); }
  if (repId) { where.push('(rt.from_rep_id = ? OR rt.to_rep_id = ?)'); params.push(repId, repId); }
  const sql = `
    SELECT rt.*, ufr.name AS from_rep_name, utr.name AS to_rep_name,
           uc.name AS created_by_name, ucomp.name AS confirmed_by_name
    FROM rep_transfers rt
    JOIN reps rfr ON rfr.id = rt.from_rep_id JOIN users ufr ON ufr.id = rfr.user_id
    JOIN reps rtr ON rtr.id = rt.to_rep_id JOIN users utr ON utr.id = rtr.user_id
    LEFT JOIN users uc ON uc.id = rt.created_by
    LEFT JOIN users ucomp ON ucomp.id = rt.confirmed_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rt.created_at DESC
    LIMIT ?
  `;
  params.push(Math.min(Math.max(Number(limit) || 50, 1), 200));
  const [rows] = await conn.query(sql, params);
  return rows;
}

/** تأكيد التحويل من قبل المندوب المستلم: نقل الكميات من مخزن المرسل إلى مخزن المستقبل */
async function confirm({ transferId, userId }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');

  if (transfer.status !== 'pending') {
    throw new Error(`التحويل ليس في حالة انتظار (الحالة الحالية: ${transfer.status})`);
  }

  // التحقق من أن المستخدم هو المندوب المستلم
  if (Number(transfer.to_rep_id) !== Number(userId)) {
    // userId هنا هو userId، نحتاج للتحقق عبر reps table
    const [[repRow]] = await conn.query('SELECT id FROM reps WHERE user_id=?', [userId]);
    if (!repRow || Number(repRow.id) !== Number(transfer.to_rep_id)) {
      throw new Error('هذا التحويل ليس لك — فقط المندوب المستلم يمكنه تأكيده');
    }
  }

  // إعادة فحص رصيد المرسل لحظة التأكيد
  const fromRep = await conn.query(
    'SELECT warehouse_id FROM reps WHERE id=?', [transfer.from_rep_id]
  );
  const toRep = await conn.query(
    'SELECT warehouse_id FROM reps WHERE id=?', [transfer.to_rep_id]
  );
  const fromWarehouseId = fromRep[0][0].warehouse_id;
  const toWarehouseId = toRep[0][0].warehouse_id;

  const transferItems = await conn.query(
    'SELECT item_id, qty FROM rep_transfer_items WHERE rep_transfer_id=?',
    [transferId]
  );

  for (const it of transferItems[0]) {
    const [[stockRow]] = await conn.query(
      'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
      [fromWarehouseId, it.item_id]
    );
    const available = stockRow ? Number(stockRow.qty) : 0;
    if (available < Number(it.qty)) {
      throw new Error(`رصيد المندوب المرسل غير كافٍ للصنف "${it.item_id}" عند التأكيد`);
    }
  }

  // نقل الكميات
  for (const it of transferItems[0]) {
    await stockModel.addQty(fromWarehouseId, it.item_id, -Number(it.qty), conn);
    await stockModel.addQtyUpsert(toWarehouseId, it.item_id, Number(it.qty), conn);
    await stockModel.insertMovement({
      warehouseId: fromWarehouseId, itemId: it.item_id, direction: 'out', qty: it.qty,
      type: 'rep_transfer_out', refTable: 'rep_transfers', refId: transferId,
    }, conn);
    await stockModel.insertMovement({
      warehouseId: toWarehouseId, itemId: it.item_id, direction: 'in', qty: it.qty,
      type: 'rep_transfer_in', refTable: 'rep_transfers', refId: transferId,
    }, conn);
  }

  await conn.query(
    `UPDATE rep_transfers SET status='completed', confirmed_by=?, confirmed_at=NOW() WHERE id=?`,
    [userId, transferId]
  );
  return { id: transferId, status: 'completed' };
}

/** إلغاء التحويل من قبل المندوب المرسل فقط */
async function cancel({ transferId, userId, reason }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');

  if (transfer.status !== 'pending') {
    throw new Error(`لا يمكن إلغاء التحويل في الحالة الحالية (${transfer.status})`);
  }

  // التحقق من أن المستخدم هو المندوب المرسل
  const [[repRow]] = await conn.query('SELECT id FROM reps WHERE user_id=?', [userId]);
  if (!repRow || Number(repRow.id) !== Number(transfer.from_rep_id)) {
    throw new Error('هذا التحويل ليس لك — فقط المندوب المرسل يمكنه إلغاؤه');
  }

  await conn.query(
    `UPDATE rep_transfers SET status='cancelled' WHERE id=?`,
    [transferId]
  );
  return { id: transferId, status: 'cancelled' };
}

/** جلب مخزون مندوب لعرض الكميات المتاحة في نموذج التحويل */
async function getRepStock(repId) {
  const [rows] = await db(null).query(
    `SELECT i.id AS item_id, i.name, i.sku, COALESCE(wcs.qty, 0) AS qty
     FROM items i
     LEFT JOIN warehouse_current_stock wcs ON wcs.item_id = i.id AND wcs.warehouse_id = (
       SELECT warehouse_id FROM reps WHERE id = ?
     )
     WHERE i.is_active = 1
     ORDER BY i.name`,
    [repId]
  );
  return { stock: rows };
}

/** قائمة المناديب النشطين لاختيار المندوب المستلم في تطبيق /app */
async function listActiveReps() {
  const [rows] = await db(null).query(
    `SELECT r.id, u.name AS name
     FROM reps r JOIN users u ON u.id = r.user_id
     WHERE r.is_active = 1 AND u.is_active = 1
     ORDER BY u.name`
  );
  return rows;
}

/** البحث عن تحويل بمعرّف الطلب (idempotency) */
async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, transfer_no, status FROM rep_transfers WHERE client_uuid=? LIMIT 1', [clientUuid]
  );
  return rows[0] || null;
}

module.exports = {
  create,
  findById,
  list,
  confirm,
  cancel,

  getRepStock,
  listActiveReps,
  findByClientUuid,
};
