/**
 * تسجيل حركة خزنة: تحديث رصيد المصدر والهدف + الـ Ledger.
 * لازم تتنادى جوه transaction.
 */
const pool = require('../config/db');
const money = require('./money');
const treasuryModel = require('../models/treasuryModel');

/**
 * @param {object} conn
 * @param {object} tx {
 *   fromTreasuryId, toTreasuryId, amount, type, refTable, refId, date, description, createdBy
 * }
 */
async function applyTransaction(conn, tx) {
  const { fromTreasuryId = null, toTreasuryId = null, amount, type } = tx;

  if (!fromTreasuryId && !toTreasuryId) throw new Error('حركة الخزنة لازم يكون لها مصدر أو هدف');
  if (!money.gt(amount, 0)) throw new Error('مبلغ حركة الخزنة لازم يكون أكبر من صفر');

  if (fromTreasuryId) {
    const row = await treasuryModel.lockBalance(fromTreasuryId, conn);
    if (!row) throw new Error('الخزنة المصدر غير موجودة');
    if (money.lt(row.balance, amount)) {
      throw new Error(`رصيد الخزنة غير كافٍ (المتاح ${money.round(row.balance, 2)} والمطلوب ${money.round(amount, 2)})`);
    }
    await treasuryModel.adjustBalance(fromTreasuryId, money.neg(money.round(amount, 4)), conn);
  }

  if (toTreasuryId) {
    const found = await treasuryModel.exists(toTreasuryId, conn);
    if (!found) throw new Error('الخزنة الهدف غير موجودة');
    await treasuryModel.adjustBalance(toTreasuryId, money.round(amount, 4), conn);
  }

  await treasuryModel.insertTransaction(
    {
      fromTreasuryId,
      toTreasuryId,
      amount: money.round(amount, 4),
      type,
      refTable: tx.refTable ?? null,
      refId: tx.refId ?? null,
      date: tx.date,
      description: tx.description ?? null,
      createdBy: tx.createdBy ?? null,
    },
    conn
  );
}

/**
 * الإقفال اليومي للخزنة: افتتاحي + محصّل − مدفوع = ختامي.
 * كل الحسابات بتم بأرقام صحيحة (money) مش float.
 */
async function closeDaily({ treasuryId, date, userId }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const treasury = await treasuryModel.findForUpdate(treasuryId, conn);
    if (!treasury) throw new Error('الخزنة غير موجودة');

    const before = await treasuryModel.sumBefore(treasury.id, date, conn);
    const during = await treasuryModel.sumDuring(treasury.id, date, conn);

    const opening = money.sub(before.inflow, before.outflow);
    const closing = money.add(money.sub(opening, during.paid_out), during.collected);

    await treasuryModel.upsertClosing(
      {
        treasuryId: treasury.id,
        date,
        opening,
        collected: during.collected,
        paidOut: during.paid_out,
        closingBalance: closing,
        userId,
      },
      conn
    );

    await conn.commit();
    return { opening, collected: during.collected, paidOut: during.paid_out, closing };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { applyTransaction, closeDaily };
