/**
 * مرتجع العميل (إشعار مرتجع بيع مربوط بالفاتورة الأصلية والزيارة).
 */
const { db } = require('./base');

const LIST_SQL = `SELECT ir.*, inv.invoice_no, c.name AS customer_name,
    u.name AS rep_name, v.visit_no
  FROM invoice_returns ir
  JOIN invoices inv ON inv.id = ir.invoice_id
  JOIN customers c ON c.id = ir.customer_id
  JOIN reps r ON r.id = ir.rep_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN visits v ON v.id = ir.visit_id`;

async function list({ repId = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE ir.rep_id = ? ORDER BY ir.id DESC`, [repId]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY ir.id DESC`);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE ir.id = ?`, [id]);
  return rows[0] || null;
}

async function items(returnId, conn) {
  const [rows] = await db(conn).query(
    `SELECT iri.*, i.name, i.unit
     FROM invoice_return_items iri
     JOIN items i ON i.id = iri.item_id
     WHERE iri.invoice_return_id = ?
     ORDER BY iri.id`,
    [returnId]
  );
  return rows;
}

async function insert(returnDoc, conn) {
  const {
    returnNo, invoiceId, visitId, repId, customerId, returnDate,
    refundType, treasuryId, grandTotal, notes, userId,
  } = returnDoc;

  const [result] = await db(conn).query(
    `INSERT INTO invoice_returns
       (return_no, invoice_id, visit_id, rep_id, customer_id, return_date,
        refund_type, treasury_id, grand_total, status, notes, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,'active',?,?)`,
    [
      returnNo, invoiceId, visitId || null, repId, customerId, returnDate,
      refundType, treasuryId || null, grandTotal, notes || null, userId || null,
    ]
  );
  return result.insertId;
}

async function insertItem(item, conn) {
  const { returnId, invoiceItemId, itemId, qty, unitPrice, lineTotal } = item;
  await db(conn).query(
    `INSERT INTO invoice_return_items
       (invoice_return_id, invoice_item_id, item_id, qty, unit_price, line_total)
     VALUES (?,?,?,?,?,?)`,
    [returnId, invoiceItemId, itemId, qty, unitPrice, lineTotal]
  );
}

module.exports = {
  list,
  findDetail,
  items,
  insert,
  insertItem,
};
