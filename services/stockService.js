const money = require('./money');
const stockModel = require('../models/stockModel');

const QTY_EPSILON = 0.00005;

/**
 * تسجيل حركة مخزون في مكان واحد: الرصيد اللحظي + الـ Ledger.
 * لازم تتنادى جوه transaction.
 *
 * @param {object} conn اتصال قاعدة البيانات
 * @param {object} move { warehouseId, itemId, direction:'in'|'out', qty, type, refTable, refId, date }
 */
async function applyMove(conn, move) {
  const { warehouseId, itemId, direction, qty, type, refTable, refId } = move;
  const date = move.date || new Date();
  const amount = Number(qty);

  if (!warehouseId || !itemId) throw new Error('حركة المخزون ناقصة البيانات');
  if (direction !== 'in' && direction !== 'out') throw new Error('اتجاه حركة المخزون غير صحيح');
  if (!(amount > 0)) return null;

  await stockModel.ensureRow(warehouseId, itemId, conn);
  const current = await stockModel.lockQty(warehouseId, itemId, conn);

  if (direction === 'out' && current + QTY_EPSILON < amount) {
    throw new Error(`الرصيد غير كافٍ للصنف رقم ${itemId} (المتاح ${current} والمطلوب ${amount})`);
  }

  await stockModel.addQty(warehouseId, itemId, direction === 'in' ? amount : -amount, conn);
  await stockModel.insertMovement(
    { warehouseId, itemId, direction, qty: amount, type, refTable, refId, date },
    conn
  );

  return direction === 'in' ? current + amount : current - amount;
}

/** تحويل بين مخزنين: خروج من المصدر ودخول للهدف في نفس اللحظة */
async function transfer(conn, { fromWarehouseId, toWarehouseId, itemId, qty, type, refTable, refId, date }) {
  if (fromWarehouseId === toWarehouseId) throw new Error('مينفعش التحويل لنفس المخزن');
  await applyMove(conn, {
    warehouseId: fromWarehouseId, itemId, direction: 'out', qty,
    type: type || 'transfer_out', refTable, refId, date
  });
  await applyMove(conn, {
    warehouseId: toWarehouseId, itemId, direction: 'in', qty,
    type: (type === 'transfer_out' || !type) ? 'transfer_in' : type + '_in', refTable, refId, date
  });
}

/**
 * إضافة بضاعة للمخزن من غير فحص رصيد (إذن إضافة / توريد).
 * نفس سلوك الـ SQL الأصلي: upsert مباشر + حركة 'in'.
 */
async function addIn(conn, { warehouseId, itemId, qty, type, refTable, refId, date }) {
  const amount = Number(qty);
  if (!(amount > 0)) return;

  await stockModel.addQtyUpsert(warehouseId, itemId, amount, conn);
  await stockModel.insertMovement(
    { warehouseId, itemId, direction: 'in', qty: amount, type, refTable, refId, date },
    conn
  );
}

/**
 * خصم بضاعة من المخزن من غير فحص رصيد (مرتجعات مخزنية).
 * نفس سلوك الـ SQL الأصلي — ملاحظة: بيسمح برصيد سالب.
 */
async function takeOutUnchecked(conn, { warehouseId, itemId, qty, type, refTable, refId, date }) {
  const amount = Number(qty);
  if (!(amount > 0)) return;

  await stockModel.ensureRow(warehouseId, itemId, conn);
  await stockModel.addQty(warehouseId, itemId, -amount, conn);
  await stockModel.insertMovement(
    { warehouseId, itemId, direction: 'out', qty: amount, type, refTable, refId, date },
    conn
  );
}

module.exports = { applyMove, transfer, addIn, takeOutUnchecked, money };
