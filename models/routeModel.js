/**
 * خطوط السير وخطوط التوزيع الأسبوعية (1.12.9 / 1.12.10).
 *
 * قواعد ملزمة:
 * - كود خط السير = كود الخزنة = كود مخزن المندوب، UNIQUE، ولا يتغيّر بعد أول حركة.
 * - خط السير لمندوب واحد (1:1)، والكود يبقى للمنطقة لو تغيّر المندوب.
 * - تبديل المندوب لا يمس `invoices.rep_id` القديم؛ المديونية تفضل باسم من باعها.
 */
const { db } = require('./base');
const pool = require('../config/db');
const auditModel = require('./auditModel');

const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function normalizeCode(code) {
  const c = String(code || '').trim().toUpperCase().slice(0, 20);
  if (c && !/^[A-Z0-9_-]+$/.test(c)) {
    throw new Error('كود خط السير غير صالح. يُسمح فقط بالحروف والأرقام الإنجليزية والشرطة السفلية (_) والشرطة 중간 (-)، بدون مسافات.');
  }
  return c;
}
function normalizeName(name, max = 150) { return String(name || '').trim().slice(0, max); }
function parseWeekday(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 6) throw new Error('يوم الأسبوع غير صحيح');
  return n;
}

function scopeWhere(allowedRepIds, alias) {
  const a = alias || 'r';
  if (allowedRepIds === null || allowedRepIds === undefined) return { sql: '', params: [] };
  if (!allowedRepIds.length) return { sql: ' AND 1=0', params: [] };
  return { sql: ' AND ' + a + '.rep_id IN (?)', params: [allowedRepIds] };
}

async function codeUsed(conn, code, exclude) {
  exclude = exclude || {};
  const [r1] = await db(conn).query('SELECT id FROM routes WHERE code=?' + (exclude.routeId ? ' AND id<>?' : ''), exclude.routeId ? [code, exclude.routeId] : [code]);
  if (r1.length) return { src: 'خط سير', id: r1[0].id };
  const [r2] = await db(conn).query('SELECT id FROM warehouses WHERE code=?' + (exclude.warehouseId ? ' AND id<>?' : ''), exclude.warehouseId ? [code, exclude.warehouseId] : [code]);
  if (r2.length) return { src: 'مخزن', id: r2[0].id };
  const [r3] = await db(conn).query('SELECT id FROM treasuries WHERE code=?' + (exclude.treasuryId ? ' AND id<>?' : ''), exclude.treasuryId ? [code, exclude.treasuryId] : [code]);
  if (r3.length) return { src: 'خزنة', id: r3[0].id };
  return null;
}

async function assertCodeAvailable(conn, code, exclude) {
  const used = await codeUsed(conn, code, exclude);
  if (used) throw new Error(`الكود ${code} مستخدم بالفعل في ${used.src}`);
}

async function warehouseHasMovements(conn, warehouseId) {
  if (!warehouseId) return false;
  const [[w]] = await db(conn).query('SELECT COUNT(*) AS n FROM warehouse_transactions WHERE warehouse_id=?', [warehouseId]);
  return Number(w.n) > 0;
}

async function treasuryHasMovements(conn, treasuryId) {
  if (!treasuryId) return false;
  const [[t]] = await db(conn).query('SELECT COUNT(*) AS n FROM treasury_transactions WHERE from_treasury_id=? OR to_treasury_id=?', [treasuryId, treasuryId]);
  return Number(t.n) > 0;
}

async function hasMovements(conn, warehouseId, treasuryId) {
  if (await warehouseHasMovements(conn, warehouseId)) return true;
  if (await treasuryHasMovements(conn, treasuryId)) return true;
  return false;
}

async function findAssetsByCode(conn, code) {
  const [[w]] = await db(conn).query('SELECT id FROM warehouses WHERE code=? LIMIT 1', [code]);
  const [[t]] = await db(conn).query('SELECT id FROM treasuries WHERE code=? LIMIT 1', [code]);
  return {
    warehouseId: w ? Number(w.id) : null,
    treasuryId: t ? Number(t.id) : null,
  };
}

