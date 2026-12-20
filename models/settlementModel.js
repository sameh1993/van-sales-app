/**
 * تسوية/إقفال يوم المندوب: جرد مخزن العربية + مطابقة الخزنة.
 * كل SQL هنا في طبقة النماذج فقط، والمبالغ تُعامل كنصوص DECIMAL.
 */
const { db, pool } = require('./base');

/** تحويل نص DECIMAL إلى وحدات صحيحة (4 خانات) بدون floating point */
function toUnits(value) {
  const raw = String(value ?? '0').trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return 0n;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const units = BigInt(whole) * 10000n + BigInt((fraction + '0000').slice(0, 4));
  return negative ? -units : units;
}

/** تنسيق الوحدات الصحيحة كنص DECIMAL(18,4) */
function fromUnits(units) {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  return `${negative ? '-' : ''}${abs / 10000n}.${String(abs % 10000n).padStart(4, '0')}`;
}

/** بيانات المندوب ومخزنه وخزنته */
async function repSummary(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id AS rep_id, r.warehouse_id, w.name AS warehouse_name,
            t.id AS treasury_id, t.balance AS balance
     FROM reps r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN warehouses w ON w.id = r.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id = r.id AND t.is_active = 1
     WHERE r.id = ? AND r.is_active = 1 AND u.is_active = 1`,
    [repId]
  );
  return rows[0] || null;
}

/** ملخص حركة خزنة المندوب اليوم */
async function repCashSummary(repId) {
  const rep = await repSummary(repId);
  if (!rep || !rep.treasury_id) return null;
  const treasuryId = Number(rep.treasury_id);
  const [rows] = await db().query(
    `SELECT
       COALESCE(SUM(CASE WHEN to_treasury_id = ? AND DATE(created_at) = CURDATE() THEN amount END), 0) AS collected,
       COALESCE(SUM(CASE WHEN from_treasury_id = ? AND DATE(created_at) = CURDATE() THEN amount END), 0) AS remitted
     FROM treasury_transactions
     WHERE to_treasury_id = ? OR from_treasury_id = ?`,
    [treasuryId, treasuryId, treasuryId, treasuryId]
  );
  const closing = String(rep.balance ?? '0.0000');
  const collected = String(rows[0].collected ?? '0.0000');
  const remitted = String(rows[0].remitted ?? '0.0000');
  // الحساب بـ BigInt على 4 خانات عشرية — بدون floating point
  const units = toUnits(closing) - toUnits(collected) + toUnits(remitted);
  const opening = fromUnits(units);
  return {
    openingBalance: opening,
    collectedToday: collected,
    remittedToday: remitted,
    closingBalance: closing,
  };
}

/** عهدة المندوب المتوقعة من مخزنه */
async function custody(warehouseId, conn) {
  if (!warehouseId) return [];
  const [rows] = await db(conn).query(
    `SELECT i.id AS item_id, i.name, COALESCE(wcs.qty, 0) AS expected_qty
     FROM items i
     LEFT JOIN warehouse_current_stock wcs ON wcs.item_id = i.id AND wcs.warehouse_id = ?
     WHERE i.is_active = 1
     ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/** منع تكرار الإقفال بنفس مفتاح الطلب */
async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, status FROM settlements WHERE client_uuid = ? LIMIT 1',
    [clientUuid]
  );
  return rows[0] || null;
}

