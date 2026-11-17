/**
 * الأصناف (Master data) — قراءة.
 */
const { db } = require('./base');

async function findById(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM items WHERE id = ?', [id]);
  return rows[0] || null;
}

async function findActive(conn) {
  const [rows] = await db(conn).query('SELECT * FROM items WHERE is_active = 1 ORDER BY name');
  return rows;
}

module.exports = { findById, findActive };
