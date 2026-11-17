/**
 * التوريد النقدي من المندوب للخزنة الرئيسية + تأكيد المحاسب.
 */
const pool = require('../config/db');
const cashRemittanceModel = require('../models/cashRemittanceModel');
const treasuryModel = require('../models/treasuryModel');
const treasury = require('./treasuryService');
const money = require('./money');
const { nextNumber } = require('./numbering');
const { getMainTreasury } = require('./repAssets');

/** بيانات شاشة "توريد نقدية" للمندوب */
async function formData(repId) {
  return treasuryModel.findRemittanceForm(repId);
}

async function create({ repId, userId, amount, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const rep = await treasuryModel.findRepTreasuryForUpdate(repId, conn);
    if (!rep) throw new Error('خزنة المندوب غير موجودة');
    if (!money.gt(amount, 0)) throw new Error('مبلغ التوريد لازم يكون أكبر من صفر');
    if (money.gt(amount, rep.balance)) {
      throw new Error(`مبلغ التوريد أكبر من رصيد خزنتك (${money.round(rep.balance, 2)})`);
    }

    const main = await getMainTreasury(conn);
    const voucherNo = await nextNumber(conn, 'CR');

    const remittanceId = await cashRemittanceModel.insert(
      {
        voucherNo,
        repId,
        fromTreasuryId: rep.treasury_id,
        toTreasuryId: main.id,
        expectedAmount: rep.balance,
        remittedAmount: amount,
        notes,
        createdBy: userId,
      },
      conn
    );

    await treasury.applyTransaction(conn, {
      fromTreasuryId: rep.treasury_id,
      toTreasuryId: main.id,
      amount,
      type: 'remittance',
      refTable: 'cash_remittances',
      refId: remittanceId,
      description: `توريد نقدية ${voucherNo}`,
      createdBy: userId,
    });

    await conn.commit();
    return voucherNo;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** المحاسب يؤكد استلام النقدية (مايأكدش إذن هو أنشأه) */
async function confirm({ id, userId }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const cr = await cashRemittanceModel.findForUpdate(id, conn);
    if (!cr) throw new Error('إذن التوريد غير موجود');
    if (cr.status !== 'pending') throw new Error('الإذن ده اتأكد بالفعل');
    if (cr.created_by === userId) throw new Error('المحاسب اللي أنشأ الإذن مايأكدوش بنفسه');

    const status = money.isZero(cr.variance) ? 'matched' : 'partial';
    await cashRemittanceModel.markConfirmed(cr.id, { userId, status }, conn);

    await conn.commit();
    return status;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { formData, create, confirm };
