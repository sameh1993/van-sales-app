/**
 * التحويل بين المخازن: إذن تحويل + خروج من المصدر ودخول للهدف.
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const transferVoucherModel = require('../models/transferVoucherModel');
const stock = require('./stockService');
const { nextNumber } = require('./numbering');
const accountingModel = require('../models/accountingModel');
const money = require('./money');
const itemModel = require('../models/itemModel');
const warehouseModel = require('../models/warehouseModel');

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
    let transferValue = '0.0000';

    for (const line of lines) {
      await transferVoucherModel.insertItem(
        { voucherId, itemId: line.itemId, qty: line.qty },
        conn
      );
      const item = await itemModel.accountingCost(line.itemId, conn);
      if (!item) throw new Error('الصنف غير موجود');
      transferValue = money.add(transferValue, money.mul(line.qty, item.unit_cost));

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

    if (money.gt(transferValue, '0')) {
      const warehouses = await warehouseModel.findTypes(fromWarehouseId, toWarehouseId, conn);
      if (!warehouses.fromType || !warehouses.toType) throw new Error('المخزن المصدر أو الهدف غير موجود');
      await accountingModel.postEntry(conn, {
        entryDate: new Date(),
        description: `تحويل مخزني ${voucherNo}`,
        sourceType: 'transfer_voucher',
        sourceId: voucherId,
        eventType: 'transfer',
        createdBy: userId,
        lines: [
          { accountCode: warehouses.toType === 'main' ? '1104' : '1105', debit: transferValue },
          { accountCode: warehouses.fromType === 'main' ? '1104' : '1105', credit: transferValue },
        ],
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