/** التحقق من وجود زيارة مفتوحة اليوم للمندوب */
async function hasOpenVisitsToday(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT COUNT(*) AS cnt FROM visits WHERE rep_id = ? AND DATE(visit_date) = CURDATE() AND status = 'open'`,
    [repId]
  );
  return rows[0].cnt > 0;
}

/** إنشاء إقفال يوم المندوب (جرد + مطابقة خزنة) داخل transaction واحدة */
async function create({ repId, userId, actualCash, itemIds, actualQtys, notes, clientUuid }, externalConn = null) {
  const ownsConnection = !externalConn;
  const conn = externalConn || await pool.getConnection();
  const commit = async () => { if (ownsConnection) await conn.commit(); };
  const rollback = async () => { if (ownsConnection) await conn.rollback(); };

  try {
    if (ownsConnection) await conn.beginTransaction();

    const duplicated = await findByClientUuid(clientUuid, conn);
    if (duplicated) {
      await commit();
      return { id: duplicated.id, duplicated: true };
    }

    // لا يُقفل اليوم وفيه زيارة abierta (1.13.9)
    const hasOpenVisits = await hasOpenVisitsToday(repId, conn);
    if (hasOpenVisits) {
      await commit();
      return { id: null, error: 'لا يمكن إقفال اليوم while there are open visits. Closed current visits first.' };
    }

    // إقفال اليوم مرة واحدة فقط لكل مندوب في نفس اليوم
    const [[closedToday]] = await conn.query(
      `SELECT id FROM settlements WHERE rep_id = ? AND settlement_date = CURDATE() AND status = 'closed' LIMIT 1`,
      [repId]
    );
    if (closedToday) {
      await commit();
      return { id: closedToday.id, duplicated: true };
    }

    const rep = await repSummary(repId, conn);
    if (!rep) throw new Error('بيانات المندوب غير موجودة');

    const counted = String(actualCash).trim();
    if (!/^\d+(\.\d{1,4})?$/.test(counted)) throw new Error('النقدية الفعلية غير صالحة');
    const system = String(rep.balance ?? '0.0000');
    const variance = fromUnits(toUnits(counted) - toUnits(system));

    const [result] = await conn.query(
      `INSERT INTO settlements
        (rep_id, warehouse_id, treasury_id, settlement_date, system_cash, counted_cash,
         cash_variance, status, closed_by, closed_at, client_uuid, notes, created_at)
       VALUES (?,?,?,CURDATE(),?,?,?,'closed',?,NOW(),?,?,NOW())`,
      [repId, rep.warehouse_id || null, rep.treasury_id || null, system, counted,
       variance, userId, clientUuid || null, notes || null]
    );
    const settlementId = result.insertId;

    const ids = Array.isArray(itemIds) ? itemIds : [];
    const quantities = Array.isArray(actualQtys) ? actualQtys : [];
    if (ids.length !== quantities.length) throw new Error('بيانات جرد المخزون غير مكتملة');
    for (let i = 0; i < ids.length; i += 1) {
      const itemId = Number(ids[i]);
      const actual = String(quantities[i]).trim();
      if (!/^\d+(\.\d{1,4})?$/.test(actual)) throw new Error('كمية جرد غير صالحة');
      const [[stock]] = await conn.query(
        'SELECT COALESCE(qty, 0) AS qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=?',
        [rep.warehouse_id, itemId]
      );
      await conn.query(
        'INSERT INTO settlement_items (settlement_id, item_id, expected_qty, actual_qty) VALUES (?,?,?,?)',
        [settlementId, itemId, String(stock ? stock.qty : '0'), actual]
      );
    }

    await commit();
    return { id: settlementId, duplicated: false };
  } catch (err) {
    await rollback();
    throw err;
  } finally {
    if (ownsConnection) conn.release();
  }
}

async function findDetail(id) {
  const [rows] = await db().query(
    `SELECT s.*, r.id AS rep_id, u.name AS rep_name, w.name AS warehouse_name, t.name AS treasury_name
     FROM settlements s
     JOIN reps r ON r.id = s.rep_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN warehouses w ON w.id = s.warehouse_id
     LEFT JOIN treasuries t ON t.id = s.treasury_id
     WHERE s.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function items(settlementId) {
  const [rows] = await db().query(
    `SELECT si.item_id, i.name, si.expected_qty, si.actual_qty, si.variance_qty
     FROM settlement_items si JOIN items i ON i.id = si.item_id
     WHERE si.settlement_id = ? ORDER BY i.name`,
    [settlementId]
  );
  return rows;
}

/** قائمة التسويات داخل نطاق المندوب/المشرف */
async function list({ repId = null, repIds = null } = {}) {
  const where = [];
  const params = [];
  if (repId) { where.push('s.rep_id = ?'); params.push(repId); }
  if (Array.isArray(repIds) && repIds.length) {
    where.push(`s.rep_id IN (${repIds.map(() => '?').join(',')})`);
    params.push(...repIds);
  } else if (Array.isArray(repIds) && repIds.length === 0) {
    where.push('1 = 0');
  }
  const [rows] = await db().query(
    `SELECT s.*, u.name AS rep_name, w.name AS warehouse_name, t.name AS treasury_name
     FROM settlements s
     JOIN reps r ON r.id = s.rep_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN warehouses w ON w.id = s.warehouse_id
     LEFT JOIN treasuries t ON t.id = s.treasury_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY s.settlement_date DESC, s.id DESC
     LIMIT 100`,
    params
  );
  return rows;
}

module.exports = {
  repSummary,
  repCashSummary,
  custody,
  findByClientUuid,
  create,
  findDetail,
  items,
  list,
  hasOpenVisitsToday,
};