async function generateRouteCode(conn) {
  const [[row]] = await db(conn).query('SELECT COALESCE(MAX(id),0) AS m FROM routes');
  let n = Number(row.m) + 1;
  for (let i = 0; i < 100; i++) {
    const code = `R${String(n).padStart(6, '0')}`.slice(0, 20);
    if (!(await codeUsed(conn, code, {}))) return code;
    n += 1;
  }
  return `R${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
}

async function list(opts, conn) {
  const allowedRepIds = (opts || {}).allowedRepIds;
  const scope = scopeWhere(allowedRepIds, 'r');
  const [rows] = await db(conn).query(
    `SELECT r.*, u.name AS rep_name, u.username AS rep_username,
            w.id AS warehouse_id, w.code AS warehouse_code,
            t.id AS treasury_id, t.code AS treasury_code,
            (SELECT COUNT(*) FROM customers c WHERE c.route_id=r.id AND c.is_active=1) AS customer_count
     FROM routes r
     LEFT JOIN reps rep ON rep.id=r.rep_id
     LEFT JOIN users u ON u.id=rep.user_id
     LEFT JOIN warehouses w ON w.id=rep.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=rep.id
     WHERE 1=1${scope.sql}
     ORDER BY r.id DESC`,
    scope.params
  );
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.*, u.name AS rep_name,
            w.id AS warehouse_id, w.code AS warehouse_code,
            t.id AS treasury_id, t.code AS treasury_code
     FROM routes r
     LEFT JOIN reps rep ON rep.id=r.rep_id
     LEFT JOIN users u ON u.id=rep.user_id
     LEFT JOIN warehouses w ON w.id=rep.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=rep.id
     WHERE r.id=?`,
    [id]
  );
  return rows[0] || null;
}

async function repOptions(allowedRepIds, conn) {
  let where = '';
  const params = [];
  if (Array.isArray(allowedRepIds)) {
    if (!allowedRepIds.length) return [];
    where = ' AND r.id IN (?)';
    params.push(allowedRepIds);
  }
  const [rows] = await db(conn).query(
    `SELECT r.id, u.name, r.warehouse_id, t.id AS treasury_id,
            w.code AS warehouse_code, t.code AS treasury_code,
            rt.id AS route_id, rt.code AS route_code
     FROM reps r
     JOIN users u ON u.id=r.user_id
     LEFT JOIN warehouses w ON w.id=r.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=r.id
     LEFT JOIN routes rt ON rt.rep_id=r.id
     WHERE r.is_active=1 AND u.is_active=1${where}
     ORDER BY u.name`,
    params
  );
  return rows;
}

async function customerOptions(routeId, conn) {
  const [rows] = await db(conn).query(
    'SELECT id,name,default_rep_id,route_id FROM customers WHERE is_active=1 AND (route_id IS NULL OR route_id=? ) ORDER BY name',
    [routeId]
  );
  return rows;
}

async function alignRepAssetsToCode(conn, rep, code, exclude, options) {
  exclude = exclude || {};
  options = options || {};
  const blocked = 'لا يمكن تغيير كود المخزن/الخزنة بعد وجود حركات. أنشئ خط سير جديدًا بكود مختلف.';
  const codeExclude = {
    routeId: exclude.routeId,
    warehouseId: rep.warehouse_id,
    treasuryId: rep.treasury_id,
  };

  if (rep.warehouse_id && String(rep.warehouse_code || '') !== String(code)) {
    if (await warehouseHasMovements(conn, rep.warehouse_id)) {
      if (!options.allowLockedMismatch) throw new Error(blocked);
    } else {
      await assertCodeAvailable(conn, code, codeExclude);
      await conn.query('UPDATE warehouses SET code=? WHERE id=?', [code, rep.warehouse_id]);
    }
  }

  if (rep.treasury_id && String(rep.treasury_code || '') !== String(code)) {
    if (await treasuryHasMovements(conn, rep.treasury_id)) {
      if (!options.allowLockedMismatch) throw new Error(blocked);
    } else {
      await assertCodeAvailable(conn, code, codeExclude);
      await conn.query('UPDATE treasuries SET code=? WHERE id=?', [code, rep.treasury_id]);
    }
  }
}

/**
 * نقل أصول خط السير (المخزن/الخزنة) للمندوب الجديد مع الحفاظ على الأكواد الثابتة.
 * لا يتم تغيير أي كود بعد الحركة؛ يتم تبديل ملكية الأصل بين المندوبين.
 * يُشترط أن يكون مخزن/خزنة المندوب الجديد بلا حركات حتى لا تُنقل عهدته للقديم.
 */
