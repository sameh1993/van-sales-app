/**
 * الخزائن وحركاتها وإقفالها اليومي.
 * الكتابة على الرصيد لازم تكون جوه transaction.
 */
const { db } = require('./base');

const LIST_SQL = `SELECT t.*, u.name AS rep_name FROM treasuries t
  LEFT JOIN reps r ON r.id=t.rep_id LEFT JOIN users u ON u.id=r.user_id`;

async function list({ repId = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE t.rep_id=? ORDER BY t.type, t.id`, [repId]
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
    `SELECT tt.*, ft.name AS from_name, tow.name AS to_name, u.name AS created_by_name
     FROM treasury_transactions tt
     LEFT JOIN treasuries ft ON ft.id=tt.from_treasury_id
     LEFT JOIN treasuries tow ON tow.id=tt.to_treasury_id
     LEFT JOIN users u ON u.id=tt.created_by
     WHERE tt.from_treasury_id=? OR tt.to_treasury_id=?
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
  list, findWithRep, transactions, closings, findForUpdate, lockBalance, exists,
  adjustBalance, insertTransaction, sumBefore, sumDuring, upsertClosing,
  findMain, findRepTreasury, findRepTreasuryForUpdate, findRemittanceForm,
};
