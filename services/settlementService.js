/**
 * التسوية اليومية: جرد مخزن المندوب وخزنته.
 * فرق البضاعة يتسجل حركة مخزون، وفرق النقدية حركة خزنة — كله في transaction واحدة.
 */
const pool = require('../config/db');
const settlementModel = require('../models/settlementModel');
const warehouseModel = require('../models/warehouseModel');
const stock = require('./stockService');
const treasury = require('./treasuryService');
const money = require('./money');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

async function create({ repId, userId, actualCash, itemIds, actualQtys, notes }) {
  const ids = toArray(itemIds);
  const actQtys = toArray(actualQtys);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const rep = await settlementModel.repForUpdate(repId, conn);
    if (!rep) throw new Error('بيانات المندوب غير موجودة');
    if (!rep.treasury_id) throw new Error('خزنة المندوب غير موجودة');

    const systemCash = rep.balance || '0.0000';
    const countedCash = money.round(actualCash || '0', 4);
    if (money.lt(countedCash, 0)) throw new Error('النقدية الفعلية لا يمكن أن تكون سالبة');

    const cashVariance = money.sub(countedCash, systemCash);
    const settlementId = await settlementModel.insert(
      {
        repId,
        warehouseId: rep.warehouse_id,
        treasuryId: rep.treasury_id,
        systemCash,
        countedCash,
        cashVariance,
        userId,
        notes,
      },
      conn
    );

    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const actual = Number(actQtys[i]);
      if (Number.isNaN(actual) || actual < 0) throw new Error('الكمية الفعلية غير صحيحة');

      const row = await warehouseModel.stockForUpdate(rep.warehouse_id, ids[i], conn);
      const expected = row ? Number(row.qty) : 0;
      const variance = actual - expected;

      await settlementModel.insertItem(
        { settlementId, itemId: ids[i], expectedQty: expected, actualQty: actual },
        conn
      );

      if (variance !== 0) {
        await stock.applyMove(conn, {
          warehouseId: rep.warehouse_id,
          itemId: ids[i],
          direction: variance > 0 ? 'in' : 'out',
          qty: Math.abs(variance),
          type: 'settlement_adjustment',
          refTable: 'settlements',
          refId: settlementId,
        });
      }
    }

    // مطابقة الخزنة: العجز يخرج من خزنة المندوب، الزيادة تدخل
    if (!money.isZero(cashVariance)) {
      await treasury.applyTransaction(conn, {
        fromTreasuryId: money.lt(cashVariance, 0) ? rep.treasury_id : null,
        toTreasuryId: money.gt(cashVariance, 0) ? rep.treasury_id : null,
        amount: money.abs(cashVariance),
        type: 'settlement_variance',
        refTable: 'settlements',
        refId: settlementId,
        description: 'فرق جرد خزنة المندوب',
        createdBy: userId,
      });
    }

    await conn.commit();
    return settlementId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { create };