async function swapRepAssets(conn, fromRep, toRep) {
  if (!fromRep || !toRep || !fromRep.id || !toRep.id) return false;
  if (await hasMovements(conn, toRep.warehouse_id, toRep.treasury_id)) {
    throw new Error('المندوب الجديد لديه حركات على مخزنه أو خزنته؛ لا يمكن نقل خط السير إليه قبل تصفية عهدته');
  }

  if (fromRep.warehouse_id && toRep.warehouse_id && Number(fromRep.warehouse_id) !== Number(toRep.warehouse_id)) {
    await conn.query('UPDATE reps SET warehouse_id=? WHERE id=?', [toRep.warehouse_id, fromRep.id]);
    await conn.query('UPDATE reps SET warehouse_id=? WHERE id=?', [fromRep.warehouse_id, toRep.id]);
    if (toRep.name) await conn.query('UPDATE warehouses SET name=? WHERE id=?', [`مخزن ${toRep.name}`, fromRep.warehouse_id]);
    if (fromRep.name) await conn.query('UPDATE warehouses SET name=? WHERE id=?', [`مخزن ${fromRep.name}`, toRep.warehouse_id]);
  }

  const fromTreasury = fromRep.treasury_id;
  const toTreasury = toRep.treasury_id;
  if (fromTreasury) {
    await conn.query('UPDATE treasuries SET rep_id=NULL WHERE id=?', [fromTreasury]);
    if (toTreasury) await conn.query('UPDATE treasuries SET rep_id=? WHERE id=?', [fromRep.id, toTreasury]);
    await conn.query('UPDATE treasuries SET rep_id=? WHERE id=?', [toRep.id, fromTreasury]);
    if (toRep.name) await conn.query('UPDATE treasuries SET name=? WHERE id=?', [`خزنة ${toRep.name}`, fromTreasury]);
    if (toTreasury && fromRep.name) await conn.query('UPDATE treasuries SET name=? WHERE id=?', [`خزنة ${fromRep.name}`, toTreasury]);
  }
  return true;
}

async function getRepAssets(conn, repId) {
  const [rows] = await db(conn).query(
    `SELECT rp.id, u.name AS rep_name, rp.warehouse_id, w.code AS warehouse_code,
            t.id AS treasury_id, t.code AS treasury_code
     FROM reps rp
     JOIN users u ON u.id=rp.user_id
     LEFT JOIN warehouses w ON w.id=rp.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=rp.id
     WHERE rp.id=? LIMIT 1`,
    [repId]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.rep_name,
    warehouse_id: row.warehouse_id,
    warehouse_code: row.warehouse_code,
    treasury_id: row.treasury_id,
    treasury_code: row.treasury_code,
  };
}

async function findAssetHolderRep(conn, code, excludeWarehouseId, excludeTreasuryId) {
  const [byWarehouse] = await db(conn).query(
    `SELECT rp.id, u.name AS rep_name, rp.warehouse_id, w.code AS warehouse_code,
            t.id AS treasury_id, t.code AS treasury_code
     FROM warehouses w
     JOIN reps rp ON rp.warehouse_id = w.id
     JOIN users u ON u.id = rp.user_id
     LEFT JOIN treasuries t ON t.rep_id = rp.id
     WHERE w.code=? AND w.id<>? LIMIT 1 FOR UPDATE`,
    [code, excludeWarehouseId || 0]
  );
  if (byWarehouse.length) return byWarehouse[0];
  const [byTreasury] = await db(conn).query(
    `SELECT rp.id, u.name AS rep_name, rp.warehouse_id, w.code AS warehouse_code,
            t.id AS treasury_id, t.code AS treasury_code
     FROM treasuries t
     JOIN reps rp ON rp.id = t.rep_id
     JOIN users u ON u.id = rp.user_id
     LEFT JOIN warehouses w ON w.id = rp.warehouse_id
     WHERE t.code=? AND t.id<>? LIMIT 1 FOR UPDATE`,
    [code, excludeTreasuryId || 0]
  );
  return byTreasury[0] || null;
}

