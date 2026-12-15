/**
 * التسويات اليومية (جرد مخزن المندوب + مطابقة خزنته).
 * الترحيل المالي والمخزني في create() — لازم يكون جوه transaction واحدة.
 */
const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');
const warehouseModel = require('./warehouseModel');
const itemModel = require('./itemModel');
const stockModel = require('./stockModel');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');

const LIST_SQL = `SELECT s.*, u.name as rep_name, iv.voucher_no, w.name AS warehouse_name, tr.name AS treasury_name
  FROM settlements s
  JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id
  LEFT JOIN issue_vouchers iv ON iv.id=s.issue_voucher_id
  LEFT JOIN warehouses w ON w.id=s.warehouse_id
  LEFT JOIN treasuries tr ON tr.id=s.treasury_id`;

async function list({ repId = null, repIds = null } = {}, conn) {
  const where = [];
  const params = [];
  if (repId) { where.push('s.rep_id=?'); params.push(repId); }
  if (Array.isArray(repIds)) {
    if (!repIds.length) where.push('1=0');
    else { where.push('s.rep_id IN (?)'); params.push(repIds); }
  }
  const sql = `${LIST_SQL}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY s.id DESC`;
  const [rows] = await db(conn).query(sql, params);
  return rows;
}

/** بيانات المندوب + اسم المخزن + الخزنة (شاشة التسوية) */
async function repSummary(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, w.name AS warehouse_name, t.id AS treasury_id, t.balance
     FROM reps r JOIN warehouses w ON w.id=r.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=?`,
    [repId]
  );
  return rows[0] || null;
}

/** رصيد مخزن المندوب كله (المتوقع) */
async function custody(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty as expected_qty, i.name
     FROM warehouse_current_stock wcs JOIN items i ON i.id=wcs.item_id
     WHERE wcs.warehouse_id=? AND i.is_active=1 ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/**
 * ملخص نقدية المندوب لليوم: افتتاحي/محصل/مورد/ختامي من حركات الخزنة.
 * الرصيد الحالي هو الختامي، والافتتاحي يُستنتج عكسيًا من حركات اليوم.
 */
async function repCashSummary(repId, conn) {
  const [[summary]] = await db(conn).query(
    `SELECT t.id AS treasury_id, t.balance AS closing_balance,
            COALESCE(SUM(CASE WHEN tt.to_treasury_id=t.id THEN tt.amount ELSE 0 END),0) AS collected_today,
            COALESCE(SUM(CASE WHEN tt.from_treasury_id=t.id THEN tt.amount ELSE 0 END),0) AS remitted_today
       FROM treasuries t
       LEFT JOIN treasury_transactions tt
         ON (tt.from_treasury_id=t.id OR tt.to_treasury_id=t.id)
        AND tt.transaction_date=CURDATE()
      WHERE t.rep_id=?
      GROUP BY t.id, t.balance`,
    [repId]
  );
  if (!summary) return null;
  // الأرصدة نصية بأربع خانات — ممنوع أي حساب عائم على أرقام الخزنة
  const closing = money.round(summary.closing_balance || '0', 4);
  const collected = money.round(summary.collected_today || '0', 4);
  const remitted = money.round(summary.remitted_today || '0', 4);
  return {
    treasuryId: Number(summary.treasury_id),
    openingBalance: money.sub(money.add(closing, remitted), collected),
    collectedToday: collected,
    remittedToday: remitted,
    closingBalance: closing,
  };
}

/** المندوب مع قفل صفه وخزنته — جوه transaction */
async function repForUpdate(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id, t.balance
     FROM reps r LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=? FOR UPDATE`,
    [repId]
  );
  return rows[0] || null;
}

async function insert(settlement, conn) {
  const {
    repId, warehouseId, treasuryId, systemCash, countedCash, cashVariance, userId, notes, clientUuid = null,
  } = settlement;

  const [result] = await db(conn).query(
    `INSERT INTO settlements
       (rep_id, issue_voucher_id, warehouse_id, treasury_id, settlement_date,
        system_cash, counted_cash, cash_variance, status, closed_by, closed_at, client_uuid, notes)
     VALUES (?, NULL, ?, ?, CURDATE(), ?, ?, ?, 'closed', ?, NOW(), ?, ?)`,
    [repId, warehouseId, treasuryId, systemCash, countedCash, cashVariance, userId, clientUuid, notes || null]
  );
  return result.insertId;
}

