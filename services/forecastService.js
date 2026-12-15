/**
 * الفوركاست: اقتراح المندوب، ثم اعتماد المدير اللي بيولّد إذن صرف draft.
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const forecastModel = require('../models/forecastModel');
const issueVoucherModel = require('../models/issueVoucherModel');
const { nextNumber } = require('./numbering');
const { getMainWarehouse } = require('./repAssets');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** تاريخ فعلي بصيغة YYYY-MM-DD — Date.parse لوحده بيقبل أيام مستحيلة مثل 2026-02-31 */
function isValidDate(value) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;

  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** ملخص الفاقد المترحّل كخريطة itemId -> كمية */
async function carriedMap(conn, repId) {
  const rows = await forecastModel.carriedShortfalls(repId, conn);
  const carried = {};
  rows.forEach((r) => { carried[r.item_id] = Number(r.shortfall); });
  return carried;
}

async function create({ repId, forecastDate, itemIds, proposedQtys }) {
  const ids = toArray(itemIds);
  const qtys = toArray(proposedQtys);

  if (!forecastDate) throw new Error('تاريخ الجولة مطلوب');
  if (!isValidDate(forecastDate)) throw new Error('تاريخ الجولة غير صحيح');
  if (!repId) throw new Error('اختر المندوب');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const rep = await forecastModel.findRepById(repId, conn);
    if (!rep) throw new Error('المندوب غير موجود');
    if (!rep.is_active) throw new Error('المندوب موقوف — لا يمكن إنشاء فوركاست له');

    // فوركاست واحد فقط لكل مندوب في اليوم — القفل بيمنع التكرار من طلبين متزامنين
    await forecastModel.lockRep(repId, conn);
    const sameDay = await forecastModel.findByRepAndDate(repId, forecastDate, conn);
    if (sameDay.length > 0) {
      throw new Error(
        `مسموح بفوركاست واحد فقط لكل مندوب في اليوم — في فوركاست بالفعل بتاريخ ${forecastDate} (#${sameDay[0].id})`
      );
    }

    const carried = await carriedMap(conn, repId);
    const forecastId = await forecastModel.insert({ repId, forecastDate }, conn);

    let inserted = 0;
    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const proposed = Number(qtys[i] || 0);
      const carriedQty = carried[ids[i]] || 0;
      if (proposed <= 0 && carriedQty <= 0) continue;

      await forecastModel.insertItem(
        { forecastId, itemId: ids[i], proposedQty: proposed, carriedQty },
        conn
      );
      inserted++;
    }

    // فوركاست فاضي كان بيعلّم فوركاستات سابقة كـ "مترحّلة" لنفسه ويضيّع الفاقد
    if (inserted === 0) throw new Error('لازم تدخل كمية متوقعة لصنف واحد على الأقل');

    await forecastModel.markCarried(repId, forecastId, conn);

    await conn.commit();
    return forecastId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** اعتماد الفوركاست → تحويله لإذن صرف draft من المخزن الرئيسي لمخزن المندوب */
