/**
 * المستخدمين + بيانات المندوب المرتبطة بالدخول.
 */
const { db } = require('./base');

/** مستخدم نشط بالـ username (لتسجيل الدخول) */
async function findActiveByUsername(username, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM users WHERE username = ? AND is_active = 1',
    [username]
  );
  return rows[0] || null;
}

/** بيانات المندوب (rep_id, warehouse_id, treasury_id) من user_id */
async function findRepAssetsByUserId(userId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id, r.warehouse_id, t.id AS treasury_id
     FROM reps r
     LEFT JOIN treasuries t ON t.rep_id = r.id
     WHERE r.user_id = ?`,
    [userId]
  );
  return rows[0] || null;
}

async function listAll(conn) {
  const [rows] = await db(conn).query('SELECT * FROM users ORDER BY id DESC');
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

async function insert(user, conn) {
  const { name, phone, username, passwordHash, role } = user;
  const [result] = await db(conn).query(
    'INSERT INTO users (name, phone, username, password_hash, role) VALUES (?,?,?,?,?)',
    [name, phone || null, username, passwordHash, role]
  );
  return result.insertId;
}

async function update(id, user, conn) {
  const { name, phone, username, role, isActive } = user;
  await db(conn).query(
    'UPDATE users SET name=?, phone=?, username=?, role=?, is_active=? WHERE id=?',
    [name, phone || null, username, role, isActive ? 1 : 0, id]
  );
}

/** إيقاف المستخدم بدل الحذف (الحذف بيبوّظ الحركات المرتبطة) */
async function deactivate(id, conn) {
  await db(conn).query('UPDATE users SET is_active=0 WHERE id=?', [id]);
}

/** مخازن رئيسية نشطة (بتُستخدم في فورم المستخدم) */
async function findMainWarehouses(conn) {
  const [rows] = await db(conn).query("SELECT * FROM warehouses WHERE is_active=1 AND type='main'");
  return rows;
}

/** إنشاء صف المندوب وربطه بالمستخدم والمخزن */
async function insertRep({ userId, warehouseId, region }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO reps (user_id, warehouse_id, region) VALUES (?,?,?)',
    [userId, warehouseId, region || null]
  );
  return result.insertId;
}

module.exports = {
  findActiveByUsername,
  findRepAssetsByUserId,
  listAll,
  findById,
  insert,
  update,
  deactivate,
  findMainWarehouses,
  insertRep,
};
