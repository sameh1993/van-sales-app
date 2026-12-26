const { db } = require('./base');

async function getUserAuthorization(userId, conn) {
  const [rows] = await db(conn).query(
    `SELECT p.code, p.description, p.module, ur.scope, rp.approval_limit
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id AND r.is_active = 1
     JOIN role_permissions rp ON rp.role_id = r.id
     JOIN permissions p ON p.id = rp.permission_id AND p.is_active = 1
     JOIN users u ON u.id = ur.user_id AND u.is_active = 1
     WHERE ur.user_id = ?
     ORDER BY p.code, ur.scope`,
    [userId],
  );
  const grants = {};
  rows.forEach((row) => {
    (grants[row.code] ||= []).push({
      scope: row.scope,
      approvalLimit: row.approval_limit,
      description: row.description || row.code,
      module: row.module || '',
    });
  });

  const [[rep]] = await db(conn).query(
    'SELECT id FROM reps WHERE user_id = ? AND is_active = 1 LIMIT 1',
    [userId],
  );
  const repId = rep ? Number(rep.id) : null;
  const [teamRows] = await db(conn).query(
    'SELECT id FROM reps WHERE supervisor_id = ? AND is_active = 1',
    [userId],
  );
  const [warehouseRows] = await db(conn).query(
    'SELECT warehouse_id FROM user_warehouses WHERE user_id = ?',
    [userId],
  );

  return {
    userId: Number(userId),
    repId,
    teamRepIds: teamRows.map((row) => Number(row.id)),
    warehouseIds: warehouseRows.map((row) => Number(row.warehouse_id)),
    grants,
  };
}

function hasPermission(authz, code) {
  return Boolean(authz && Array.isArray(authz.grants[code]) && authz.grants[code].length);
}

function allowedRepIds(authz, code) {
  const grants = authz?.grants?.[code] || [];
  if (grants.some((grant) => grant.scope === 'all')) return null;
  const ids = new Set();
  grants.forEach((grant) => {
    if (grant.scope === 'own' && authz.repId) ids.add(authz.repId);
    if (grant.scope === 'team') {
      if (authz.repId) ids.add(authz.repId);
      authz.teamRepIds.forEach((id) => ids.add(id));
    }
  });
  return [...ids];
}

function allowedRepIdsForAny(authz, codes) {
  const results = codes.map((code) => allowedRepIds(authz, code));
  if (results.some((ids) => ids === null)) return null;
  return [...new Set(results.flat())];
}

/** Build a parameterized resource filter inside model queries from the granted scope. */
function scopePredicate(authz, code, columns) {
  const grants = authz?.grants?.[code] || [];
  if (!grants.length) return { sql: '1 = 0', params: [] };
  if (grants.some((grant) => grant.scope === 'all')) return { sql: '1 = 1', params: [] };

  const pieces = [];
  const params = [];
  const ownRepIds = authz.repId ? [authz.repId] : [];
  const teamRepIds = [...new Set([...ownRepIds, ...authz.teamRepIds])];
  grants.forEach((grant) => {
    if (grant.scope === 'own') {
      if (columns.userColumn) {
        pieces.push(`${columns.userColumn} = ?`);
        params.push(authz.userId);
      }
      if (columns.repColumn && ownRepIds.length) {
        pieces.push(`${columns.repColumn} IN (?)`);
        params.push(ownRepIds);
      }
      if (columns.customerRepColumn && ownRepIds.length) {
        pieces.push(`${columns.customerRepColumn} IN (?)`);
        params.push(ownRepIds);
      }
      if (columns.warehouseColumn && authz.warehouseIds.length) {
        pieces.push(`${columns.warehouseColumn} IN (?)`);
        params.push(authz.warehouseIds);
      }
    }
    if (grant.scope === 'team') {
      if (columns.repColumn && teamRepIds.length) {
        pieces.push(`${columns.repColumn} IN (?)`);
        params.push(teamRepIds);
      }
      if (columns.customerRepColumn && teamRepIds.length) {
        pieces.push(`${columns.customerRepColumn} IN (?)`);
        params.push(teamRepIds);
      }
      if (columns.warehouseColumn && authz.warehouseIds.length) {
        pieces.push(`${columns.warehouseColumn} IN (?)`);
        params.push(authz.warehouseIds);
      }
    }
  });

  return pieces.length
    ? { sql: `(${[...new Set(pieces)].join(' OR ')})`, params }
    : { sql: '1 = 0', params: [] };
}

/** صلاحيات المستخدم الحقيقية مع وصفها العربي ونطاقاتها (لعرضها في التطبيق). */
function listPermissionGrants(authz) {
  return Object.entries(authz?.grants || {})
    .map(([code, list]) => {
      const first = list[0] || {};
      return {
        code,
        description: first.description || code,
        module: first.module || '',
        scopes: [...new Set(list.map((grant) => grant.scope))],
        approvalLimit: first.approvalLimit ?? null,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

module.exports = {
  getUserAuthorization, hasPermission, allowedRepIds, allowedRepIdsForAny,
  scopePredicate, listPermissionGrants,
};