/** إعادة المحاولة بنفس client_uuid ترجع نفس التسوية بدل ترحيل جديد */
async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, rep_id, cash_variance FROM settlements WHERE client_uuid=? LIMIT 1',
    [clientUuid]
  );
  return rows[0] || null;
}

async function insertItem(item, conn) {
  const { settlementId, itemId, expectedQty, actualQty } = item;
  await db(conn).query(
    'INSERT INTO settlement_items (settlement_id, item_id, expected_qty, actual_qty) VALUES (?,?,?,?)',
    [settlementId, itemId, expectedQty, actualQty]
  );
}

async function findOwnRep(id, conn) {
  const [rows] = await db(conn).query('SELECT rep_id FROM settlements WHERE id=?', [id]);
  return rows[0] || null;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT s.*, u.name as rep_name, iv.voucher_no, w.name AS warehouse_name, tr.name AS treasury_name,
            cr.expected_amount, cr.remitted_amount, cr.status as cash_status
     FROM settlements s JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id
     LEFT JOIN issue_vouchers iv ON iv.id=s.issue_voucher_id
     LEFT JOIN warehouses w ON w.id=s.warehouse_id
     LEFT JOIN treasuries tr ON tr.id=s.treasury_id
     LEFT JOIN cash_remittances cr ON cr.id=s.cash_remittance_id WHERE s.id=?`,
    [id]
  );
  return rows[0] || null;
}

async function items(settlementId, conn) {
  const [rows] = await db(conn).query(
    `SELECT si.*, i.name FROM settlement_items si
     JOIN items i ON i.id=si.item_id WHERE si.settlement_id=?`,
    [settlementId]
  );
  return rows;
}

module.exports = {
  list,
  repSummary,
  custody,
  repCashSummary,
  repForUpdate,
  insert,
  insertItem,
  findOwnRep,
  findDetail,
  items,
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

function normalizeMoney(value, label) {
  try {
    return money.round(value, 4);
  } catch (err) {
    throw new Error(`${label} غير صالحة`);
  }
}

/**
 * تسوية يومية ذرّية: بضاعة + خزنة + قيد الفروق في transaction واحدة.
 * إعادة الإرسال بنفس client_uuid ترجع التسوية نفسها بلا أي ترحيل جديد.
 */
async function create({ repId, userId, actualCash, itemIds, actualQtys, notes, clientUuid = null }) {
  if (!repId) throw new Error('بيانات المندوب غير موجودة');
  if (actualCash === null || actualCash === undefined || String(actualCash).trim() === '') {
    throw new Error('النقدية الفعلية مطلوبة');
  }
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التسوية غير صالح');

  const ids = toArray(itemIds);
  const actQtys = toArray(actualQtys);
  if (ids.length !== actQtys.length) throw new Error('بيانات جرد الأصناف غير مكتملة');

  const seen = new Set();
  ids.forEach((id) => {
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) throw new Error('صنف غير صالح في الجرد');
    if (seen.has(itemId)) throw new Error('الصنف مكرر في نفس التسوية');
    seen.add(itemId);
  });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const replay = await findByClientUuid(clientUuid, conn);
    if (replay) {
      if (Number(replay.rep_id) !== Number(repId)) throw new Error('مفتاح الطلب مستخدم لتسوية أخرى');
      await conn.commit();
      return { id: Number(replay.id), duplicated: true };
    }

    const rep = await repForUpdate(repId, conn);
    if (!rep) throw new Error('بيانات المندوب غير موجودة');
    if (!rep.treasury_id) throw new Error('خزنة المندوب غير موجودة');
    if (!rep.warehouse_id) throw new Error('مخزن المندوب غير موجود');

    const systemCash = rep.balance || '0.0000';
    const countedCash = normalizeMoney(actualCash, 'النقدية الفعلية');
    if (money.lt(countedCash, 0)) throw new Error('النقدية الفعلية لا يمكن أن تكون سالبة');

    const cashVariance = money.sub(countedCash, systemCash);
    const hasCashDifference = !money.isZero(cashVariance);
    const reason = String(notes || '').trim().slice(0, 255);
    if (hasCashDifference && !reason) throw new Error('سبب فرق الجرد النقدي مطلوب');

    const settlementId = await insert(
      {
        repId,
        warehouseId: rep.warehouse_id,
        treasuryId: rep.treasury_id,
        systemCash,
        countedCash,
        cashVariance,
        userId,
        notes: reason,
        clientUuid: clientUuid || null,
      },
      conn
    );

    const journalLines = [];

    for (let i = 0; i < ids.length; i++) {
      const itemId = Number(ids[i]);
      let actualQty;
      try {
        actualQty = money.round(actQtys[i], 4);
      } catch (err) {
        throw new Error('الكمية الفعلية غير صحيحة');
      }
      if (money.lt(actualQty, '0')) throw new Error('الكمية الفعلية لا يمكن أن تكون سالبة');

      const row = await warehouseModel.stockForUpdate(rep.warehouse_id, itemId, conn);
      const expectedQty = money.round(row ? row.qty : '0', 4);
      const variance = money.sub(actualQty, expectedQty);
      if (!money.isZero(variance) && !reason) throw new Error('سبب فرق الجرد المخزني مطلوب');

      await insertItem({ settlementId, itemId, expectedQty, actualQty }, conn);

      if (!money.isZero(variance)) {
        const itemCost = await itemModel.accountingCost(itemId, conn);
        const value = money.mul(money.abs(variance), itemCost ? itemCost.unit_cost : '0');
        if (money.gt(value, '0')) {
          journalLines.push(money.lt(variance, '0')
            ? { accountCode: '5110', debit: value, description: 'عجز جرد مخزني' }
            : { accountCode: '1105', debit: value, description: 'زيادة جرد مخزني' });
          journalLines.push(money.lt(variance, '0')
            ? { accountCode: '1105', credit: value, description: 'عجز جرد مخزني' }
            : { accountCode: '5110', credit: value, description: 'زيادة جرد مخزني' });
        }
        await stockModel.applyMove(conn, {
          warehouseId: rep.warehouse_id,
          itemId,
          direction: money.gt(variance, '0') ? 'in' : 'out',
          qty: Number(money.abs(variance)),
          type: 'settlement_adjustment',
          refTable: 'settlements',
          refId: settlementId,
        });
      }
    }

    // مطابقة الخزنة: العجز يخرج من خزنة المندوب، الزيادة تدخل
    if (!money.isZero(cashVariance)) {
      await treasuryModel.applyTransaction(conn, {
        fromTreasuryId: money.lt(cashVariance, 0) ? rep.treasury_id : null,
        toTreasuryId: money.gt(cashVariance, 0) ? rep.treasury_id : null,
        amount: money.abs(cashVariance),
        type: 'settlement_variance',
        refTable: 'settlements',
        refId: settlementId,
        description: 'فرق جرد خزنة المندوب',
        createdBy: userId,
      });
      journalLines.push(money.lt(cashVariance, 0)
        ? { accountCode: '5110', debit: money.abs(cashVariance), description: 'عجز جرد نقدي' }
        : { accountCode: '1109', debit: cashVariance, partyType: 'rep_treasury', partyId: rep.treasury_id, description: 'زيادة جرد نقدي' });
      journalLines.push(money.lt(cashVariance, 0)
        ? { accountCode: '1109', credit: money.abs(cashVariance), partyType: 'rep_treasury', partyId: rep.treasury_id, description: 'عجز جرد نقدي' }
        : { accountCode: '5110', credit: cashVariance, description: 'زيادة جرد نقدي' });
    }

    if (journalLines.length) {
      await accountingModel.postEntry(conn, {
        entryDate: new Date(),
        description: `تسوية جرد ${settlementId}`,
        sourceType: 'settlement',
        sourceId: settlementId,
        eventType: 'variance',
        createdBy: userId,
        lines: journalLines,
      });
    }

    await conn.commit();
    return { id: settlementId, duplicated: false, cashVariance };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && clientUuid) {
      const replay = await findByClientUuid(clientUuid).catch(() => null);
      if (replay) return { id: Number(replay.id), duplicated: true };
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports.create = create;
module.exports.findByClientUuid = findByClientUuid;

