/**
 * إقفال يوم المندوب: ملخص + تثبيت فقط (1.13.9 / 1.14).
 * لا يعدّل أي رصيد ولا يسجّل تسوية؛ ولا يُستخدم جدول مستقل للحفظ.
 * الدليل الوحيد للإقفال هو audit_log (entity_type='rep_day_close',
 * action='day_closed', entity_id=rep_id).
 * كل SQL هنا في طبقة النماذج فقط.
 */
const { db, pool } = require('./base');
const auditModel = require('./auditModel');

function operationalError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.isOperational = true;
  return err;
}

async function currentDate(conn = null) {
  const [rows] = await db(conn).query('SELECT CURDATE() AS d');
  return String(rows[0].d);
}

function normalizeDate(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw operationalError(400, 'INVALID_DATE', 'التاريخ غير صالح (YYYY-MM-DD)');
  }
  return raw;
}

/** سجل إقفال اليوم (إن وُجد) */
async function findClose(repId, date, conn = null) {
  const [rows] = await db(conn).query(
    `SELECT actor_user_id, created_at, after_data
       FROM audit_log
      WHERE entity_type = 'rep_day_close' AND action = 'day_closed'
        AND entity_id = ? AND DATE(created_at) = ?
      ORDER BY id DESC LIMIT 1`,
    [repId, date]
  );
  return rows[0] || null;
}

async function isClosed(repId, date, conn = null) {
  return Boolean(await findClose(repId, date, conn));
}

/**
 * منع أي إنشاء/تعديل على يوم مقفول.
 * يُستدعى من نماذج الزيارات والفواتير والمرتجعات والتحصيلات داخل transaction.
 */
async function assertDayOpen({ repId, date = null, conn = null } = {}) {
  if (!repId) return;
  const target = date ? normalizeDate(date) : await currentDate(conn);
  if (await isClosed(repId, target, conn)) {
    throw operationalError(
      409,
      'DAY_CLOSED',
      `تم إقفال يوم ${target} — لا يمكن إنشاء أو تعديل حركات هذا اليوم`,
    );
  }
}

/** ملخص يوم المندوب (يُحسب من البيانات الحالية، لا يُخزّن) */
async function summary(repId, date, conn = null) {
  const target = normalizeDate(date);
  const [[assets]] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id, t.balance AS treasury_balance
       FROM reps r
       LEFT JOIN treasuries t ON t.rep_id = r.id AND t.is_active = 1
      WHERE r.id = ? AND r.is_active = 1`,
    [repId]
  );
  if (!assets) return null;

  const [visits, invoices, returns, collections, stock] = await Promise.all([
    db(conn).query(
      `SELECT COUNT(*) AS cnt FROM visits
        WHERE rep_id = ? AND DATE(COALESCE(visit_date, scheduled_for)) = ?`,
      [repId, target]
    ),
    db(conn).query(
      `SELECT COUNT(*) AS cnt,
              COALESCE(SUM(CASE WHEN payment_type='cash' THEN grand_total ELSE 0 END),0) AS cash_total,
              COALESCE(SUM(CASE WHEN payment_type='credit' THEN grand_total ELSE 0 END),0) AS credit_total
         FROM invoices
        WHERE rep_id = ? AND invoice_date = ? AND status <> 'cancelled'`,
      [repId, target]
    ),
    db(conn).query(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(grand_total),0) AS total
         FROM invoice_returns
        WHERE rep_id = ? AND return_date = ? AND status <> 'cancelled'`,
      [repId, target]
    ),
    db(conn).query(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS total
         FROM customer_receipts
        WHERE rep_id = ? AND receipt_date = ? AND status <> 'cancelled'`,
      [repId, target]
    ),
    assets.warehouse_id
      ? db(conn).query(
        `SELECT COUNT(*) AS items, COALESCE(SUM(qty),0) AS qty
           FROM warehouse_current_stock WHERE warehouse_id = ?`,
        [assets.warehouse_id]
      )
      : Promise.resolve([[{ items: 0, qty: '0.0000' }]]),
  ]);

  const closed = await findClose(repId, target, conn);
  return {
    repId: Number(repId),
    date: target,
    activities_summary: {
      visits_count: Number(visits[0][0].cnt),
      invoices_count: Number(invoices[0][0].cnt),
      invoices_cash: String(invoices[0][0].cash_total ?? '0.0000'),
      invoices_credit: String(invoices[0][0].credit_total ?? '0.0000'),
      returns_count: Number(returns[0][0].cnt),
      returns: String(returns[0][0].total ?? '0.0000'),
      collections_count: Number(collections[0][0].cnt),
      collections: String(collections[0][0].total ?? '0.0000'),
      cash_due: String(assets.treasury_balance ?? '0.0000'),
      goods_due: String(stock[0][0].qty ?? '0.0000'),
      goods_items: Number(stock[0][0].items || 0),
    },
    locked: Boolean(closed),
    locked_at: closed ? closed.created_at : null,
    locked_by: closed && closed.actor_user_id ? Number(closed.actor_user_id) : null,
  };
}

/** إقفال اليوم: منع التكرار + منع الزيارات المفتوحة + تسجيل في audit_log داخل transaction */
async function close({ repId, date = null, userId = null }, externalConn = null) {
  const ownsConnection = !externalConn;
  const conn = externalConn || await pool.getConnection();
  try {
    if (ownsConnection) await conn.beginTransaction();

    const target = normalizeDate(date || await currentDate(conn));
    const [[rep]] = await conn.query('SELECT id FROM reps WHERE id = ? FOR UPDATE', [repId]);
    if (!rep) throw operationalError(404, 'REP_NOT_FOUND', 'بيانات المندوب غير موجودة');

    const existing = await findClose(repId, target, conn);
    if (existing) {
      if (ownsConnection) await conn.commit();
      return { duplicated: true, day_close: await summary(repId, target, conn) };
    }

    const [[openVisits]] = await db(conn).query(
      `SELECT COUNT(*) AS cnt FROM visits
        WHERE rep_id = ? AND DATE(COALESCE(visit_date, scheduled_for)) = ? AND status = 'open'`,
      [repId, target]
    );
    if (Number(openVisits.cnt) > 0) {
      if (ownsConnection) await conn.commit();
      throw operationalError(
        409,
        'VISIT_OPEN',
        'لا يمكن إقفال اليوم وفيه زيارة مفتوحة — أغلق الزيارات أولاً',
      );
    }

    const dayClose = await summary(repId, target, conn);
    const auditId = await auditModel.record(conn, {
      actorUserId: userId,
      action: 'day_closed',
      entityType: 'rep_day_close',
      entityId: repId,
      after: { date: target, activities_summary: dayClose.activities_summary },
    });
    const [[auditRow]] = await conn.query(
      'SELECT created_at FROM audit_log WHERE id = ?', [auditId]
    );

    if (ownsConnection) await conn.commit();
    dayClose.locked = true;
    dayClose.locked_at = auditRow ? auditRow.created_at : null;
    dayClose.locked_by = userId ? Number(userId) : null;
    return { duplicated: false, day_close: dayClose };
  } catch (err) {
    if (ownsConnection) await conn.rollback();
    throw err;
  } finally {
    if (ownsConnection) conn.release();
  }
}

module.exports = {
  currentDate,
  normalizeDate,
  findClose,
  isClosed,
  assertDayOpen,
  summary,
  close,
};
