/**
 * إقفال يوم المندوب: ملخص + تثبيت فقط (1.13.9 / 1.14).
 * لا يعدّل أي رصيد ولا يسجّل تسوية؛ ولا يُستخدم جدول مستقل للحفظ.
 * الدليل الوحيد للإقفال هو audit_log (entity_type='rep_day_close',
 * action='day_closed', entity_id=rep_id).
 * كل SQL هنا في طبقة النماذج فقط.
 */
const { db, pool } = require('./base');
const auditModel = require('./auditModel');
const money = require('../lib/money');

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

  const [
    visits, invoices, returns, collections, treasuryFlow, netSales,
    salesByCustomer, stockItems, returnItems,
  ] = await Promise.all([
    db(conn).query(
      `SELECT COUNT(*) AS cnt,
              COALESCE(SUM(status = 'completed'), 0) AS completed_count,
              COALESCE(SUM(status = 'open'), 0) AS open_count,
              COALESCE(SUM(status = 'scheduled'), 0) AS scheduled_count,
              COALESCE(SUM(status = 'cancelled'), 0) AS cancelled_count
         FROM visits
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
    assets.treasury_id
      ? db(conn).query(
        `SELECT
           COALESCE(SUM(CASE WHEN to_treasury_id = ? THEN amount ELSE 0 END), 0) AS collected,
           COALESCE(SUM(CASE WHEN from_treasury_id = ? THEN amount ELSE 0 END), 0) AS remitted
         FROM treasury_transactions
        WHERE transaction_date = ? AND (to_treasury_id = ? OR from_treasury_id = ?)`,
        [assets.treasury_id, assets.treasury_id, target, assets.treasury_id, assets.treasury_id]
      )
      : Promise.resolve([[{ collected: '0.0000', remitted: '0.0000' }]]),
    db(conn).query(
      `SELECT COALESCE(SUM(CASE
                 WHEN a.code = '4101' THEN jl.credit - jl.debit
                 WHEN a.code IN ('4110', '4102') THEN jl.credit - jl.debit
                 ELSE 0 END), 0) AS net_sales
         FROM journal_entries je
         JOIN journal_lines jl ON jl.journal_entry_id = je.id
         JOIN accounts a ON a.id = jl.account_id
         LEFT JOIN invoices source_invoice
           ON je.source_type = 'invoice' AND je.source_id = source_invoice.id
         LEFT JOIN journal_entries reversed_source
           ON je.source_type = 'journal_entry_reversal' AND je.source_id = reversed_source.id
         LEFT JOIN invoices reversed_invoice
           ON reversed_source.source_type = 'invoice' AND reversed_source.source_id = reversed_invoice.id
        WHERE je.entry_date = ? AND je.status IN ('posted', 'reversed')
          AND a.code IN ('4101', '4110', '4102')
          AND (source_invoice.rep_id = ? OR reversed_invoice.rep_id = ?)`,
      [target, repId, repId]
    ),
    db(conn).query(
      `SELECT c.id AS customer_id, c.name AS customer_name,
              COALESCE(SUM(t.cash_sales), 0) AS cash_sales,
              COALESCE(SUM(t.credit_sales), 0) AS credit_sales,
              COALESCE(SUM(t.cash_returns), 0) AS cash_returns,
              COALESCE(SUM(t.credit_returns), 0) AS credit_returns,
              COALESCE(SUM(t.receipts), 0) AS receipts
         FROM (
           SELECT customer_id, grand_total AS cash_sales, 0 AS credit_sales,
                  0 AS cash_returns, 0 AS credit_returns, 0 AS receipts
             FROM invoices
            WHERE rep_id = ? AND invoice_date = ? AND status <> 'cancelled' AND payment_type = 'cash'
           UNION ALL
           SELECT customer_id, 0, grand_total, 0, 0, 0
             FROM invoices
            WHERE rep_id = ? AND invoice_date = ? AND status <> 'cancelled' AND payment_type = 'credit'
           UNION ALL
           SELECT customer_id, 0, 0, grand_total, 0, 0
             FROM invoice_returns
            WHERE rep_id = ? AND return_date = ? AND status <> 'cancelled' AND refund_type = 'cash'
           UNION ALL
           SELECT customer_id, 0, 0, 0, grand_total, 0
             FROM invoice_returns
            WHERE rep_id = ? AND return_date = ? AND status <> 'cancelled' AND refund_type = 'credit'
           UNION ALL
           SELECT customer_id, 0, 0, 0, 0, amount
             FROM customer_receipts
            WHERE rep_id = ? AND receipt_date = ? AND status <> 'cancelled'
         ) t
         JOIN customers c ON c.id = t.customer_id
        GROUP BY c.id, c.name
        ORDER BY c.name`,
      [repId, target, repId, target, repId, target, repId, target, repId, target]
    ),
    assets.warehouse_id
      ? db(conn).query(
        `SELECT i.id AS item_id, i.name, i.unit, wcs.qty
           FROM warehouse_current_stock wcs
           JOIN items i ON i.id = wcs.item_id AND i.is_active = 1
          WHERE wcs.warehouse_id = ? AND wcs.qty > 0
          ORDER BY i.name`,
        [assets.warehouse_id]
      )
      : Promise.resolve([[]]),
    db(conn).query(
      `SELECT i.id AS item_id, i.name, i.unit,
              COALESCE(SUM(iri.stock_qty), 0) AS qty
         FROM invoice_returns ir
         JOIN invoice_return_items iri ON iri.invoice_return_id = ir.id
         JOIN items i ON i.id = iri.item_id
        WHERE ir.rep_id = ? AND ir.return_date = ? AND ir.status <> 'cancelled'
        GROUP BY i.id, i.name, i.unit
       HAVING qty <> 0
        ORDER BY i.name`,
      [repId, target]
    ),
  ]);

  const cashClosing = String(assets.treasury_balance ?? '0.0000');
  const cashCollected = String(treasuryFlow[0][0].collected ?? '0.0000');
  const cashRemitted = String(treasuryFlow[0][0].remitted ?? '0.0000');
  const cashOpening = money.sub(money.add(cashClosing, cashRemitted), cashCollected);
  const invoicesCash = String(invoices[0][0].cash_total ?? '0.0000');
  const invoicesCredit = String(invoices[0][0].credit_total ?? '0.0000');

  const salesRows = salesByCustomer[0].map((row) => {
    const collected = money.sub(money.add(row.cash_sales, row.receipts), row.cash_returns);
    const credit = money.sub(row.credit_sales, row.credit_returns);
    return {
      customer_id: Number(row.customer_id),
      customer_name: row.customer_name,
      collected,
      credit,
      total: money.add(collected, credit),
    };
  });
  const salesTotals = salesRows.reduce((acc, row) => ({
    collected: money.add(acc.collected, row.collected),
    credit: money.add(acc.credit, row.credit),
    total: money.add(acc.total, row.total),
  }), { collected: '0.0000', credit: '0.0000', total: '0.0000' });

  const stockRows = stockItems[0].map((row) => ({
    item_id: Number(row.item_id),
    name: row.name,
    unit: row.unit || null,
    qty: String(row.qty ?? '0.0000'),
  }));
  const goodsDue = stockRows.reduce((acc, row) => money.add(acc, row.qty), '0.0000');

  const returnRows = returnItems[0].map((row) => ({
    item_id: Number(row.item_id),
    name: row.name,
    unit: row.unit || null,
    qty: String(row.qty ?? '0.0000'),
  }));

  const closed = await findClose(repId, target, conn);
  return {
    repId: Number(repId),
    date: target,
    activities_summary: {
      visits_count: Number(visits[0][0].cnt),
      completed_visits: Number(visits[0][0].completed_count || 0),
      open_visits: Number(visits[0][0].open_count || 0),
      scheduled_visits: Number(visits[0][0].scheduled_count || 0),
      cancelled_visits: Number(visits[0][0].cancelled_count || 0),
      invoices_count: Number(invoices[0][0].cnt),
      invoices_cash: invoicesCash,
      invoices_credit: invoicesCredit,
      invoices_total: money.add(invoicesCash, invoicesCredit),
      returns_count: Number(returns[0][0].cnt),
      returns: String(returns[0][0].total ?? '0.0000'),
      collections_count: Number(collections[0][0].cnt),
      collections: String(collections[0][0].total ?? '0.0000'),
      cash_opening: cashOpening,
      cash_collected_today: cashCollected,
      cash_remitted_today: cashRemitted,
      cash_due: cashClosing,
      net_sales: String(netSales[0][0].net_sales ?? '0.0000'),
      goods_due: goodsDue,
      goods_items: stockRows.length,
    },
    sales_by_customer: salesRows,
    sales_totals: salesTotals,
    stock_items: stockRows,
    return_items: returnRows,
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

    const [[pendingVisits]] = await db(conn).query(
      `SELECT COALESCE(SUM(status = 'open'), 0) AS open_count,
              COALESCE(SUM(status = 'scheduled'), 0) AS scheduled_count
         FROM visits
        WHERE rep_id = ? AND DATE(COALESCE(visit_date, scheduled_for)) = ?`,
      [repId, target]
    );
    const openCount = Number(pendingVisits.open_count || 0);
    const scheduledCount = Number(pendingVisits.scheduled_count || 0);
    if (openCount > 0 || scheduledCount > 0) {
      if (ownsConnection) await conn.commit();
      const remaining = [];
      if (openCount > 0) remaining.push(`${openCount} زيارة مفتوحة`);
      if (scheduledCount > 0) remaining.push(`${scheduledCount} زيارة مجدولة`);
      throw operationalError(
        409,
        'VISIT_OPEN',
        `لا يمكن إقفال اليوم وفيه ${remaining.join(' و')} — أغلق كل زيارات اليوم أولاً`,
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
