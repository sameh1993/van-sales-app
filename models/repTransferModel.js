/**
 * نموذج تحويل بين مندوبين بكود سري (U5).
 * تحويل أصناف من مخزن مندوب إلى مخزن مندوب آخر باستخدام كود سري 6 أرقام.
 * بدون أثر محاسبي (نقل عهدة/مخزون فقط).
 */
const { db } = require('./base');
const pool = require('../config/db');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const bcrypt = require('bcryptjs');
const documentSequenceModel = require('./documentSequenceModel');
const stockModel = require('./stockModel');

const SECRET_CODE_LENGTH = 6;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 10;

/** إنشاء كود سري عشوائي 6 أرقام */
function generateSecretCode() {
  let code = '';
  for (let i = 0; i < SECRET_CODE_LENGTH; i++) {
    code += String(Math.floor(Math.random() * 10));
  }
  return code;
}

/** تشفير الكود السري */
async function hashSecretCode(code) {
  return await bcrypt.hash(code, 10);
}

/** التحقق من الكود السري */
async function verifySecretCode(plain, hash) {
  return await bcrypt.compare(plain, hash);
}

/** إنشاء تحويل جديد مع كود سري */
async function create({ fromRepId, toRepId, items, userId, notes, clientUuid }, conn) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التحويل غير صالح');
  // التحقق من أن المندوبين مختلفين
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

  // التحقق من توفر المخزون لكل صنف في مخزن المندوب المرسل
  for (const it of items) {
    const [[stockRow]] = await conn.query(
      'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
      [fromRep.warehouse_id, it.itemId]
    );
    const available = stockRow ? Number(stockRow.qty) : 0;
    if (available < Number(it.qty)) {
      throw new Error(`رصيد غير كافٍ للصنف "${it.itemId}" في مخزن المندوب المرسل`);
    }
  }

  // إنشاء الكود السري
  const secretCode = generateSecretCode();
  const secretCodeHash = await hashSecretCode(secretCode);

  // رقم التحويل وصالحية الكود (24 ساعة)
  const transferNo = await documentSequenceModel.nextNumber(conn, 'REPTR');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const [result] = await conn.query(
    `INSERT INTO rep_transfers
      (transfer_no, from_rep_id, to_rep_id, from_warehouse_id, to_warehouse_id,
       code_hash, secret_code_plain, client_uuid,
       status, created_by, notes, created_at, expires_at)
     VALUES (?,?,?,?,?,?,?,?,'pending',?,?,NOW(),?)`,
    [transferNo, fromRepId, toRepId, fromRep.warehouse_id, toRep.warehouse_id,
     secretCodeHash, secretCode, clientUuid || null, userId, notes || null, expiresAt]
  );
  const transferId = result.insertId;

  // إضافة أصناف التحويل وحجز الكميات من مخزن المندوب المرسل
  for (const it of items) {
    await conn.query(
      'INSERT INTO rep_transfer_items (rep_transfer_id, item_id, qty) VALUES (?,?,?)',
      [transferId, it.itemId, it.qty]
    );
    // حجز الكمية: خصم من المخزن الحالي (ينتقل إلى حالة reserved/pending)
    await stockModel.addQty(fromRep.warehouse_id, it.itemId, -Number(it.qty), conn);
    await stockModel.insertMovement({
      warehouseId: fromRep.warehouse_id,
      itemId: it.itemId,
      direction: 'out',
      qty: it.qty,
      type: 'rep_transfer_reserve',
      refTable: 'rep_transfers',
      refId: transferId,
    }, conn);
  }

  await conn.commit();
  return {
    id: transferId,
    transferNo,
    secretCode, // يُعرض مرة واحدة فقط للمرسل
    fromRepId,
    toRepId,
    status: 'pending',
    expiresAt,
  };
}