async function create(input) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cleanName = normalizeName(input.name);
    let cleanCode = normalizeCode(input.code);
    const repId = input.repId ? Number(input.repId) : null;
    const actorId = input.actorId || null;
    const allowedRepIds = input.allowedRepIds;
    if (!cleanName) throw new Error('اسم خط السير مطلوب');
    if (Array.isArray(allowedRepIds) && !repId) throw new Error('اختر مندوبًا تابعًا لنطاقك');
    if (!cleanCode) cleanCode = await generateRouteCode(conn);
    await assertCodeAvailable(conn, cleanCode, {});

    let rep = null;
    if (repId) {
      if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(repId)) throw new Error('المندوب خارج نطاق صلاحيتك');
      const [[r]] = await conn.query(
        `SELECT r.id,r.warehouse_id,u.name,t.id AS treasury_id,w.code AS warehouse_code,t.code AS treasury_code
         FROM reps r JOIN users u ON u.id=r.user_id
         LEFT JOIN warehouses w ON w.id=r.warehouse_id
         LEFT JOIN treasuries t ON t.rep_id=r.id
         WHERE r.id=? AND r.is_active=1 AND u.is_active=1 FOR UPDATE`,
        [repId]
      );
      if (!r) throw new Error('المندوب غير موجود');
      const [[existing]] = await conn.query('SELECT id FROM routes WHERE rep_id=? LIMIT 1', [r.id]);
      if (existing) throw new Error('هذا المندوب له خط سير بالفعل');
      rep = r;
      await alignRepAssetsToCode(conn, rep, cleanCode);
    }

    const [result] = await conn.query(
      'INSERT INTO routes (code,name,rep_id,is_active) VALUES (?,?,?,1)',
      [cleanCode, cleanName, rep ? rep.id : null]
    );
    const routeId = result.insertId;

    if (rep) {
      await conn.query(
        'INSERT INTO route_assignments (route_id,rep_id,from_date,to_date,created_by) VALUES (?,?,CURDATE(),NULL,?)',
        [routeId, rep.id, actorId]
      );
      await conn.query(
        'UPDATE customers SET route_id=?, default_rep_id=? WHERE default_rep_id=? AND (route_id IS NULL OR route_id=0)',
        [routeId, rep.id, rep.id]
      );
    }

    await conn.commit();
    return routeId;
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
}

