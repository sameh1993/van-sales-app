/**
 * التوريدات النقدية من خزنة المندوب للخزنة الرئيسية.
 */
const { db } = require('./base');

const LIST_SQL = `SELECT cr.*, u.name as rep_name, rcv.name AS received_name,
    ft.name AS from_treasury_name, tt.name AS to_treasury_name
  FROM cash_remittances cr
  JOIN reps r ON r.id=cr.rep_id
  JOIN users u ON u.id=r.user_id
  LEFT JOIN users rcv ON rcv.id=cr.received_by
  LEFT JOIN treasuries ft ON ft.id=cr.from_treasury_id
  LEFT JOIN treasuries tt ON tt.id=cr.to_treasury_id`;

async function list({ repId = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE cr.rep_id=? ORDER BY cr.id DESC`, [repId]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY cr.id DESC`);
  return rows;
}

async function insert(remittance, conn) {
  const {
    voucherNo, repId, fromTreasuryId, toTreasuryId,
    expectedAmount, remittedAmount, notes, createdBy,
  } = remittance;

  const [result] = await db(conn).query(
    `INSERT INTO cash_remittances
       (voucher_no, rep_id, from_treasury_id, to_treasury_id, remittance_date,
        expected_amount, remitted_amount, status, notes, created_by)
     VALUES (?,?,?,?,CURDATE(),?,?,'pending',?,?)`,
    [voucherNo, repId, fromTreasuryId, toTreasuryId, expectedAmount, remittedAmount, notes || null, createdBy]
  );
  return result.insertId;
}

/** إذن التوريد مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM cash_remittances WHERE id=? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function markConfirmed(id, { userId, status }, conn) {
  await db(conn).query(
    `UPDATE cash_remittances
     SET received_by=?, confirmed_by=?, confirmed_at=NOW(), status=?
     WHERE id=?`,
    [userId, userId, status, id]
  );
}

module.exports = { list, insert, findForUpdate, markConfirmed };
