/**
 * الخزائن وحركاتها وإقفالها اليومي.
 * الكتابة على الرصيد لازم تكون جوه transaction.
 */
const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');

const LIST_SQL = `SELECT t.*, u.name AS rep_name FROM treasuries t
  LEFT JOIN reps r ON r.id=t.rep_id LEFT JOIN users u ON u.id=r.user_id`;

async function list({ repId = null, repIds = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE t.rep_id=? ORDER BY t.type, t.id`, [repId]
    );
    return rows;
  }
  if (Array.isArray(repIds)) {
    if (!repIds.length) return [];
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE t.rep_id IN (?) ORDER BY t.type, t.id`, [repIds]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY t.type, t.id`);
  return rows;
}

async function findWithRep(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE t.id=?`, [id]);
  return rows[0] || null;
}

async function transactions(treasuryId, conn) {
  const [rows] = await db(conn).query(
    `SELECT 
       tt.*,
       ft.name AS from_name,
       tow.name AS to_name,
       u.name AS created_by_name,
       CASE 
         WHEN tt.transaction_type = 'collection' AND tt.reference_table = 'invoices' 
         THEN inv.invoice_no 
       END AS invoice_no,
       CASE 
         WHEN tt.transaction_type = 'collection' AND tt.reference_table = 'invoices' 
         THEN c.name 
       END AS customer_name,
       CASE 
         WHEN tt.transaction_type = 'collection' AND tt.reference_table = 'invoices' 
         THEN c.balance 
       END AS customer_balance
     FROM treasury_transactions tt
     LEFT JOIN treasuries ft ON ft.id = tt.from_treasury_id
     LEFT JOIN treasuries tow ON tow.id = tt.to_treasury_id
     LEFT JOIN users u ON u.id = tt.created_by
     LEFT JOIN invoices inv ON inv.id = tt.reference_id AND tt.reference_table = 'invoices'
     LEFT JOIN customers c ON c.id = inv.customer_id
     WHERE tt.from_treasury_id = ? OR tt.to_treasury_id = ?
     ORDER BY tt.id DESC LIMIT 200`,
    [treasuryId, treasuryId]
  );
  return rows;
}

async function closings(treasuryId, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM treasury_daily_closings WHERE treasury_id=? ORDER BY closing_date DESC LIMIT 60',
    [treasuryId]
  );
  return rows;
}

/** رصيد الخزنة المحاسبي من القيود المرحّلة: 1109 لخزائن المناديب، و1101 للخزنة الرئيسية */
async function ledgerBalance(treasury, conn) {
  const isMain = treasury.type === 'main';
  const sql = isMain
    ? `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         JOIN accounts a ON a.id = jl.account_id
        WHERE a.code = '1101' AND je.status IN ('posted', 'reversed')`
    : `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         JOIN accounts a ON a.id = jl.account_id
        WHERE a.code = '1109' AND jl.party_type = 'rep_treasury'
          AND jl.party_id = ? AND je.status IN ('posted', 'reversed')`;
  const [[row]] = await db(conn).query(sql, isMain ? [] : [treasury.id]);
  return row.balance;
}

async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM treasuries WHERE id=? FOR UPDATE', [id]);
  return rows[0] || null;
}