async function update(input) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = Number(input.id);
    const cleanName = normalizeName(input.name);
    if (!cleanName) throw new Error('اسم خط السير مطلوب');
    const nextRepId = input.repId ? Number(input.repId) : null;
    const actorId = input.actorId || null;
    const allowedRepIds = input.allowedRepIds;
    const requestedCode = input.code === undefined || input.code === null ? '' : normalizeCode(input.code);

    const [[route]] = await conn.query(
      `SELECT r.*, w.id AS warehouse_id, w.code AS warehouse_code,
              t.id AS treasury_id, t.code AS treasury_code,
              u.name AS rep_name
       FROM routes r
       LEFT JOIN reps rep ON rep.id=r.rep_id
       LEFT JOIN users u ON u.id=rep.user_id
       LEFT JOIN warehouses w ON w.id=rep.warehouse_id
       LEFT JOIN treasuries t ON t.rep_id=rep.id
       WHERE r.id=? FOR UPDATE`,
      [id]
    );
    if (!route) throw new Error('خط السير غير موجود');

    const oldRepId = route.rep_id ? Number(route.rep_id) : null;

    if (Array.isArray(allowedRepIds)) {
      if (oldRepId) {
        if (!allowedRepIds.includes(oldRepId)) throw new Error('لا تملك صلاحية على هذا الخط');
      } else if (!nextRepId || !allowedRepIds.includes(nextRepId)) {
        throw new Error('لا تملك صلاحية على هذا الخط');
      }
    }

    let routeCode = route.code;
    if (requestedCode && requestedCode !== routeCode) {
      let oldWarehouseId = route.warehouse_id || null;
      let oldTreasuryId = route.treasury_id || null;
      if (!oldWarehouseId || !oldTreasuryId) {
        const holder = await findAssetHolderRep(conn, routeCode, 0, 0);
        if (holder) {
          oldWarehouseId = oldWarehouseId || holder.warehouse_id;
          oldTreasuryId = oldTreasuryId || holder.treasury_id;
        }
      }
      if (!oldWarehouseId || !oldTreasuryId) {
        const oldAssets = await findAssetsByCode(conn, routeCode);
        oldWarehouseId = oldWarehouseId || oldAssets.warehouseId;
        oldTreasuryId = oldTreasuryId || oldAssets.treasuryId;
      }
      if (await hasMovements(conn, oldWarehouseId, oldTreasuryId)) {
        throw new Error('لا يمكن تغيير كود خط السير بعد وجود حركات على المخزن أو الخزنة');
      }
      await assertCodeAvailable(conn, requestedCode, {
        routeId: route.id,
        warehouseId: oldWarehouseId,
        treasuryId: oldTreasuryId,
      });
      if (oldWarehouseId) await conn.query('UPDATE warehouses SET code=? WHERE id=?', [requestedCode, oldWarehouseId]);
      if (oldTreasuryId) await conn.query('UPDATE treasuries SET code=? WHERE id=?', [requestedCode, oldTreasuryId]);
      await conn.query('UPDATE routes SET code=? WHERE id=?', [requestedCode, route.id]);
      route.code = requestedCode;
      if (route.warehouse_id) route.warehouse_code = requestedCode;
      if (route.treasury_id) route.treasury_code = requestedCode;
      routeCode = requestedCode;

      // تسجيل تغيير كود خط السير في سجل التدقيق قبل وجود أي حركة
      try {
        await auditModel.record(conn, {
          actorUserId: actorId,
          action: 'route_code_changed',
          entityType: 'route',
          entityId: route.id,
          before: { code: routeCode },
          after: { code: requestedCode },
        });
      } catch (_e) { /* لا يؤثر على المسار */ }
    }

    if (nextRepId === oldRepId) {
      await conn.query('UPDATE routes SET name=? WHERE id=?', [cleanName, route.id]);
      await conn.commit();
      return;
    }

    if (!nextRepId) {
      if (oldRepId) {
        await conn.query(
          'UPDATE route_assignments SET to_date=CURDATE() WHERE route_id=? AND rep_id=? AND to_date IS NULL',
          [route.id, oldRepId]
        );
        await conn.query(
          'UPDATE customers SET default_rep_id=NULL WHERE route_id=? AND default_rep_id=?',
          [route.id, oldRepId]
        );
      }
      await conn.query('UPDATE routes SET name=?, rep_id=NULL WHERE id=?', [cleanName, route.id]);
      await conn.commit();
      return;
    }

    if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(nextRepId)) {
      throw new Error('المندوب خارج نطاق صلاحيتك');
    }
    const [[newRep]] = await conn.query(
      `SELECT r.id,r.warehouse_id,r.is_active AS rep_active,
              u.name AS rep_name,u.is_active AS user_active,
              w.code AS warehouse_code,t.id AS treasury_id,t.code AS treasury_code
       FROM reps r JOIN users u ON u.id=r.user_id
       LEFT JOIN warehouses w ON w.id=r.warehouse_id
       LEFT JOIN treasuries t ON t.rep_id=r.id
       WHERE r.id=? FOR UPDATE`,
      [nextRepId]
    );
    if (!newRep) throw new Error('المندوب غير موجود');
    if (!Number(newRep.rep_active) || !Number(newRep.user_active)) throw new Error('المندوب غير مفعّل');

    // خط السير 1:1 مع المندوب: لو المندوب الجديد على خط آخر، نُخرجه منه أولًا.
    const [[otherRoute]] = await conn.query(
      'SELECT id FROM routes WHERE rep_id=? AND id<>? LIMIT 1 FOR UPDATE',
      [nextRepId, route.id]
    );
    if (otherRoute) {
      await conn.query(
        'UPDATE route_assignments SET to_date=CURDATE() WHERE route_id=? AND rep_id=? AND to_date IS NULL',
        [otherRoute.id, nextRepId]
      );
      await conn.query('UPDATE routes SET rep_id=NULL WHERE id=?', [otherRoute.id]);
      await conn.query(
        'UPDATE customers SET default_rep_id=NULL WHERE route_id=? AND default_rep_id=?',
        [otherRoute.id, nextRepId]
      );
    }

    const newRepAssets = {
      id: nextRepId,
      name: newRep.rep_name,
      warehouse_id: newRep.warehouse_id,
      warehouse_code: newRep.warehouse_code,
      treasury_id: newRep.treasury_id,
      treasury_code: newRep.treasury_code,
    };

    const holder = await findAssetHolderRep(conn, routeCode, newRepAssets.warehouse_id, newRepAssets.treasury_id);
    if (holder && Number(holder.id) !== nextRepId) {
      await swapRepAssets(conn, {
        id: Number(holder.id),
        name: holder.rep_name,
        warehouse_id: holder.warehouse_id,
        warehouse_code: holder.warehouse_code,
        treasury_id: holder.treasury_id,
        treasury_code: holder.treasury_code,
      }, newRepAssets);
    }
    const assignedAssets = await getRepAssets(conn, nextRepId);
    if (assignedAssets && (
      String(assignedAssets.warehouse_code || '') !== String(routeCode)
      || String(assignedAssets.treasury_code || '') !== String(routeCode)
    )) {
      await alignRepAssetsToCode(conn, assignedAssets, routeCode, { routeId: route.id }, { allowLockedMismatch: true });
    }

    if (oldRepId) {
      await conn.query(
        'UPDATE route_assignments SET to_date=CURDATE() WHERE route_id=? AND rep_id=? AND to_date IS NULL',
        [route.id, oldRepId]
      );
    }
    await conn.query(
      'INSERT INTO route_assignments (route_id,rep_id,from_date,to_date,created_by) VALUES (?,?,CURDATE(),NULL,?)',
      [route.id, nextRepId, actorId]
    );
    await conn.query('UPDATE routes SET name=?, rep_id=? WHERE id=?', [cleanName, nextRepId, route.id]);
    await conn.query(
      'UPDATE customers SET default_rep_id=? WHERE route_id=? AND (default_rep_id=? OR default_rep_id IS NULL)',
      [nextRepId, route.id, oldRepId || 0]
    );
    // ملاحظة مقصودة: لا نمس invoices.rep_id ولا invoice_returns.rep_id ولا customer_receipts.rep_id.
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
}

