/**
 * التحويل بين المخازن: إذن تحويل + خروج من المصدر ودخول للهدف.
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const transferVoucherModel = require('../models/transferVoucherModel');
const stock = require('./stockService');
const { nextNumber } = require('./numbering');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** يجمع سطور التحويل من الـ body ويستبعد الكميات غير الموجبة */
function linesFromBody(body) {
  const ids = toArray(body.item_id);
  const qtys = toArray(body.qty);

  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || !(Number(qtys[i]) > 0)) continue;
    lines.push({ itemId: ids[i], qty: Number(qtys[i]) });
  }
  return lines;
}

async function create({ fromWarehouseId, toWarehouseId, userId, lines }) {
  if (!fromWarehouseId || !toWarehouseId) throw new Error('اختر المخزن المصدر والهدف');
  if (String(fromWarehouseId) === String(toWarehouseId)) {
    throw new Error('مينفعش التحويل لنفس المخزن');
  }
  if (!lines.length) throw new Error('أضف صنف واحد على الأقل بكمية موجبة');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const voucherNo = await nextNumber(conn, 'TRF');
    const voucherId = await transferVoucherModel.insert(
      { voucherNo, fromWarehouseId, toWarehouseId, userId },
      conn
    );

    for (const line of lines) {
      await transferVoucherModel.insertItem(
        { voucherId, itemId: line.itemId, qty: line.qty },
        conn
      );

      await stock.transfer(conn, {
        fromWarehouseId,
        toWarehouseId,
        itemId: line.itemId,
        qty: line.qty,
        type: 'transfer_out',
        refTable: 'transfer_vouchers',
        refId: voucherId,
      });
    }

    await conn.commit();
    return voucherNo;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { create, linesFromBody };
