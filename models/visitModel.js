/**
 * زيارات العملاء — كل زيارة بتربط الفاتورة والمرتجع اللي حصلوا فيها.
 */
const { db } = require('./base');

const LIST_SQL = `SELECT v.*, c.name AS customer_name, u.name AS rep_name,
    (SELECT COUNT(*) FROM invoices inv WHERE inv.visit_id = v.id AND inv.status = 'active') AS invoice_count,
    (SELECT COUNT(*) FROM invoice_returns ir WHERE ir.visit_id = v.id AND ir.status = 'active') AS return_count
  FROM visits v
  JOIN customers c ON c.id = v.customer_id
  JOIN reps r ON r.id = v.rep_id
  JOIN users u ON u.id = r.user_id`;

async function list({ repId = null, status = null } = {}, conn) {
  const where = [];
  const params = [];

  if (repId) { where.push('v.rep_id = ?'); params.push(repId); }
  if (status) { where.push('v.status = ?'); params.push(status); }

  const sql = LIST_SQL
    + (where.length ? ' WHERE ' + where.join(' AND ') : '')
    + ' ORDER BY v.id DESC';

  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(
    `${LIST_SQL} WHERE v.id = ?`, [id]
  );
  return rows[0] || null;
}

/** الزيارة مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM visits WHERE id = ? FOR UPDATE', [id]
  );
  return rows[0] || null;
}

/** زيارة مفتوحة لنفس المندوب والعميل في نفس اليوم (لو موجودة) */
async function findOpenByRepCustomer(repId, customerId, visitDate, conn) {
  const [rows] = await db(conn).query(
    `SELECT * FROM visits
     WHERE rep_id = ? AND customer_id = ? AND visit_date = ? AND status = 'open'
     ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [repId, customerId, visitDate]
  );
  return rows[0] || null;
}

/** تاريخ اليوم من الدورة نفسها */
async function currentDate(conn) {
  const [rows] = await db(conn).query('SELECT CURDATE() AS d');
  return rows[0].d;
}

async function insert({ visitNo, repId, customerId, visitDate, notes, userId }, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO visits (visit_no, rep_id, customer_id, visit_date, status, notes, created_by)
     VALUES (?,?,?,?,'open',?,?)`,
    [visitNo, repId, customerId, visitDate, notes || null, userId || null]
  );
  return result.insertId;
}

async function markCompleted(id, conn) {
  await db(conn).query(
    "UPDATE visits SET status='completed', closed_at=NOW() WHERE id=? AND status='open'", [id]
  );
}

async function markCancelled(id, conn) {
  await db(conn).query(
    "UPDATE visits SET status='cancelled', closed_at=NOW() WHERE id=? AND status='open'", [id]
  );
}

/** فواتير الزيارة */
async function invoices(visitId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name AS customer_name, p.name AS promotion_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     LEFT JOIN promotions p ON p.id = inv.promotion_id
     WHERE inv.visit_id = ?
     ORDER BY inv.id DESC`,
    [visitId]
  );
  return rows;
}

/** مرتجعات الزيارة */
async function returns(visitId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ir.*, inv.invoice_no
     FROM invoice_returns ir
     JOIN invoices inv ON inv.id = ir.invoice_id
     WHERE ir.visit_id = ?
     ORDER BY ir.id DESC`,
    [visitId]
  );
  return rows;
}

module.exports = {
  list,
  findDetail,
  findForUpdate,
  findOpenByRepCustomer,
  currentDate,
  insert,
  markCompleted,
  markCancelled,
  invoices,
  returns,
};