async function listDistributionRoutes(opts, conn) {
  opts = opts || {};
  const params = [];
  let where = 'WHERE 1=1';
  if (opts.routeId) { where += ' AND dr.route_id=?'; params.push(Number(opts.routeId)); }
  const scope = scopeWhere(opts.allowedRepIds, 'r');
  const [rows] = await db(conn).query(
    `SELECT dr.*, r.name AS route_name, r.code AS route_code, u.name AS rep_name,
            (SELECT COUNT(*) FROM distribution_route_customers drc WHERE drc.distribution_route_id=dr.id) AS customer_count
     FROM distribution_routes dr
     JOIN routes r ON r.id=dr.route_id
     LEFT JOIN reps rep ON rep.id=r.rep_id
     LEFT JOIN users u ON u.id=rep.user_id
     ${where}${scope.sql}
     ORDER BY dr.weekday, dr.id DESC`,
    params.concat(scope.params)
  );
  return rows;
}

async function getDistributionRoute(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT dr.*, r.name AS route_name, r.code AS route_code, r.rep_id
     FROM distribution_routes dr JOIN routes r ON r.id=dr.route_id WHERE dr.id=?`,
    [id]
  );
  return rows[0] || null;
}

async function listDistributionRouteCustomers(distributionRouteId, conn) {
  const [rows] = await db(conn).query(
    `SELECT c.id,c.name,c.phone,c.address,drc.sort_order
     FROM distribution_route_customers drc
     JOIN customers c ON c.id=drc.customer_id
     WHERE drc.distribution_route_id=?
     ORDER BY drc.sort_order, c.name`,
    [distributionRouteId]
  );
  return rows;
}

async function saveDistributionRoute(input) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cleanName = normalizeName(input.name);
    const day = parseWeekday(input.weekday);
    const routeId = Number(input.routeId);
    const distIdInput = input.id ? Number(input.id) : null;
    const allowedRepIds = input.allowedRepIds;
    const customerIds = [...new Set((input.customerIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

    if (!cleanName) throw new Error('اسم خط التوزيع مطلوب');

    const [[route]] = await conn.query('SELECT id,rep_id FROM routes WHERE id=? FOR UPDATE', [routeId]);
    if (!route) throw new Error('خط السير غير موجود');
    if (Array.isArray(allowedRepIds) && (!route.rep_id || !allowedRepIds.includes(Number(route.rep_id)))) {
      throw new Error('لا تملك صلاحية على هذا الخط');
    }

    let distId = distIdInput;
    if (distId) {
      const [[existing]] = await conn.query('SELECT id,route_id FROM distribution_routes WHERE id=? FOR UPDATE', [distId]);
      if (!existing) throw new Error('خط التوزيع غير موجود');
      if (Array.isArray(allowedRepIds)) {
        const [[oldRoute]] = await conn.query('SELECT rep_id FROM routes WHERE id=? FOR UPDATE', [existing.route_id]);
        if (!oldRoute || !oldRoute.rep_id || !allowedRepIds.includes(Number(oldRoute.rep_id))) {
          throw new Error('لا تملك صلاحية على هذا الخط');
        }
      }
      await conn.query(
        'UPDATE distribution_routes SET route_id=?, name=?, weekday=? WHERE id=?',
        [route.id, cleanName, day, distId]
      );
    } else {
      const [ins] = await conn.query(
        'INSERT INTO distribution_routes (route_id,name,weekday,is_active) VALUES (?,?,?,1)',
        [route.id, cleanName, day]
      );
      distId = ins.insertId;
    }

    if (customerIds.length) {
      const [custRows] = await conn.query(
        'SELECT id FROM customers WHERE id IN (?) AND (route_id=? OR route_id IS NULL)',
        [customerIds, route.id]
      );
      const allowed = new Set(custRows.map((r) => Number(r.id)));
      const bad = customerIds.find((cid) => !allowed.has(cid));
      if (bad) throw new Error('عميل واحد على الأقل لا يخص هذا الخط');
      await conn.query('UPDATE customers SET route_id=? WHERE id IN (?) AND route_id IS NULL', [route.id, customerIds]);
    }

    await conn.query('DELETE FROM distribution_route_customers WHERE distribution_route_id=?', [distId]);
    for (let i = 0; i < customerIds.length; i++) {
      await conn.query(
        'INSERT INTO distribution_route_customers (distribution_route_id,customer_id,sort_order) VALUES (?,?,?)',
        [distId, customerIds[i], i + 1]
      );
    }

    await conn.commit();
    return distId;
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
}

async function listAssignments(routeId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ra.rep_id, ra.from_date, ra.to_date, u.name AS rep_name
     FROM route_assignments ra
     JOIN reps rp ON rp.id = ra.rep_id
     JOIN users u ON u.id = rp.user_id
     WHERE ra.route_id = ?
     ORDER BY ra.from_date DESC, ra.id DESC`,
    [routeId]
  );
  return rows;
}