/** رصيد الخزنة مع قفل الصف */
async function lockBalance(id, conn) {
  const [rows] = await db(conn).query('SELECT balance FROM treasuries WHERE id=? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function exists(id, conn) {
  const [rows] = await db(conn).query('SELECT id FROM treasuries WHERE id=? FOR UPDATE', [id]);
  return Boolean(rows[0]);
}

async function adjustBalance(id, delta, conn) {
  await db(conn).query('UPDATE treasuries SET balance = balance + ? WHERE id=?', [delta, id]);
}

async function insertTransaction(tx, conn) {
  const {
    fromTreasuryId = null, toTreasuryId = null, amount, type,
    refTable = null, refId = null, description = null, createdBy = null,
  } = tx;
  const date = tx.date || new Date();

  await db(conn).query(
    `INSERT INTO treasury_transactions
       (from_treasury_id, to_treasury_id, amount, transaction_type, reference_table, reference_id, transaction_date, description, created_by)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [fromTreasuryId, toTreasuryId, amount, type, refTable, refId, date, description, createdBy]
  );
}

async function sumBefore(treasuryId, date, conn) {
  const [[row]] = await db(conn).query(
    `SELECT
       COALESCE((SELECT SUM(amount) FROM treasury_transactions WHERE to_treasury_id=? AND transaction_date < ?),0) AS inflow,
       COALESCE((SELECT SUM(amount) FROM treasury_transactions WHERE from_treasury_id=? AND transaction_date < ?),0) AS outflow`,
    [treasuryId, date, treasuryId, date]
  );
  return row;
}

async function sumDuring(treasuryId, date, conn) {
  const [[row]] = await db(conn).query(
    `SELECT
       COALESCE((SELECT SUM(amount) FROM treasury_transactions WHERE to_treasury_id=? AND transaction_date = ?),0) AS collected,
       COALESCE((SELECT SUM(amount) FROM treasury_transactions WHERE from_treasury_id=? AND transaction_date = ?),0) AS paid_out`,
    [treasuryId, date, treasuryId, date]
  );
  return row;
}

async function upsertClosing(closing, conn) {
  const { treasuryId, date, opening, collected, paidOut, closingBalance, userId } = closing;
  await db(conn).query(
    `INSERT INTO treasury_daily_closings
       (treasury_id, closing_date, opening_balance, total_collected, total_paid_out, closing_balance, closed_by)
     VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE
       opening_balance=VALUES(opening_balance), total_collected=VALUES(total_collected),
       total_paid_out=VALUES(total_paid_out), closing_balance=VALUES(closing_balance),
       closed_by=VALUES(closed_by), closed_at=NOW(), status='closed'`,
    [treasuryId, date, opening, collected, paidOut, closingBalance, userId]
  );
}

/** الخزنة الرئيسية (لازم تكون موجودة) */
async function findMain(conn) {
  const [rows] = await db(conn).query("SELECT * FROM treasuries WHERE type='main' ORDER BY id LIMIT 1");
  return rows[0] || null;
}

async function findRepTreasury(repId, conn) {
  const [rows] = await db(conn).query('SELECT * FROM treasuries WHERE rep_id=?', [repId]);
  return rows[0] || null;
}

/** خزنة المندوب مع قفل الصف (للتوريد النقدي) */
async function findRepTreasuryForUpdate(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT t.id AS treasury_id, t.balance
     FROM reps r JOIN treasuries t ON t.rep_id=r.id
     WHERE r.id=? FOR UPDATE`,
    [repId]
  );
  return rows[0] || null;
}

/** بيانات شاشة "توريد نقدية" للمندوب */
async function findRemittanceForm(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT t.id AS treasury_id, t.balance, ft.id AS main_treasury_id, ft.name AS main_treasury_name
     FROM reps r
     JOIN treasuries t ON t.rep_id=r.id
     JOIN treasuries ft ON ft.type='main'
     WHERE r.id=? LIMIT 1`,
    [repId]
  );
  return rows[0] || null;
}

module.exports = {
  list, findWithRep, transactions, closings, ledgerBalance, findForUpdate, lockBalance, exists,
  adjustBalance, insertTransaction, sumBefore, sumDuring, upsertClosing,
  findMain, findRepTreasury, findRepTreasuryForUpdate, findRemittanceForm,

  /**
   * تسجيل حركة خزنة: تحديث رصيد المصدر والهدف + الـ Ledger.
   * لازم تتنادى جوه transaction.
   *
   * @param {object} conn
   * @param {object} tx {
   *   fromTreasuryId, toTreasuryId, amount, type, refTable, refId, date, description, createdBy
   * }
   */
  async applyTransaction(conn, tx) {
    const { fromTreasuryId = null, toTreasuryId = null, amount, type } = tx;

    if (!fromTreasuryId && !toTreasuryId) throw new Error('حركة الخزنة لازم يكون لها مصدر أو هدف');
    if (!money.gt(amount, 0)) throw new Error('مبلغ حركة الخزنة لازم يكون أكبر من صفر');

    if (fromTreasuryId) {
      const row = await lockBalance(fromTreasuryId, conn);
      if (!row) throw new Error('الخزنة المصدر غير موجودة');
      if (money.lt(row.balance, amount)) {
        throw new Error(`رصيد الخزنة غير كافٍ (المتاح ${money.round(row.balance, 2)} والمطلوب ${money.round(amount, 2)})`);
      }
      await adjustBalance(fromTreasuryId, money.neg(money.round(amount, 4)), conn);
    }

    if (toTreasuryId) {
      const found = await exists(toTreasuryId, conn);
      if (!found) throw new Error('الخزنة الهدف غير موجودة');
      await adjustBalance(toTreasuryId, money.round(amount, 4), conn);
    }

    await insertTransaction(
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
  },

  /**
   * الإقفال اليومي للخزنة: افتتاحي + محصّل − مدفوع = ختامي.
   * كل الحسابات بتم بأرقام صحيحة (money) مش float.
   */
  async closeDaily({ treasuryId, date, userId }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const treasury = await findForUpdate(treasuryId, conn);
      if (!treasury) throw new Error('الخزنة غير موجودة');

      const before = await sumBefore(treasury.id, date, conn);
      const during = await sumDuring(treasury.id, date, conn);

      const opening = money.sub(before.inflow, before.outflow);
      const closing = money.add(money.sub(opening, during.paid_out), during.collected);

      await upsertClosing(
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
  },
};
