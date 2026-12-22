/**
 * تسوية بضاعة المندوب وخزنته (يُجريها أمين المخزن/المحاسب — لا المندوب).
 * كل SQL هنا في طبقة النماذج فقط، والمبالغ تُعامل كنصوص DECIMAL(18,4).
 */
const { db, pool } = require('./base');
const auditModel = require('./auditModel');
const stockModel = require('./stockModel');
const treasuryModel = require('./treasuryModel');
const customerModel = require('./customerModel');
const notificationModel = require('./notificationModel');
const money = require('../lib/money');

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

function operationalError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.isOperational = true;
  return err;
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

/** منع تكرار التسوية بنفس مفتاح الطلب */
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
    `SELECT COUNT(*) AS cnt FROM visits
      WHERE rep_id = ? AND DATE(COALESCE(visit_date, scheduled_for)) = CURDATE() AND status = 'open'`,
    [repId]
  );
  return Number(rows[0].cnt) > 0;
}

/** إنشاء تسوية المندوب (جرد مخزن + مطابقة خزنة) داخل transaction واحدة */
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

    // لا تُسجَّل تسوية وفيه زيارة مفتوحة (1.13.9 / 1.14.1).
    if (await hasOpenVisitsToday(repId, conn)) {
      await commit();
      throw operationalError(
        409,
        'VISIT_OPEN',
        'لا يمكن تسوية اليوم وفيه زيارة مفتوحة — أغلق الزيارات أولاً',
      );
    }

    // تسوية واحدة لكل مندوب في نفس اليوم.
    const [[closedToday]] = await conn.query(
      `SELECT id FROM settlements WHERE rep_id = ? AND settlement_date = CURDATE() LIMIT 1`,
      [repId]
    );
    if (closedToday) {
      await commit();
      return { id: closedToday.id, duplicated: true };
    }

    const rep = await repSummary(repId, conn);
    if (!rep) throw operationalError(404, 'REP_NOT_FOUND', 'بيانات المندوب غير موجودة');

    const counted = String(actualCash ?? '').trim();
    if (!/^\d+(\.\d{1,4})?$/.test(counted)) {
      throw operationalError(400, 'VALIDATION_ERROR', 'النقدية الفعلية غير صالحة');
    }

    // قفل صف الخزنة لحظة مطابقة الرصيد حتى لا يتغير أثناء الجرد.
    let system = '0.0000';
    if (rep.treasury_id) {
      const [[treasury]] = await conn.query(
        'SELECT balance FROM treasuries WHERE id = ? FOR UPDATE', [rep.treasury_id]
      );
      if (!treasury) throw operationalError(404, 'TREASURY_NOT_FOUND', 'خزنة المندوب غير موجودة');
      system = String(treasury.balance ?? '0.0000');
    }
    const variance = fromUnits(toUnits(counted) - toUnits(system));

    // قفل كل أصناف العهدة بترتيب ثابت قبل قراءة الرصيد المتوقع، حتى لا يتغير أثناء الجرد.
    const custodyRows = await custody(rep.warehouse_id, conn);
    custodyRows.sort((a, b) => Number(a.item_id) - Number(b.item_id));
    const expectedItems = [];
    for (const row of custodyRows) {
      const [[stock]] = await conn.query(
        'SELECT COALESCE(qty, 0) AS qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
        [rep.warehouse_id, row.item_id]
      );
      expectedItems.push({ ...row, expected_qty: String(stock ? stock.qty : '0.0000') });
    }
    const expectedByItem = new Map(expectedItems.map((row) => [Number(row.item_id), row]));

    // لا تُحفظ تسوية ناقصة: يجب جرد كل أصناف عهدة المندوب مرة واحدة فقط.
    const ids = Array.isArray(itemIds) ? itemIds : [];
    const quantities = Array.isArray(actualQtys) ? actualQtys : [];
    if (ids.length !== quantities.length) {
      throw operationalError(400, 'VALIDATION_ERROR', 'بيانات جرد المخزون غير مكتملة');
    }
    const submitted = new Map();
    for (let i = 0; i < ids.length; i += 1) {
      const itemId = Number(ids[i]);
      const actual = String(quantities[i] ?? '').trim();
      if (!Number.isInteger(itemId) || itemId <= 0 || !expectedByItem.has(itemId)) {
        throw operationalError(400, 'VALIDATION_ERROR', 'صنف جرد غير صالح أو غير تابع لعهدة المندوب');
      }
      if (!/^\d+(\.\d{1,4})?$/.test(actual)) {
        throw operationalError(400, 'VALIDATION_ERROR', 'كمية جرد غير صالحة');
      }
      if (submitted.has(itemId)) {
        throw operationalError(400, 'VALIDATION_ERROR', `الصنف "${expectedByItem.get(itemId).name}" مكرر في الجرد`);
      }
      submitted.set(itemId, actual);
    }
    if (submitted.size !== expectedByItem.size) {
      const missing = expectedItems
        .filter((row) => !submitted.has(Number(row.item_id)))
        .map((row) => row.name)
        .slice(0, 5)
        .join('، ');
      throw operationalError(400, 'VALIDATION_ERROR', `جرد كل أصناف العهدة قبل الحفظ. ينقص: ${missing || 'أصناف'}`);
    }

    const [result] = await conn.query(
      `INSERT INTO settlements
        (rep_id, warehouse_id, treasury_id, settlement_date, system_cash, counted_cash,
         cash_variance, status, closed_by, closed_at, client_uuid, notes, created_at)
       VALUES (?,?,?,CURDATE(),?,?,?,'closed',?,NOW(),?,?,NOW())`,
      [repId, rep.warehouse_id || null, rep.treasury_id || null, system, counted,
       variance, userId, clientUuid || null, notes || null]
    );
    const settlementId = result.insertId;

    // معالجة فروق الجرد لكل صنف: حركة مخزون settlement_adjustment + تحويل العجز لمديونية
    const shortageLines = [];
    const excessLines = [];
    for (const [itemId, actual] of submitted.entries()) {
      const expectedRow = expectedByItem.get(itemId);
      const expectedQty = Number(expectedRow.expected_qty || '0');
      const actualQty = Number(actual);
      const varianceQty = actualQty - expectedQty;

      await conn.query(
        'INSERT INTO settlement_items (settlement_id, item_id, expected_qty, actual_qty) VALUES (?,?,?,?)',
        [settlementId, itemId, expectedRow.expected_qty, actual]
      );

      // حركة مخزون لتصحيح الرصيد اللحظي (settlement_adjustment)
      if (varianceQty !== 0) {
        const adjWarehouseId = rep.warehouse_id;
        if (varianceQty > 0) {
          // زيادة: إضافة للمخزن
          await stockModel.addQtyUpsert(adjWarehouseId, itemId, varianceQty, conn);
          await stockModel.insertMovement({
            warehouseId: adjWarehouseId, itemId: itemId, direction: 'in', qty: varianceQty,
            type: 'settlement_adjustment', refTable: 'settlements', refId: settlementId,
          }, conn);
          excessLines.push({ itemId, itemName: expectedRow.name, expectedQty, actualQty, varianceQty });
        } else {
          // عجز: خصم من المخزن
          await stockModel.addQty(adjWarehouseId, itemId, varianceQty, conn); // varianceQty سالب
          await stockModel.insertMovement({
            warehouseId: adjWarehouseId, itemId: itemId, direction: 'out', qty: Math.abs(varianceQty),
            type: 'settlement_adjustment', refTable: 'settlements', refId: settlementId,
          }, conn);
          shortageLines.push({ itemId, itemName: expectedRow.name, expectedQty, actualQty, varianceQty: Math.abs(varianceQty) });
        }
      }
    }

    // العجز يتحول لمديونية على المندوب بسعر البيع (1.13.9)
    let shortageValue = '0.0000';
    if (shortageLines.length > 0) {
      const itemIds = shortageLines.map((l) => l.itemId);
      const [priceRows] = await conn.query(
        'SELECT id, sale_price FROM items WHERE id IN (?)', [itemIds]
      );
      const priceMap = new Map(priceRows.map((r) => [Number(r.id), String(r.sale_price)]));
      for (const line of shortageLines) {
        const unitPrice = priceMap.get(line.itemId) || '0.0000';
        const lineValue = money.round(money.mulQty(unitPrice, String(line.varianceQty)), 4);
        shortageValue = money.add(shortageValue, lineValue);
      }
      if (money.gt(shortageValue, '0')) {
        await customerModel.addBalance(repId, shortageValue, conn);
      }
    }

    // فرق النقدية: تسجيل حركة خزنة settlement_variance (1.13.9)
    if (rep.treasury_id && money.gt(money.abs(variance), '0')) {
      const varianceAbs = money.abs(variance);
      if (money.gt(variance, '0')) {
        // نقدية أكثر من النظام: زيادة تدخل خزنة المندوب
        await treasuryModel.applyTransaction(conn, {
          toTreasuryId: rep.treasury_id,
          amount: varianceAbs,
          type: 'settlement_variance',
          refTable: 'settlements',
          refId: settlementId,
          description: `فرق جرد خزنة (زيادة) — تسوية #${settlementId}`,
          createdBy: userId,
        });
      } else if (money.lt(variance, '0')) {
        // نقدية أقل من النظام: عجز يخرج من خزنة المندوب
        await treasuryModel.applyTransaction(conn, {
          fromTreasuryId: rep.treasury_id,
          amount: varianceAbs,
          type: 'settlement_variance',
          refTable: 'settlements',
          refId: settlementId,
          description: `فرق جرد خزنة (عجز) — تسوية #${settlementId}`,
          createdBy: userId,
        });
      }
    }

    // إشعارات للمندوب عند العجز أو الزيادة (1.13.9)
    const repUserId = await (async () => {
      const [[row]] = await conn.query('SELECT user_id FROM reps WHERE id=?', [repId]);
      return row ? Number(row.user_id) : null;
    })();

    if (repUserId) {
      if (shortageLines.length > 0) {
        await notificationModel.create({
          userId: repUserId,
          type: 'settlement_shortage',
          entityType: 'settlement',
          entityId: settlementId,
          title: 'عجز في جرد المخزن',
          body: `تم تسجيل عجز بضاعة بقيمة ${money.round(shortageValue, 2)} ج.م في تسوية اليوم. سيُضاف المبلغ لمديونيتك.`,
        });
      }
      if (excessLines.length > 0) {
        await notificationModel.create({
          userId: repUserId,
          type: 'settlement_excess',
          entityType: 'settlement',
          entityId: settlementId,
          title: 'زيادة في جرد المخزن',
          body: `تم تسجيل زيادة بضاعة في تسوية اليوم وقد أضيفت لمخزنك.`,
        });
      }
      if (money.gt(money.abs(variance), '0')) {
        await notificationModel.create({
          userId: repUserId,
          type: 'settlement_cash_variance',
          entityType: 'settlement',
          entityId: settlementId,
          title: 'فرق في جرد الخزنة',
          body: `تم تسجيل فرق نقدية بقيمة ${money.round(money.abs(variance), 2)} ج.م في تسوية اليوم.`,
        });
      }
    }

    await auditModel.record(conn, {
      actorUserId: userId,
      action: 'settlement_created',
      entityType: 'settlement',
      entityId: settlementId,
      after: {
        rep_id: Number(repId),
        system_cash: system,
        counted_cash: counted,
        cash_variance: variance,
        items_count: submitted.size,
        shortage_value: shortageValue,
        shortage_lines: shortageLines.length,
        excess_lines: excessLines.length,
        notes: notes || null,
      },
    });

    await commit();
    return { id: settlementId, duplicated: false, shortageValue, excessLines, shortageLines };
  } catch (err) {
    await rollback();
    if (String(err.code || '').startsWith('ER_DUP_ENTRY')) {
      return { id: null, duplicated: true };
    }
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

/** المندوبون المتاحون للتسوية حسب نطاق الصلاحية */
async function listReps(repIds = null) {
  const where = ['r.is_active = 1', 'u.is_active = 1'];
  const params = [];
  if (Array.isArray(repIds)) {
    if (!repIds.length) return [];
    where.push(`r.id IN (${repIds.map(() => '?').join(',')})`);
    params.push(...repIds);
  }
  const [rows] = await db().query(
    `SELECT r.id, u.name, w.name AS warehouse_name
       FROM reps r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN warehouses w ON w.id = r.warehouse_id
      WHERE ${where.join(' AND ')}
      ORDER BY u.name`,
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
  listReps,
  hasOpenVisitsToday,
};