/** فواتير آجلة عليها مستحق تخص مناديب الخط (تُستخدم لشاشة المحاسب للمندوب السابق). */
async function outstandingInvoicesForReps(repIds, conn) {
  const ids = (repIds || []).map(Number).filter((id) => Number.isInteger(id) && id > 0);
  if (!ids.length) return [];
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.rep_id, inv.customer_id,
            inv.grand_total, inv.paid_amount, inv.remaining_amount, inv.payment_status,
            c.name AS customer_name, u.name AS rep_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     JOIN reps rp ON rp.id = inv.rep_id
     JOIN users u ON u.id = rp.user_id
     WHERE inv.rep_id IN (?) AND inv.status='active' AND inv.payment_type='credit'
       AND inv.remaining_amount > 0
     ORDER BY inv.invoice_date, inv.id`,
    [ids]
  );
  return rows;
}

async function listRepOptions(allowedRepIds, conn){ return repOptions(allowedRepIds, conn); }

async function hasMovementsForRoute(routeOrId, conn) {
  const route = (routeOrId && typeof routeOrId === 'object') ? routeOrId : await findById(routeOrId, conn);
  if (!route) return false;
  return hasMovements(conn, route.warehouse_id || null, route.treasury_id || null);
}

module.exports = {
  DAY_NAMES, list, findById, create, update, repOptions, customerOptions,
  listDistributionRoutes, getDistributionRoute, listDistributionRouteCustomers,
  saveDistributionRoute, listRepOptions, listAssignments, outstandingInvoicesForReps,
  scopeWhere, normalizeCode, hasMovements: hasMovementsForRoute,
  validateRouteCode: normalizeCode,
};
