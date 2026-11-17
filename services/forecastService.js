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

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const carried = await carriedMap(conn, repId);
    const forecastId = await forecastModel.insert({ repId, forecastDate }, conn);

    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const proposed = Number(qtys[i] || 0);
      const carriedQty = carried[ids[i]] || 0;
      if (proposed <= 0 && carriedQty <= 0) continue;

      await forecastModel.insertItem(
        { forecastId, itemId: ids[i], proposedQty: proposed, carriedQty },
        conn
      );
    }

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
async function approve({ forecastId, userId, itemIds, approvedQtys }) {
  const ids = toArray(itemIds);
  const qtys = toArray(approvedQtys);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const forecast = await forecastModel.findForUpdate(forecastId, conn);
    if (!forecast) throw new Error('الفوركاست غير موجود');
    if (forecast.status !== 'proposed') throw new Error('الفوركاست ده تمت معالجته بالفعل');

    const mainWarehouse = await getMainWarehouse(conn);

    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const approved = Number(qtys[i] || 0);
      if (approved < 0) throw new Error('الكمية المعتمدة لا يمكن أن تكون سالبة');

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

async function reject({ forecastId, userId }) {
  await forecastModel.markRejected({ id: forecastId, userId });
}

module.exports = { carriedMap, create, approve, reject };
