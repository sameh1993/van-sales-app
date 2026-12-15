const { db } = require('./base');

function scope(repIds, column = 'r.id') {
  if (repIds === null || repIds === undefined) return { sql: '', params: [] };
  if (!repIds.length) return { sql: ' AND 1=0', params: [] };
  return { sql: ` AND ${column} IN (?)`, params: [repIds] };
}

async function dailyFollowup({ repIds = null, date = null } = {}, conn) {
  const s = scope(repIds);
  const day = date || new Date().toISOString().slice(0, 10);
  const [rows] = await db(conn).query(
    `SELECT r.id AS rep_id, u.name AS rep_name, w.name AS warehouse_name,
       COALESCE((SELECT SUM(wcs.qty * i.sale_price) FROM warehouse_current_stock wcs
         JOIN items i ON i.id=wcs.item_id WHERE wcs.warehouse_id=r.warehouse_id),0) AS car_value,
       COALESCE((SELECT SUM(inv.grand_total) FROM invoices inv
         WHERE inv.rep_id=r.id AND inv.invoice_date=? AND inv.status='active'),0) AS sales_total,
       COALESCE((SELECT SUM(ir.grand_total) FROM invoice_returns ir
         WHERE ir.rep_id=r.id AND ir.return_date=? AND ir.status='active'),0) AS returns_total,
       COALESCE((SELECT SUM(cr.amount) FROM customer_receipts cr
         WHERE cr.rep_id=r.id AND cr.receipt_date=? AND cr.status='posted'),0) AS collections_total
     FROM reps r JOIN users u ON u.id=r.user_id JOIN warehouses w ON w.id=r.warehouse_id
     WHERE r.is_active=1${s.sql} ORDER BY u.name`,
    [day, day, day, ...s.params]
  );
  return rows;
}

async function customerStatement({ customerId, repIds = null } = {}, conn) {
  const s = scope(repIds, 'source_rep.id');
  const [rows] = await db(conn).query(
    `SELECT je.entry_date, je.source_type, je.source_id, je.description,
       jl.debit, jl.credit, a.code AS account_code,
       COALESCE(inv.rep_id, ir.rep_id, cr.rep_id, reversed_inv.rep_id, reversed_ir.rep_id, reversed_cr.rep_id) AS rep_id,
       COALESCE(source_rep_user.name, reversed_rep_user.name) AS rep_name
     FROM journal_lines jl
     JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status IN ('posted','reversed')
     JOIN accounts a ON a.id=jl.account_id AND a.code='1103'
     LEFT JOIN invoices inv ON je.source_type='invoice' AND je.source_id=inv.id
     LEFT JOIN invoice_returns ir ON je.source_type='invoice_return' AND je.source_id=ir.id
     LEFT JOIN customer_receipts cr ON je.source_type='customer_receipt' AND je.source_id=cr.id
     LEFT JOIN journal_entries reversed_source ON je.source_type='journal_entry_reversal' AND je.source_id=reversed_source.id
     LEFT JOIN invoices reversed_inv ON reversed_source.source_type='invoice' AND reversed_source.source_id=reversed_inv.id
     LEFT JOIN invoice_returns reversed_ir ON reversed_source.source_type='invoice_return' AND reversed_source.source_id=reversed_ir.id
     LEFT JOIN customer_receipts reversed_cr ON reversed_source.source_type='customer_receipt' AND reversed_source.source_id=reversed_cr.id
     LEFT JOIN reps source_rep ON source_rep.id=COALESCE(inv.rep_id,ir.rep_id,cr.rep_id)
     LEFT JOIN users source_rep_user ON source_rep_user.id=source_rep.user_id
     LEFT JOIN reps reversed_rep ON reversed_rep.id=COALESCE(reversed_inv.rep_id,reversed_ir.rep_id,reversed_cr.rep_id)
     LEFT JOIN users reversed_rep_user ON reversed_rep_user.id=reversed_rep.user_id
     WHERE jl.party_type='customer' AND jl.party_id=?${repIds === null || repIds === undefined ? '' :
       (repIds.length ? ' AND (COALESCE(source_rep.id,reversed_rep.id) IN (?) OR COALESCE(source_rep.id,reversed_rep.id) IS NULL)' : ' AND 1=0')}
     ORDER BY je.entry_date, je.id, jl.line_no`,
    repIds === null || repIds === undefined ? [customerId] : [customerId, ...s.params]
  );
  const mine = new Set((repIds || []).map(Number));
  return rows.map((row) => ({ ...row, is_mine: repIds === null || repIds === undefined || mine.has(Number(row.rep_id)) }));
}

async function customerIds({ repIds = null } = {}, conn) {
  if (repIds !== null && repIds !== undefined && !repIds.length) return [];
  const where = repIds === null || repIds === undefined
    ? 'c.is_active=1'
    : 'c.is_active=1 AND (c.default_rep_id IN (?) OR v.rep_id IN (?))';
  const params = repIds === null || repIds === undefined ? [] : [repIds, repIds];
  const [rows] = await db(conn).query(
    `SELECT DISTINCT c.id, c.name FROM customers c
     LEFT JOIN visits v ON v.customer_id=c.id
     WHERE ${where} ORDER BY c.name`, params
  );
  return rows;
}

async function repStatement({ repId, from, to } = {}, conn) {
  const [[row]] = await db(conn).query(
    `SELECT
       COALESCE((SELECT SUM(grand_total) FROM invoices WHERE rep_id=? AND invoice_date BETWEEN ? AND ? AND status='active'),0) AS sales_total,
       COALESCE((SELECT SUM(grand_total) FROM invoice_returns WHERE rep_id=? AND return_date BETWEEN ? AND ? AND status='active'),0) AS returns_total,
       COALESCE((SELECT SUM(amount) FROM customer_receipts WHERE rep_id=? AND receipt_date BETWEEN ? AND ? AND status='posted'),0) AS collections_total`,
    [repId, from, to, repId, from, to, repId, from, to]
  );
  return row;
}

async function salesStats({ repIds = null, from, to } = {}, conn) {
  const s = scope(repIds, 'r.id');
  const [rows] = await db(conn).query(
    `SELECT r.id AS rep_id, u.name AS rep_name,
       COALESCE((SELECT SUM(grand_total) FROM invoices WHERE rep_id=r.id AND invoice_date BETWEEN ? AND ? AND status='active'),0) AS sales_total,
       COALESCE((SELECT SUM(grand_total) FROM invoice_returns WHERE rep_id=r.id AND return_date BETWEEN ? AND ? AND status='active'),0) AS returns_total,
       COALESCE((SELECT SUM(grand_total) FROM invoices WHERE rep_id=r.id AND invoice_date BETWEEN ? AND ? AND status='active'),0) -
       COALESCE((SELECT SUM(grand_total) FROM invoice_returns WHERE rep_id=r.id AND return_date BETWEEN ? AND ? AND status='active'),0) AS net_sales
     FROM reps r JOIN users u ON u.id=r.user_id WHERE r.is_active=1${s.sql} ORDER BY net_sales DESC`,
    [from, to, from, to, from, to, from, to, ...s.params]
  );
  return rows;
}

module.exports = { dailyFollowup, customerStatement, customerIds, repStatement, salesStats };
