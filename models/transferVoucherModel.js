/**
 * التحويلات بين المخازن.
 */
const { db } = require('./base');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LIST_SQL = `SELECT tv.*, fw.name AS from_name, tw.name AS to_name, u.name AS created_by_name
  FROM transfer_vouchers tv
  JOIN warehouses fw ON fw.id=tv.from_warehouse_id
  JOIN warehouses tw ON tw.id=tv.to_warehouse_id
  JOIN users u ON u.id=tv.created_by`;

async function list(conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY tv.id DESC`);
  return rows;
}

async function insert(voucher, conn) {
  const { voucherNo, fromWarehouseId, toWarehouseId, userId, clientUuid } = voucher;
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التحويل غير صالح');
  const [result] = await db(conn).query(
    `INSERT INTO transfer_vouchers (voucher_no, from_warehouse_id, to_warehouse_id, client_uuid, status, voucher_date, created_by)
     VALUES (?,?,?,?,'completed', CURDATE(), ?)`,
    [voucherNo, fromWarehouseId, toWarehouseId, clientUuid || null, userId]
  );
  return result.insertId;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, voucher_no, status FROM transfer_vouchers WHERE client_uuid=? LIMIT 1', [clientUuid]
  );
  return rows[0] || null;
}

async function insertItem(line, conn) {
  const { voucherId, itemId, qty } = line;
  await db(conn).query(
    'INSERT INTO transfer_voucher_items (transfer_voucher_id, item_id, qty) VALUES (?,?,?)',
    [voucherId, itemId, qty]
  );
}

module.exports = { list, insert, insertItem, findByClientUuid };
