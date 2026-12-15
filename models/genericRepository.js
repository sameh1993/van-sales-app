/**
 * Repository عام لجداول الـ CRUD البسيطة (مخازن، أصناف، عملاء، موردين...).
 * كل الـ SQL الديناميكي هنا — ومحدود بـ whitelist لأسماء الجداول والأعمدة.
 */
const { db } = require('./base');

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** بيرجع الاسم بين backticks بعد التحقق إنه identifier سليم */
function ident(name, label) {
  if (typeof name !== 'string' || !IDENT.test(name)) {
    throw new Error(`${label} غير صالح: ${name}`);
  }
  return `\`${name}\``;
}

function assertRow(data) {
  if (!data || !Object.keys(data).length) {
    throw new Error('مفيش بيانات للحفظ');
  }
}

async function list(table, { orderBy = 'id DESC', conn } = {}) {
  const t = ident(table, 'اسم الجدول');
  const [col, dir = 'ASC'] = String(orderBy).trim().split(/\s+/);
  const order = `${ident(col, 'عمود الترتيب')} ${String(dir).toUpperCase() === 'DESC' ? 'DESC' : 'ASC'}`;

  const [rows] = await db(conn).query(`SELECT * FROM ${t} ORDER BY ${order}`);
  return rows;
}

async function listPage(table, { orderBy = 'id DESC', page = 1, pageSize = 50, columns = ['id'], conn } = {}) {
  const t = ident(table, 'اسم الجدول');
  const [col, dir = 'ASC'] = String(orderBy).trim().split(/\s+/);
  const order = `${ident(col, 'عمود الترتيب')} ${String(dir).toUpperCase() === 'DESC' ? 'DESC' : 'ASC'}`;
  const selected = [...new Set(['id', ...columns])].map((name) => ident(name, 'اسم العمود')).join(', ');
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safePageSize = Math.min(200, Math.max(1, Number.parseInt(pageSize, 10) || 50));
  const [rowsResult, countResult] = await Promise.all([
    db(conn).query(`SELECT ${selected} FROM ${t} ORDER BY ${order} LIMIT ? OFFSET ?`, [safePageSize, (safePage - 1) * safePageSize]),
    db(conn).query(`SELECT COUNT(*) AS total FROM ${t}`),
  ]);
  return { rows: rowsResult[0], total: Number(countResult[0][0].total), page: safePage, pageSize: safePageSize };
}

async function findById(table, id, conn) {
  const t = ident(table, 'اسم الجدول');
  const [rows] = await db(conn).query(`SELECT * FROM ${t} WHERE id = ?`, [id]);
  return rows[0] || null;
}

async function insert(table, data, conn) {
  const t = ident(table, 'اسم الجدول');
  assertRow(data);

  const cols = Object.keys(data).map((c) => ident(c, 'اسم العمود'));
  const values = Object.values(data);
  const placeholders = cols.map(() => '?').join(',');

  const [result] = await db(conn).query(
    `INSERT INTO ${t} (${cols.join(',')}) VALUES (${placeholders})`,
    values
  );
  return result.insertId;
}

async function update(table, id, data, conn) {
  const t = ident(table, 'اسم الجدول');
  assertRow(data);

  const cols = Object.keys(data);
  const setClause = cols.map((c) => `${ident(c, 'اسم العمود')} = ?`).join(', ');
  const values = Object.values(data);

  const [result] = await db(conn).query(
    `UPDATE ${t} SET ${setClause} WHERE id = ?`,
    [...values, id]
  );
  return result.affectedRows;
}

async function remove(table, id, conn) {
  const t = ident(table, 'اسم الجدول');
  const [result] = await db(conn).query(`DELETE FROM ${t} WHERE id = ?`, [id]);
  return result.affectedRows;
}

module.exports = { list, listPage, findById, insert, update, remove };
