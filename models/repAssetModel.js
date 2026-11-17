/**
 * الأصول التلقائية للمندوب: مخزن خاص + خزنة خاصة.
 */
const { db } = require('./base');

async function createWarehouse({ name, code }, conn) {
  const [result] = await db(conn).query(
    "INSERT INTO warehouses (name, code, type) VALUES (?,?,'rep')",
    [`مخزن ${name}`, code]
  );
  return result.insertId;
}

async function createTreasury({ name, code, repId }, conn) {
  const [result] = await db(conn).query(
    "INSERT INTO treasuries (name, code, type, rep_id, balance) VALUES (?,?,'rep',?,0)",
    [`خزنة ${name}`, code, repId]
  );
  return result.insertId;
}

async function findRepWithUser(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id, r.warehouse_id, u.name
     FROM reps r JOIN users u ON u.id=r.user_id
     WHERE r.id=?`,
    [repId]
  );
  return rows[0] || null;
}

async function updateRepWarehouse(repId, warehouseId, conn) {
  await db(conn).query('UPDATE reps SET warehouse_id=? WHERE id=?', [warehouseId, repId]);
}

async function findTreasuryByRep(repId, conn) {
  const [rows] = await db(conn).query('SELECT id FROM treasuries WHERE rep_id=?', [repId]);
  return rows[0] || null;
}

module.exports = { createWarehouse, createTreasury, findRepWithUser, updateRepWarehouse, findTreasuryByRep };