/** جلب تفاصيل التحويل مع أصنافه */
async function findById(id, conn) {
  const [rows] = await conn.query(
    `SELECT rt.*, ufr.name AS from_rep_name, utr.name AS to_rep_name,
            uc.name AS created_by_name, ucomp.name AS completed_by_name, ucancel.name AS cancelled_by_name
     FROM rep_transfers rt
     JOIN reps rfr ON rfr.id = rt.from_rep_id JOIN users ufr ON ufr.id = rfr.user_id
     JOIN reps rtr ON rtr.id = rt.to_rep_id JOIN users utr ON utr.id = rtr.user_id
     LEFT JOIN users uc ON uc.id = rt.created_by
     LEFT JOIN users ucomp ON ucomp.id = rt.completed_by
     LEFT JOIN users ucancel ON ucancel.id = rt.cancelled_by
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
           uc.name AS created_by_name
    FROM rep_transfers rt
    JOIN reps rfr ON rfr.id = rt.from_rep_id JOIN users ufr ON ufr.id = rfr.user_id
    JOIN reps rtr ON rtr.id = rt.to_rep_id JOIN users utr ON utr.id = rtr.user_id
    LEFT JOIN users uc ON uc.id = rt.created_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rt.created_at DESC
    LIMIT ?
  `;
  params.push(Math.min(Math.max(Number(limit) || 50, 1), 200));
  const [rows] = await conn.query(sql, params);
  return rows;
}

/** تأكيد التحويل بالمفتاح السري */
async function confirm({ transferId, secretCode, userId }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');

  // فتح القفل تلقائياً بعد انتهاء مدة الحظر (10 دقائق) دون إلغاء التحويل
  if (transfer.status === 'locked') {
    const [unlocked] = await conn.query(
      `UPDATE rep_transfers SET status='pending', code_attempts=0, code_locked_until=NULL
       WHERE id=? AND status='locked' AND code_locked_until IS NOT NULL AND code_locked_until <= NOW()`,
      [transferId]
    );
    if (unlocked.affectedRows) {
      transfer.status = 'pending';
      transfer.code_attempts = 0;
      transfer.code_locked_until = null;
    }
  }

  // التحقق من القفل
  if (transfer.status === 'locked') {
    const remaining = transfer.code_locked_until
      ? Math.max(1, Math.ceil((new Date(transfer.code_locked_until).getTime() - Date.now()) / 60000))
      : LOCK_DURATION_MINUTES;
    throw new Error(`الإدخال مقفل مؤقتاً بسبب محاولات خاطئة متكررة — حاول بعد ${remaining} دقيقة`);
  }
  if (transfer.status !== 'pending') {
    throw new Error(`التحويل ليس في حالة انتظار (الحالة الحالية: ${transfer.status})`);
  }

  // التحقق من الكود السري (العمود في الجدول هو code_hash)
  const valid = await verifySecretCode(secretCode, transfer.code_hash);
  if (!valid) {
    // زيادة عدد المحاولات الخاطئة وإغلاق بعد 5 محاولات
    const newAttempts = Number(transfer.code_attempts || 0) + 1;
    const updateSql = newAttempts >= MAX_FAILED_ATTEMPTS
      ? `UPDATE rep_transfers SET status='locked', code_attempts=?, code_locked_until=DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id=?`
      : `UPDATE rep_transfers SET code_attempts=? WHERE id=?`;
    const params = newAttempts >= MAX_FAILED_ATTEMPTS
      ? [newAttempts, LOCK_DURATION_MINUTES, transferId]
      : [newAttempts, transferId];
    await conn.query(updateSql, params);
    throw new Error(`كود سري خاطئ (محاولة ${newAttempts} من ${MAX_FAILED_ATTEMPTS})`);
  }

  // تأكيد التحويل: نقل الكميات من مخزن المرسل إلى مخزن المستقبل
  const [fromRep] = await conn.query('SELECT warehouse_id FROM reps WHERE id=?', [transfer.from_rep_id]);
  const [toRep] = await conn.query('SELECT warehouse_id FROM reps WHERE id=?', [transfer.to_rep_id]);

  for (const it of transfer.items) {
    // إضافة الكمية لمخزن المندوب المستقبل
    await stockModel.addQty(toRep[0].warehouse_id, it.item_id, Number(it.qty), conn);
    await stockModel.insertMovement({
      warehouseId: toRep[0].warehouse_id,
      itemId: it.item_id,
      direction: 'in',
      qty: it.qty,
      type: 'rep_transfer_confirm',
      refTable: 'rep_transfers',
      refId: transferId,
    }, conn);
  }

  await conn.query(
    `UPDATE rep_transfers SET status='confirmed', completed_by=?, completed_at=NOW() WHERE id=?`,
    [userId, transferId]
  );
  return { id: transferId, status: 'confirmed' };
}

/** رفض التحويل وإعادة الكميات لمخزن المرسل */
async function reject({ transferId, userId, reason }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');
  if (!reason || !String(reason).trim()) throw new Error('سبب الإلغاء مطلوب');
  if (transfer.status !== 'pending') {
    throw new Error(`لا يمكن رفض التحويل في الحالة الحالية (${transfer.status})`);
  }

  // إعادة الكميات لمخزن المندوب المرسل
  const [fromRep] = await conn.query('SELECT warehouse_id FROM reps WHERE id=?', [transfer.from_rep_id]);
  for (const it of transfer.items) {
    await stockModel.addQty(fromRep[0].warehouse_id, it.item_id, Number(it.qty), conn);
    await stockModel.insertMovement({
      warehouseId: fromRep[0].warehouse_id,
      itemId: it.item_id,
      direction: 'in',
      qty: it.qty,
      type: 'rep_transfer_reject',
      refTable: 'rep_transfers',
      refId: transferId,
    }, conn);
  }

  await conn.query(
    `UPDATE rep_transfers SET status='rejected', cancelled_by=?, cancelled_at=NOW(), rejection_reason=? WHERE id=?`,
    [userId, reason || null, transferId]
  );
  return { id: transferId, status: 'rejected' };
}/** جلب مخزون مندوب لعرض الكميات المتاحة في نموذج التحويل */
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
  reject,

  getRepStock,
  listActiveReps,
  findByClientUuid,
  generateSecretCode,
  SECRET_CODE_LENGTH,
};
