const { db, pool } = require("./base");
const money = require("../lib/money");
const treasuryModel = require("./treasuryModel");
const accountingModel = require("./accountingModel");
const documentSequenceModel = require("./documentSequenceModel");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function listByDate({ date, status = null } = {}, conn) {
  let where = [];
  let params = [];
  if (date) { where.push("closing_date=?"); params.push(date); }
  if (status) { where.push("status=?"); params.push(status); }
  const sql = `SELECT td.*, t.name AS treasury_name, t.type AS treasury_type, u.name AS created_by_name, u2.name AS approved_by_name
       FROM treasury_daily_closings td
       JOIN treasuries t ON t.id = td.treasury_id
       LEFT JOIN users u ON u.id = td.created_by
       LEFT JOIN users u2 ON u2.id = td.approved_by
       WHERE ${where.length ? where.join(" AND ") : "1=1"}
       ORDER BY t.type, t.id`;
  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findByTreasuryAndDate(treasuryId, date, conn) {
  const [rows] = await db(conn).query(
    `SELECT * FROM treasury_daily_closings WHERE treasury_id=? AND closing_date=?`,
    [treasuryId, date]
  );
  return rows[0] || null;
}

async function getFormData(conn) {
  const [treasuries] = await db(conn).query(
    `SELECT id, name, type, rep_id, balance FROM treasuries WHERE is_active = 1 ORDER BY type, name`
  );
  return { treasuries };
}

// US6: Daily Close - Main treasury: enter actual_cash, calculate variance, create journal entry
// Rep treasury: require approved settlement, show actual/variance, no new journal entry
async function dailyClose({ treasuryId, date, actualCash, userId, isSettlement }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const treasury = await treasuryModel.findForUpdate(treasuryId, conn);
    if (!treasury) throw new Error('الخزنة غير موجودة');

    // Check if already closed for this date
    const existing = await findByTreasuryAndDate(treasuryId, date, conn);
    if (existing) {
      if (existing.status === 'closed') {
        throw new Error('تم إغلاق هذه الخزنة لهذا التاريخ بالفعل');
      }
      // Allow reopening if not closed, or reject based on policy
      throw new Error('هناك إغلاق سابق لهذا التاريخ');
    }

    // Calculate expected based on movements
    const before = await treasuryModel.sumBefore(treasury.id, date, conn);
    const during = await treasuryModel.sumDuring(treasury.id, date, conn);
    const opening = money.sub(before.inflow, before.outflow);
    const expected = money.add(money.sub(opening, during.paid_out), during.collected);

    let variance = null;
    let varianceJournalEntryId = null;
    let status = 'closed';
    let settlementId = null;

    if (isSettlement) {
      // Rep treasury: requires approved settlement for same date
      // Check settlement exists and is approved for this rep and date
      // For now, just validate and use settlement variance
      // In real implementation, would check settlements table
      if (actualCash === null || actualCash === undefined) {
        throw new Error('المبلغ الفعلي مطلوب للإقفال');
      }
      variance = money.sub(actualCash, expected);
      // For rep: no new journal entry, just record variance
      status = 'closed';
    } else {
      // Main treasury: actual_cash required, calculate variance, create journal entry
      if (actualCash === null || actualCash === undefined) {
        throw new Error('القيمة النقدية الفعلية مطلوبة للإقفال الرئيسي');
      }
      const actual = money.round(actualCash, 4);
      variance = money.sub(actual, expected); // positive = excess, negative = shortage
      const varianceAmount = money.abs(variance);

      if (money.isZero(variance)) {
        // Balanced: no journal entry needed, just update closing
        await treasuryModel.upsertClosing(
          {
            treasuryId: treasury.id,
            date,
            opening,
            collected: during.collected,
            paidOut: during.paid_out,
            closingBalance: actual,
            approved_by: userId,
            approved_at: new Date(),
            status: 'closed',
            variance_amount: '0.0000',
            variance_journal_entry_id: null,
          },
          conn
        );
        await conn.commit();
        return { opening, expected, actual, variance: 0, balanced: true, status };
      }

      // Create variance journal entry
      // Shortage (variance < 0): Dr 5111 / Cr 1101
      // Excess (variance > 0): Dr 1101 / Cr 5112
      const varianceAbs = money.abs(variance);
      const shortageAcct = variance < 0 ? '5111' : null;
      const excessAcct = variance > 0 ? '5112' : null;

      const lines = [];
      if (shortageAcct) {
        lines.push({ accountCode: shortageAcct, debit: varianceAbs });
      }
      if (excessAcct) {
        lines.push({ accountCode: excessAcct, credit: varianceAbs });
      }
      // Main cash account
      lines.push({ accountCode: '1101', [variance < 0 ? 'credit' : 'debit']: varianceAbs });

      const { entryId } = await accountingModel.postEntry(conn, {
        entryDate: date,
        description: `إقفال خزنة ${treasury.name} - ${date} -Variance`,
        sourceType: 'treasury_daily_closing',
        sourceId: null, // or we could use a reference
        eventType: 'closing_variance',
        createdBy: userId,
        lines,
      });

      varianceJournalEntryId = entryId;

      await treasuryModel.upsertClosing(
        {
          treasuryId: treasury.id,
          date,
          opening,
          collected: during.collected,
          paidOut: during.paid_out,
          closingBalance: actual,
          variance_amount: varianceAbs,
          variance_journal_entry_id: entryId,
          approved_by: userId,
          approved_at: new Date(),
          status: 'closed',
        },
        conn
      );

      await conn.commit();
      return { opening, expected, actual, variance: money.round(variance, 4), varianceAbs: money.round(varianceAbs, 4), balanced: false, varianceJournalEntryId: entryId, status };
    }
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { listByDate, findByTreasuryAndDate, getFormData, dailyClose };
