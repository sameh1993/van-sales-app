const { db } = require('./base');

async function listPermissions(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, code, module, description FROM permissions WHERE is_active=1 ORDER BY module, code',
  );
  return rows;
}

async function listRoles(conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id, r.name, r.is_preset, r.is_active, COUNT(rp.permission_id) AS permission_count
     FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id
     GROUP BY r.id ORDER BY r.is_preset DESC, r.name`,
  );
  return rows;
}

async function listAssignableRoles(conn) {
  const [rows] = await db(conn).query('SELECT id, name, is_preset FROM roles WHERE is_active=1 ORDER BY is_preset DESC, name');
  return rows;
}

async function roleIdsHavePermission(roleIds, code, conn) {
  const ids = [...new Set((roleIds || []).map(Number).filter(Number.isInteger))];
  if (!ids.length) return false;
  const [[row]] = await db(conn).query(
    `SELECT COUNT(*) AS n FROM role_permissions rp
     JOIN permissions p ON p.id=rp.permission_id
     JOIN roles r ON r.id=rp.role_id AND r.is_active=1
     WHERE rp.role_id IN (?) AND p.code=? AND p.is_active=1`, [ids, code]);
  return Number(row.n) > 0;
}

async function roleDetail(id, conn) {
  const [[role]] = await db(conn).query('SELECT id, name, is_preset, is_active FROM roles WHERE id=?', [id]);
  if (!role) return null;
  const [permissions] = await db(conn).query(
    `SELECT p.code, p.module, p.description, rp.approval_limit
     FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
     WHERE rp.role_id=? ORDER BY p.module, p.code`,
    [id],
  );
  return { ...role, permissions };
}

async function saveRole({ id, name, permissionCodes, actorId }, conn) {
  const connection = conn || (await require('../config/db').getConnection());
  const owns = !conn;
  try {
    if (owns) await connection.beginTransaction();
    const codes = [...new Set(permissionCodes || [])];
    const [found] = await connection.query(
      `SELECT id, code FROM permissions WHERE code IN (?) AND is_active=1`,
      [codes.length ? codes : ['__none__']],
    );
    if (found.length !== codes.length) throw new Error('توجد صلاحية غير معروفة');

    let roleId = Number(id) || null;
    let before = null;
    if (roleId) {
      const [[row]] = await connection.query('SELECT id, name, is_preset, is_active FROM roles WHERE id=? FOR UPDATE', [roleId]);
      if (!row) throw new Error('الدور غير موجود');
      before = await roleDetail(roleId, connection);
      await connection.query('UPDATE roles SET name=?, is_active=1 WHERE id=?', [name, roleId]);
    } else {
      const [result] = await connection.query(
        'INSERT INTO roles (name, is_preset, created_by) VALUES (?,0,?)',
        [name, actorId],
      );
      roleId = result.insertId;
    }
    await connection.query('DELETE FROM role_permissions WHERE role_id=?', [roleId]);
    if (found.length) {
      await connection.query(
        `INSERT INTO role_permissions (role_id, permission_id)
         SELECT ?, id FROM permissions WHERE code IN (?)`,
        [roleId, codes],
      );
    }
    const after = await roleDetail(roleId, connection);
    await audit(connection, actorId, id ? 'role.update' : 'role.create', 'role', roleId, before, after);
    if (owns) await connection.commit();
    return roleId;
  } catch (err) {
    if (owns) await connection.rollback();
    throw err;
  } finally {
    if (owns) connection.release();
  }
}

async function copyRole(id, name, actorId, conn) {
  const connection = conn || (await require('../config/db').getConnection());
  const owns = !conn;
  try {
    if (owns) await connection.beginTransaction();
    const source = await roleDetail(id, connection);
    if (!source) throw new Error('الدور المراد نسخه غير موجود');
    const [result] = await connection.query(
      'INSERT INTO roles (name, is_preset, created_by) VALUES (?,0,?)',
      [name, actorId],
    );
    const newId = result.insertId;
    await connection.query(
      `INSERT INTO role_permissions (role_id, permission_id, approval_limit)
       SELECT ?, permission_id, approval_limit FROM role_permissions WHERE role_id=?`,
      [newId, id],
    );
    await audit(connection, actorId, 'role.copy', 'role', newId, { sourceRoleId: Number(id) }, { name });
    if (owns) await connection.commit();
    return newId;
  } catch (err) {
    if (owns) await connection.rollback();
    throw err;
  } finally {
    if (owns) connection.release();
  }
}

async function listUserAssignments(userId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id, r.name, ur.scope FROM user_roles ur JOIN roles r ON r.id=ur.role_id
     WHERE ur.user_id=? AND r.is_active=1 ORDER BY r.name`,
    [userId],
  );
  return rows;
}

async function saveUserAssignments({ userId, assignments, actorId }, conn) {
  const connection = conn || (await require('../config/db').getConnection());
  const owns = !conn;
  try {
    if (owns) await connection.beginTransaction();
    const [[user]] = await connection.query('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
    if (!user) throw new Error('المستخدم غير موجود');
    const before = await listUserAssignments(userId, connection);
    const clean = [...new Map((assignments || []).map((a) => [Number(a.roleId), a])).values()];
    for (const assignment of clean) {
      if (!['all', 'team', 'own'].includes(assignment.scope)) throw new Error('نطاق الدور غير صالح');
      const [[role]] = await connection.query('SELECT id, name FROM roles WHERE id=? AND is_active=1', [assignment.roleId]);
      if (!role) throw new Error('الدور المحدد غير موجود');
      // دور المشرف يعمل دائمًا بنطاق الفريق حتى لو تُرك النطاق على own بالخطأ
      if (role.name === 'مشرف' && assignment.scope === 'own') assignment.scope = 'team';
    }
    await connection.query('DELETE FROM user_roles WHERE user_id=?', [userId]);
    for (const assignment of clean) {
      await connection.query(
        'INSERT INTO user_roles (user_id, role_id, scope, assigned_by) VALUES (?,?,?,?)',
        [userId, assignment.roleId, assignment.scope, actorId],
      );
    }
    const after = await listUserAssignments(userId, connection);
    await audit(connection, actorId, 'user.roles.assign', 'user', userId, before, after);
    if (owns) await connection.commit();
  } catch (err) {
    if (owns) await connection.rollback();
    throw err;
  } finally {
    if (owns) connection.release();
  }
}

async function audit(conn, actorId, action, entityType, entityId, before, after) {
  await conn.query(
    `INSERT INTO audit_log (actor_user_id, action, entity_type, entity_id, before_data, after_data)
     VALUES (?,?,?,?,?,?)`,
    [actorId || null, action, entityType, entityId || null, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null],
  );
}

module.exports = { listPermissions, listRoles, listAssignableRoles, roleIdsHavePermission, roleDetail, saveRole, copyRole, listUserAssignments, saveUserAssignments };
