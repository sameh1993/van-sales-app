/**
 * العملاء — قراءة بيانات البيع وتعديل الرصيد.
 */
const { db } = require('./base');

async function findActiveById(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM customers WHERE id=? AND is_active=1', [id]
  );
  return rows[0] || null;
}

/** عملاء نشطين لشاشة الفاتورة (بدون الرصيد الكامل) */
async function findActiveForSale(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, price_list_id FROM customers WHERE is_active=1 ORDER BY name'
  );
  return rows;
}

/** زيادة الرصيد المستحق (فاتورة آجل) */
async function addBalance(id, amount, conn) {
  await db(conn).query('UPDATE customers SET balance = balance + ? WHERE id=?', [amount, id]);
}

/** خصم من الرصيد المستحق (مرتجع آجل) — ممكن يبقى رصيد دائن للعميل */
async function subtractBalance(id, amount, conn) {
  await db(conn).query('UPDATE customers SET balance = balance - ? WHERE id=?', [amount, id]);
}

module.exports = { findActiveById, findActiveForSale, addBalance, subtractBalance };
