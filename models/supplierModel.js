/**
 * الموردين — قراءة وتعديل الرصيد المستحق.
 */
const { db } = require('./base');

async function findActive(conn) {
  const [rows] = await db(conn).query('SELECT * FROM suppliers WHERE is_active = 1 ORDER BY name');
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM suppliers WHERE id = ?', [id]);
  return rows[0] || null;
}

/** زيادة الرصيد المستحق للمورد (إذن إضافة آجل) */
async function addBalance(id, amount, conn) {
  await db(conn).query('UPDATE suppliers SET balance = balance + ? WHERE id=?', [amount, id]);
}

/** تخفيض مستحق المورد عند مرتجع عيب إنتاج. */
async function subtractBalance(id, amount, conn) {
  await db(conn).query('UPDATE suppliers SET balance = balance - ? WHERE id=?', [amount, id]);
}

module.exports = { findActive, findById, addBalance, subtractBalance };