async function approve({ forecastId, userId, itemIds, approvedQtys, allowedRepIds = null }) {
  const ids = toArray(itemIds);
  const qtys = toArray(approvedQtys);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const forecast = await forecastModel.findForUpdate(forecastId, conn, allowedRepIds);
    if (!forecast) throw new Error('الفوركاست غير موجود');
    if (forecast.status !== 'proposed') throw new Error('الفوركاست ده تمت معالجته بالفعل');

    const mainWarehouse = await getMainWarehouse(conn);

    const forecastItems = await forecastModel.items(forecastId, conn);
    const nameById = new Map(forecastItems.map((it) => [Number(it.item_id), it.name]));
    const availableStock = await forecastModel.stockMap(
      { itemIds: ids.filter(Boolean), warehouseId: mainWarehouse.id },
      conn
    );

    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const approved = Number(qtys[i] || 0);
      if (approved < 0) throw new Error('الكمية المعتمدة لا يمكن أن تكون سالبة');

      // كمية الصرف بتتحدد من الواقع في المخزن الرئيسي — مينفعش نصرف أكتر من المتاح
      const available = Number(availableStock[ids[i]] || 0);
      if (approved > available) {
        const itemName = nameById.get(Number(ids[i])) || ids[i];
        throw new Error(
          `الكمية المنصرفة أكبر من رصيد المخزن الرئيسي للصنف "${itemName}" — المتاح: ${available}`
        );
      }

      await forecastModel.updateApprovedQty(
        { forecastId, itemId: ids[i], approvedQty: approved },
        conn
      );
    }

    if ((await forecastModel.countApprovedPositive(forecastId, conn)) === 0) {
      throw new Error('لازم تعتمد كمية موجبة لصنف واحد على الأقل');
    }

    const voucherNo = await nextNumber(conn, 'ISS');
    const issueVoucherId = await issueVoucherModel.insertDraft(
      {
        voucherNo,
        warehouseId: mainWarehouse.id,
        toWarehouseId: forecast.rep_warehouse_id,
        repId: forecast.rep_id,
        forecastId: forecast.id,
      },
      conn
    );

    const approvedItems = await forecastModel.approvedItems(forecastId, conn);
    for (const it of approvedItems) {
      await issueVoucherModel.insertItem(
        { voucherId: issueVoucherId, itemId: it.item_id, qty: it.approved_qty },
        conn
      );
    }

    await forecastModel.markConverted({ id: forecastId, userId, issueVoucherId }, conn);

    await conn.commit();
    return { voucherNo, issueVoucherId };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function reject({ forecastId, userId, allowedRepIds = null }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const forecast = await forecastModel.findForUpdate(forecastId, conn, allowedRepIds);
    if (!forecast) throw new Error('الفوركاست غير موجود');
    if (forecast.status !== 'proposed') throw new Error('الفوركاست ده تمت معالجته بالفعل');
    await forecastModel.markRejected({ id: forecastId, userId }, conn);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * تعديل مسودة فوركاست (status = proposed فقط):
 * إضافة صنف، حذف صنف، أو تعديل الكمية المقترحة.
 * قائمة الأصناف المُرسلة هي الحالة النهائية — أي صنف مش فيها بيتحذف.
 */
async function update({ forecastId, itemIds, proposedQtys, allowedRepIds = null }) {
  const ids = toArray(itemIds);
  const qtys = toArray(proposedQtys);

  const desired = new Map();
  for (let i = 0; i < ids.length; i++) {
    const itemId = Number(ids[i]);
    if (!itemId) continue;
    if (desired.has(itemId)) throw new Error('الصنف مكرر في نفس الفوركاست');

    const qty = Number(qtys[i]);
    if (!Number.isFinite(qty) || qty < 0) throw new Error('الكمية المقترحة غير صالحة');
    desired.set(itemId, qty);
  }
  if (desired.size === 0) throw new Error('لازم يكون في صنف واحد على الأقل');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const forecast = await forecastModel.findForUpdate(forecastId, conn, allowedRepIds);
    if (!forecast) throw new Error('الفوركاست غير موجود');
    if (forecast.status !== 'proposed') {
      throw new Error('لا يمكن تعديل فوركاست بعد اعتماده أو رفضه');
    }

    const existing = await forecastModel.items(forecastId, conn);
    const existingByItem = new Map(existing.map((it) => [Number(it.item_id), it]));

    const validIds = new Set(
      (await forecastModel.existingItemIds([...desired.keys()], conn)).map(Number)
    );
    for (const itemId of desired.keys()) {
      if (!validIds.has(itemId)) throw new Error('صنف غير موجود');
    }

    for (const [itemId, qty] of desired) {
      const row = existingByItem.get(itemId);
      const carriedQty = row ? Number(row.carried_qty || 0) : 0;
      if (qty <= 0 && carriedQty <= 0) {
        throw new Error('الكمية المقترحة لازم تكون أكبر من صفر');
      }
    }

    const toDelete = existing
      .map((it) => Number(it.item_id))
      .filter((itemId) => !desired.has(itemId));
    await forecastModel.deleteItems({ forecastId, itemIds: toDelete }, conn);

    for (const [itemId, qty] of desired) {
      if (existingByItem.has(itemId)) {
        await forecastModel.updateProposedQty({ forecastId, itemId, proposedQty: qty }, conn);
      } else {
        // الصنف الجديد مالوش فاقد مترحّل — الترحيل بيحصل وقت إنشاء الفوركاست بس
        await forecastModel.insertItem(
          { forecastId, itemId, proposedQty: qty, carriedQty: 0 },
          conn
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { carriedMap, create, approve, reject, update };
