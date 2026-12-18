/**
 * المستخدمين + بيانات المندوب المرتبطة بالدخول.
 */
const { db } = require('./base');
const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const rolesModel = require('./rolesModel');
const repAssetModel = require('./repAssetModel');
const auditModel = require('./auditModel');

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
  const [rows] = await db(conn).query(
    `SELECT u.id,u.name,u.phone,u.username,u.role,u.is_active,u.created_at,
            GROUP_CONCAT(DISTINCT r.name ORDER BY r.name SEPARATOR '، ') AS assigned_roles
     FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id
     GROUP BY u.id ORDER BY u.id DESC`,
  );
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT u.*, r.supervisor_id FROM users u
     LEFT JOIN reps r ON r.user_id=u.id WHERE u.id = ?`, [id]);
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

async function listSupervisors(conn) {
  const [rows] = await db(conn).query(
    `SELECT DISTINCT u.id, u.name
     FROM users u
     JOIN user_roles ur ON ur.user_id=u.id
     JOIN roles r ON r.id=ur.role_id AND r.is_active=1
     WHERE u.is_active=1 AND r.name='مشرف'
     ORDER BY u.name`,
  );
  return rows;
}

async function setRepSupervisor(userId, supervisorId, conn) {
  if (!supervisorId) {
    await db(conn).query('UPDATE reps SET supervisor_id=NULL WHERE user_id=?', [userId]);
    return;
  }
  const [[supervisor]] = await db(conn).query(
    `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id
     JOIN roles r ON r.id=ur.role_id AND r.is_active=1
     WHERE u.id=? AND u.is_active=1 AND r.name='مشرف' LIMIT 1`, [supervisorId]);
  if (!supervisor) throw new Error('المشرف المحدد غير موجود أو لا يملك دور مشرف');
  if (Number(userId) === Number(supervisorId)) throw new Error('لا يمكن إسناد المستخدم لنفسه كمشرف');
  await db(conn).query('UPDATE reps SET supervisor_id=? WHERE user_id=?', [supervisorId, userId]);
}

/** إنشاء صف المندوب وربطه بالمستخدم والمخزن */
async function insertRep({ userId, warehouseId, region }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO reps (user_id, warehouse_id, region) VALUES (?,?,?)',
    [userId, warehouseId, region || null]
  );
  return result.insertId;
}

async function createWithRoles({ name, phone, username, password, assignments, region, supervisorId, actorId }) {
  if (typeof password !== 'string' || password.trim().length < 6) throw new Error('كلمة المرور مطلوبة ويجب ألا تقل عن 6 أحرف');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const roleIds = (assignments || []).map((a) => Number(a.roleId));
    const isRep = await rolesModel.roleIdsHavePermission(roleIds, 'invoice.create', conn);
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = await insert({ name, phone, username, passwordHash, role: isRep ? 'rep' : 'admin' }, conn);
    if (isRep) {
      await createRepAssets({ userId, name, region }, conn);
      await setRepSupervisor(userId, supervisorId, conn);
    }
    await rolesModel.saveUserAssignments({ userId, assignments, actorId }, conn);
    await conn.commit();
    return userId;
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

async function createRepAssets({ userId, name, region }, conn) {
  const [[existing]] = await db(conn).query('SELECT id, warehouse_id FROM reps WHERE user_id=? FOR UPDATE', [userId]);
  if (existing) {
    // Phase 4: ensure route exists for legacy reps.
    const [[route]] = await db(conn).query('SELECT id FROM routes WHERE rep_id=? LIMIT 1', [existing.id]).catch(()=>[[]]);
    if (!route) {
      const [[wh]] = await db(conn).query('SELECT code FROM warehouses WHERE id=?', [existing.warehouse_id]).catch(()=>[[]]);
      let code = (wh && wh.code) ? String(wh.code).trim().slice(0,20) : `R${String(existing.id).padStart(6,'0')}`;
      const [[codeUsed]] = await db(conn).query('SELECT id FROM routes WHERE code=? LIMIT 1', [code]).catch(()=>[[]]);
      if (codeUsed) code = `R${String(existing.id).padStart(6,'0')}`;
      try {
        const [routeRes] = await db(conn).query('INSERT INTO routes (code,name,rep_id,is_active,created_at) VALUES (?,?,?,1,NOW())', [code, `خط سير ${name}`, existing.id]);
        await db(conn).query(
          'INSERT INTO route_assignments (route_id,rep_id,from_date,to_date,created_by) SELECT ?,?,CURDATE(),NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM route_assignments WHERE route_id=? AND rep_id=? AND to_date IS NULL)',
          [routeRes.insertId, existing.id, routeRes.insertId, existing.id]
        );
        await db(conn).query(
          'UPDATE customers SET route_id=? WHERE default_rep_id=? AND (route_id IS NULL OR route_id=0)',
          [routeRes.insertId, existing.id]
        );
      } catch (_e) { if (_e.code !== 'ER_NO_SUCH_TABLE') throw _e; }
    }
    return existing.id;
  }

  // Phase 4: one shared code for route + warehouse + treasury.
  let code = `R${String(userId).padStart(6,'0')}`;
  const [[usedWh]] = await db(conn).query('SELECT id FROM warehouses WHERE code=? LIMIT 1', [code]);
  const [[usedTr]] = await db(conn).query('SELECT id FROM treasuries WHERE code=? LIMIT 1', [code]).catch(()=>[[]]);
  const [[usedRt]] = await db(conn).query('SELECT id FROM routes WHERE code=? LIMIT 1', [code]).catch(()=>[[]]);
  if (usedWh || usedTr || usedRt) code = `R${String(userId).padStart(6,'0')}-${Date.now().toString().slice(-4)}`;

  const [warehouseResult] = await db(conn).query(
    "INSERT INTO warehouses (name,code,type) VALUES (?,?,'rep')",
    [`مخزن ${name}`, code],
  );
  const [repResult] = await db(conn).query(
    'INSERT INTO reps (user_id,warehouse_id,region) VALUES (?,?,?)',
    [userId, warehouseResult.insertId, region || null],
  );
  const repId = repResult.insertId;
  await db(conn).query(
    "INSERT INTO treasuries (name,code,type,rep_id,balance) VALUES (?,?,'rep',?,0)",
    [`خزنة ${name}`, code, repId],
  );
  try {
    const [routeRes] = await db(conn).query(
      'INSERT INTO routes (code,name,rep_id,is_active,created_at) VALUES (?,?,?,1,NOW())',
      [code, `خط سير ${name}`, repId]
    );
    await db(conn).query(
      'INSERT INTO route_assignments (route_id,rep_id,from_date,to_date,created_by) VALUES (?,?,CURDATE(),NULL,NULL)',
      [routeRes.insertId, repId]
    );
  } catch (_e) { if (_e.code !== 'ER_NO_SUCH_TABLE') throw _e; }
  return repId;
}

async function updateWithRoles({ id, name, phone, username, isActive, assignments, supervisorId, actorId }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[before]] = await db(conn).query('SELECT id,name,phone,username,is_active FROM users WHERE id=? FOR UPDATE', [id]);
    if (!before) throw new Error('المستخدم غير موجود');
    await db(conn).query(
      'UPDATE users SET name=?,phone=?,username=?,is_active=? WHERE id=?',
      [name,phone || null,username,isActive ? 1 : 0,id],
    );
    const roleIds = (assignments || []).map((a) => Number(a.roleId));
    if (await rolesModel.roleIdsHavePermission(roleIds, 'invoice.create', conn)) {
      await createRepAssets({ userId: id, name }, conn);
      await setRepSupervisor(id, supervisorId, conn);
    } else {
      await setRepSupervisor(id, null, conn);
    }
    await rolesModel.saveUserAssignments({ userId:id, assignments, actorId }, conn);
    await auditModel.record(conn, {
      actorUserId: actorId, action: 'user.update', entityType: 'user', entityId: id,
      before, after: { id, name, phone, username, is_active: isActive ? 1 : 0 },
    });
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

/** التحقق من صحة كلمة المرور الحالية للمستخدم */
async function verifyPassword(userId, currentPassword, conn) {
  const [[user]] = await db(conn).query('SELECT password_hash FROM users WHERE id=? AND is_active=1', [userId]);
  if (!user) throw new Error('المستخدم غير موجود');
  const match = await bcrypt.compare(currentPassword, user.password_hash);
  if (!match) throw new Error('كلمة المرور الحالية غير صحيحة');
  return user;
}

/** تغيير كلمة مرور المستخدم نفسه (مع التحقق من كلمة المرور الحالية) */
async function changePassword({ id, currentPassword, newPassword, actorId }) {
  if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
    throw new Error('كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف');
  }
  if (typeof currentPassword !== 'string' || !currentPassword.trim()) {
    throw new Error('كلمة المرور الحالية مطلوبة');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await verifyPassword(id, currentPassword, conn);
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db(conn).query('UPDATE users SET password_hash=? WHERE id=?', [passwordHash, id]);
    await auditModel.record(conn, {
      actorUserId: actorId, action: 'user.password_change', entityType: 'user', entityId: id,
      before: { password_changed: true }, after: { password_changed: true },
    });
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

/** تعيين كلمة مرور لأي مستخدم من الأدمن (الحقل اختياري: لو فاضي تفضل الكلمة القديمة) */
async function setPasswordByAdmin({ targetUserId, newPassword, actorId }) {
  if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
    throw new Error('كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[user]] = await db(conn).query('SELECT id FROM users WHERE id=? AND is_active=1 FOR UPDATE', [targetUserId]);
    if (!user) throw new Error('المستخدم غير موجود');
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db(conn).query('UPDATE users SET password_hash=? WHERE id=?', [passwordHash, targetUserId]);
    await auditModel.record(conn, {
      actorUserId: actorId, action: 'user.password_set_by_admin', entityType: 'user', entityId: targetUserId,
      before: { password_changed: true }, after: { password_changed: true },
    });
    await terminateSessions(targetUserId, conn);
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

/** إنهاء جميع جلسات المستخدم المفتوحة */
async function terminateSessions(userId, conn) {
  await conn.query(
    `DELETE FROM sessions WHERE JSON_EXTRACT(sess, '\$.user.id') = ?`,
    [userId]
  );
}

async function findRepUserId(repId, conn) {
  const [[row]] = await db(conn).query('SELECT user_id FROM reps WHERE id=?', [repId]);
  return row ? Number(row.user_id) : null;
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
  listSupervisors,
  setRepSupervisor,
  insertRep,
  createWithRoles,
  updateWithRoles,
  changePassword,
  verifyPassword,
  setPasswordByAdmin,
  terminateSessions,
  findRepUserId,
  listUserAssignments: rolesModel.listUserAssignments,
  listAssignableRoles: rolesModel.listAssignableRoles,
};
