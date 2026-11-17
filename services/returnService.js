/**
 * المرتجعات المخزنية: تسجيل المرتجع + خصم الكمية من المخزن.
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const returnVoucherModel = require('../models/returnVoucherModel');
const stock = require('./stockService');

/** خريطة نوع المرتجع → disposition ونوع الحركة (زي السلوك الأصلي) */
const RETURN_TYPES = {
  expired: { disposition: 'written_off', transactionType: 'return_expired' },
  quality: { disposition: 'written_off', transactionType: 'return_quality' },
  production_defect: { disposition: 'returned_to_supplier', transactionType: 'return_defect' },
};

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

async function nextVoucherNo(year, conn) {
  const last = await returnVoucherModel.lastVoucherNo(year, conn);
  const next = last ? parseInt(last.split('-').pop(), 10) + 1 : 1;
  return `RTN-${year}-${String(next).padStart(6, '0')}`;
}

async function create({ warehouseId, returnType, supplierId, notes, userId, lines }) {
  const type = RETURN_TYPES[returnType];
  if (!type) throw new Error('نوع المرتجع غير صحيح');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const year = new Date().getFullYear();
    const voucherNo = await nextVoucherNo(year, conn);

    const voucherId = await returnVoucherModel.insert(
      {
        voucherNo, warehouseId, returnType,
        disposition: type.disposition,
        supplierId: type.disposition === 'returned_to_supplier' ? supplierId : null,
        userId, notes,
      },
      conn
    );

    for (const line of lines) {
      if (!line.itemId || !line.qty) continue;

      await returnVoucherModel.insertItem(
        { voucherId, itemId: line.itemId, qty: line.qty },
        conn
      );

      await stock.takeOutUnchecked(conn, {
        warehouseId, itemId: line.itemId, qty: line.qty,
        type: type.transactionType, refTable: 'return_vouchers', refId: voucherId,
        date: new Date(),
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

function linesFromBody(body) {
  const ids = toArray(body.item_id);
  const qtys = toArray(body.qty);

  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || !qtys[i]) continue;
    lines.push({ itemId: ids[i], qty: qtys[i] });
  }
  return lines;
}

module.exports = { create, linesFromBody, RETURN_TYPES };
