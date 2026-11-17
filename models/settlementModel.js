/**
 * التسويات اليومية (جرد مخزن المندوب + مطابقة خزنته).
 */
const { db } = require('./base');

const LIST_SQL = `SELECT s.*, u.name as rep_name, iv.voucher_no FROM settlements s
  JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id
  LEFT JOIN issue_vouchers iv ON iv.id=s.issue_voucher_id`;

async function list({ repId = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE s.rep_id=? ORDER BY s.id DESC`, [repId]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY s.id DESC`);
  return rows;
}

/** بيانات المندوب + اسم المخزن + الخزنة (شاشة التسوية) */
async function repSummary(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, w.name AS warehouse_name, t.id AS treasury_id, t.balance
     FROM reps r JOIN warehouses w ON w.id=r.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=?`,
    [repId]
  );
  return rows[0] || null;
}

/** رصيد مخزن المندوب كله (المتوقع) */
async function custody(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty as expected_qty, i.name
     FROM warehouse_current_stock wcs JOIN items i ON i.id=wcs.item_id
     WHERE wcs.warehouse_id=? AND i.is_active=1 ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/** المندوب مع قفل صفه وخزنته — جوه transaction */
async function repForUpdate(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id, t.balance
     FROM reps r LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=? FOR UPDATE`,
    [repId]
  );
  return rows[0] || null;
}

async function insert(settlement, conn) {
  const {
    repId, warehouseId, treasuryId, systemCash, countedCash, cashVariance, userId, notes,
  } = settlement;

  const [result] = await db(conn).query(
    `INSERT INTO settlements
       (rep_id, issue_voucher_id, warehouse_id, treasury_id, settlement_date,
        system_cash, counted_cash, cash_variance, status, closed_by, closed_at, notes)
     VALUES (?, NULL, ?, ?, CURDATE(), ?, ?, ?, 'closed', ?, NOW(), ?)`,
    [repId, warehouseId, treasuryId, systemCash, countedCash, cashVariance, userId, notes || null]
  );
  return result.insertId;
}

async function insertItem(item, conn) {
  const { settlementId, itemId, expectedQty, actualQty } = item;
  await db(conn).query(
    'INSERT INTO settlement_items (settlement_id, item_id, expected_qty, actual_qty) VALUES (?,?,?,?)',
    [settlementId, itemId, expectedQty, actualQty]
  );
}

async function findOwnRep(id, conn) {
  const [rows] = await db(conn).query('SELECT rep_id FROM settlements WHERE id=?', [id]);
  return rows[0] || null;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT s.*, u.name as rep_name, iv.voucher_no, w.name AS warehouse_name,
            cr.expected_amount, cr.remitted_amount, cr.status as cash_status
     FROM settlements s JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id
     LEFT JOIN issue_vouchers iv ON iv.id=s.issue_voucher_id
     LEFT JOIN warehouses w ON w.id=s.warehouse_id
     LEFT JOIN cash_remittances cr ON cr.id=s.cash_remittance_id WHERE s.id=?`,
    [id]
  );
  return rows[0] || null;
}

async function items(settlementId, conn) {
  const [rows] = await db(conn).query(
    `SELECT si.*, i.name FROM settlement_items si
     JOIN items i ON i.id=si.item_id WHERE si.settlement_id=?`,
    [settlementId]
  );
  return rows;
}

module.exports = {
  list,
  repSummary,
  custody,
  repForUpdate,
  insert,
  insertItem,
  findOwnRep,
  findDetail,
  items,
};
