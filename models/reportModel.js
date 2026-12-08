/**
 * استعلامات القراءة للداشبورد والتقارير.
 * كل دالة بترجّع صفوف أو كائن جاهز — مفيش أي عرض/تنسيق هنا.
 */
const { db } = require('./base');

// ── الداشبورد ───────────────────────────────────────────────

async function repDashboard(repId, conn) {
  const [[todaySales]] = await db(conn).query(
    `SELECT COALESCE(SUM(grand_total),0) as total, COUNT(*) as cnt FROM invoices
     WHERE rep_id = ? AND invoice_date = CURDATE() AND status='active'`,
    [repId]
  );

  const [[rep]] = await db(conn).query('SELECT warehouse_id FROM reps WHERE id=?', [repId]);

  const custody = rep
    ? (await db(conn).query(
        `SELECT i.name, wcs.qty FROM warehouse_current_stock wcs
         JOIN items i ON i.id = wcs.item_id
         WHERE wcs.warehouse_id = ? AND wcs.qty > 0
         ORDER BY i.name`,
        [rep.warehouse_id]
      ))[0]
    : [];

  const [[treasuryRow]] = await db(conn).query(
    'SELECT COALESCE(balance,0) as balance FROM treasuries WHERE rep_id=?',
    [repId]
  );

  const [[forecastStats]] = await db(conn).query(
    `SELECT
       COALESCE(SUM(status='proposed'),0) AS proposed,
       COALESCE(SUM(status='converted'),0) AS converted,
       COALESCE(SUM(status='rejected'),0) AS rejected
     FROM forecasts WHERE rep_id=?`,
    [repId]
  );

  const [[lastForecast]] = await db(conn).query(
    `SELECT forecast_date, status FROM forecasts
     WHERE rep_id=? ORDER BY id DESC LIMIT 1`,
    [repId]
  );

  return {
    todaySalesTotal: todaySales.total,
    todaySalesCount: todaySales.cnt,
    custody,
    treasuryBalance: treasuryRow ? treasuryRow.balance : 0,
    forecastProposed: forecastStats.proposed,
    forecastConverted: forecastStats.converted,
    forecastRejected: forecastStats.rejected,
    lastForecast: lastForecast || null,
  };
}

async function adminDashboard(conn) {
  const [[todayAll]] = await db(conn).query(
    `SELECT COALESCE(SUM(grand_total),0) as total, COUNT(*) as cnt FROM invoices
     WHERE invoice_date = CURDATE() AND status='active'`
  );
  const [[pendingForecast]] = await db(conn).query(
    `SELECT COUNT(*) as cnt FROM forecasts WHERE status='proposed'`
  );
  const [[openSettlements]] = await db(conn).query(
    `SELECT COUNT(*) as cnt FROM settlements WHERE status='open'`
  );
  const [[custBalance]] = await db(conn).query(
    `SELECT COALESCE(SUM(balance),0) as total FROM customers WHERE balance > 0`
  );

  return {
    todaySalesTotal: todayAll.total,
    todaySalesCount: todayAll.cnt,
    pendingForecast: pendingForecast.cnt,
    openSettlements: openSettlements.cnt,
    custBalance: custBalance.total,
  };
}

// ── التقارير ────────────────────────────────────────────────

async function salesByRep(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, COUNT(DISTINCT inv.id) as invoice_count,
            COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoices inv JOIN reps r ON r.id=inv.rep_id JOIN users u ON u.id=r.user_id
     JOIN invoice_items ii ON ii.invoice_id=inv.id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
     GROUP BY u.name ORDER BY total_value DESC`,
    [from, to]
  );
  return rows;
}

async function salesByItem(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT i.name as item_name, COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoice_items ii JOIN items i ON i.id=ii.item_id JOIN invoices inv ON inv.id=ii.invoice_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
     GROUP BY i.name ORDER BY total_value DESC`,
    [from, to]
  );
  return rows;
}

async function salesByCustomer(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT c.name as customer_name, COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id JOIN customers c ON c.id=inv.customer_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
     GROUP BY c.name ORDER BY total_value DESC`,
    [from, to]
  );
  return rows;
}

async function customerBalances(conn) {
  const [rows] = await db(conn).query(
    'SELECT name, phone, balance FROM customers WHERE balance > 0 ORDER BY balance DESC'
  );
  return rows;
}

async function repPerformance(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, f.forecast_date, i.name as item_name, fi.proposed_qty,
            fi.carried_qty,
            (fi.proposed_qty + fi.carried_qty) as requested_qty,
            COALESCE((SELECT SUM(ii.qty) FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id
                      WHERE inv.rep_id=f.rep_id AND ii.item_id=fi.item_id AND inv.invoice_date=f.forecast_date),0) as actual_sold
     FROM forecasts f JOIN reps r ON r.id=f.rep_id JOIN users u ON u.id=r.user_id
     JOIN forecast_items fi ON fi.forecast_id=f.id JOIN items i ON i.id=fi.item_id
     WHERE f.forecast_date BETWEEN ? AND ?
     ORDER BY f.forecast_date DESC`,
    [from, to]
  );
  return rows;
}

async function inventoryVariance(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, s.settlement_date, i.name as item_name, si.expected_qty, si.actual_qty, si.variance_qty
     FROM settlement_items si JOIN settlements s ON s.id=si.settlement_id
     JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id JOIN items i ON i.id=si.item_id
     WHERE s.settlement_date BETWEEN ? AND ? AND si.variance_qty <> 0
     ORDER BY s.settlement_date DESC`,
    [from, to]
  );
  return rows;
}

async function topItems(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT i.name as item_name, SUM(ii.qty) as total_qty
     FROM invoice_items ii JOIN items i ON i.id=ii.item_id JOIN invoices inv ON inv.id=ii.invoice_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
     GROUP BY i.name ORDER BY total_qty DESC LIMIT 15`,
    [from, to]
  );
  return rows;
}

async function warehouseLedger(warehouseId, from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT wt.transaction_date, i.name as item_name, wt.transaction_type, wt.direction, wt.qty
     FROM warehouse_transactions wt JOIN items i ON i.id=wt.item_id
     WHERE wt.warehouse_id = ? AND wt.transaction_date BETWEEN ? AND ?
     ORDER BY wt.transaction_date DESC, wt.id DESC`,
    [warehouseId, from, to]
  );
  return rows;
}

async function repStock(conn) {
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, w.name as warehouse_name, i.name as item_name, wcs.qty
     FROM warehouse_current_stock wcs
     JOIN warehouses w ON w.id=wcs.warehouse_id
     JOIN items i ON i.id=wcs.item_id
     LEFT JOIN reps r ON r.warehouse_id=w.id
     LEFT JOIN users u ON u.id=r.user_id
     WHERE w.type='rep' AND wcs.qty <> 0
     ORDER BY u.name, i.name`
  );
  return rows;
}

async function treasuryBalances(conn) {
  const [rows] = await db(conn).query(
    `SELECT t.name, t.type, u.name as rep_name, t.balance FROM treasuries t
     LEFT JOIN reps r ON r.id=t.rep_id LEFT JOIN users u ON u.id=r.user_id
     ORDER BY t.type, t.id`
  );
  return rows;
}

async function treasuryLedger(treasuryId, from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT tt.transaction_date, tt.transaction_type, ft.name AS from_name, tow.name AS to_name, tt.amount, tt.description
     FROM treasury_transactions tt
     LEFT JOIN treasuries ft ON ft.id=tt.from_treasury_id
     LEFT JOIN treasuries tow ON tow.id=tt.to_treasury_id
     WHERE (tt.from_treasury_id=? OR tt.to_treasury_id=?)
       AND tt.transaction_date BETWEEN ? AND ?
     ORDER BY tt.transaction_date DESC, tt.id DESC`,
    [treasuryId, treasuryId, from, to]
  );
  return rows;
}

async function salesDiscounts(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.invoice_no, inv.invoice_date, c.name as customer_name, u.name as rep_name,
            inv.subtotal, inv.discount_total, inv.grand_total, p.name as promotion_name
     FROM invoices inv
     JOIN customers c ON c.id=inv.customer_id
     JOIN reps r ON r.id=inv.rep_id JOIN users u ON u.id=r.user_id
     LEFT JOIN promotions p ON p.id=inv.promotion_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
       AND inv.discount_total > 0
     ORDER BY inv.invoice_date DESC, inv.id DESC`,
    [from, to]
  );
  return rows;
}

async function promotionUsage(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT p.name as promotion_name, p.promotion_type,
            COUNT(DISTINCT inv.id) as invoice_count,
            COALESCE(SUM(inv.discount_total),0) as total_discount,
            COALESCE((
              SELECT SUM(ii.qty) FROM invoice_items ii
              JOIN invoices i2 ON i2.id=ii.invoice_id
              WHERE ii.promotion_id=p.id AND ii.is_bonus=1
                AND i2.invoice_date BETWEEN ? AND ? AND i2.status='active'
            ),0) as bonus_qty
     FROM promotions p
     LEFT JOIN invoices inv ON inv.promotion_id=p.id
       AND inv.invoice_date BETWEEN ? AND ? AND inv.status='active'
     GROUP BY p.id
     ORDER BY invoice_count DESC, total_discount DESC`,
    [from, to, from, to]
  );
  return rows;
}

/**
 * مصفوفة فاقد البيع: صفوف = أصناف، أعمدة = مناديب (كود مخزن المندوب).
 *
 * الفاقد = الكمية المطلوبة في الفوركاست (proposed_qty + carried_qty)
 *          − المنصرف فعليًا من المخزن (issue_voucher_items لأذون بحالة issued/settled)،
 *          وبحد أدنى صفر.
 *
 * الكميات المترحّلة من فوركاست سابق بتتضاف على طلب الفوركاست الجديد، فبتتسمع في التقرير.
 *
 * بتتحسب الفوركاستات اللي خلصت دورتها:
 *   - converted + إذن الصرف اتصرف فعلاً (issued/settled)
 *   - rejected (منصرف = صفر لأنها اترفضت بالكامل)
 * الفوركاستات المقترحة (proposed) والأذون المسودة مش بتتحسب لأن النتيجة لسه مش نهائية.
 */
async function lostSalesMatrix(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT fi.item_id, i.sku AS item_code, i.name AS item_name,
            f.rep_id, w.code AS rep_code, u.name AS rep_name,
            SUM(GREATEST(fi.proposed_qty + fi.carried_qty - COALESCE(ivi.issued_qty, 0), 0)) AS lost_qty
     FROM forecasts f
     JOIN forecast_items fi ON fi.forecast_id = f.id
     JOIN items i ON i.id = fi.item_id
     JOIN reps r ON r.id = f.rep_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN warehouses w ON w.id = r.warehouse_id
     LEFT JOIN issue_vouchers iv ON iv.id = f.converted_issue_voucher_id
     LEFT JOIN (
       SELECT issue_voucher_id, item_id, SUM(qty) AS issued_qty
       FROM issue_voucher_items
       GROUP BY issue_voucher_id, item_id
     ) ivi ON ivi.issue_voucher_id = f.converted_issue_voucher_id AND ivi.item_id = fi.item_id
     WHERE f.forecast_date BETWEEN ? AND ?
       AND (
         (f.status = 'converted' AND iv.status IN ('issued','settled'))
         OR f.status = 'rejected'
       )
     GROUP BY fi.item_id, i.sku, i.name, f.rep_id, w.code, u.name`,
    [from, to]
  );

  const repMap = new Map();
  const itemMap = new Map();

  rows.forEach((r) => {
    const repKey = String(r.rep_id);
    if (!repMap.has(repKey)) {
      repMap.set(repKey, {
        id: Number(r.rep_id),
        code: r.rep_code || `REP-${r.rep_id}`,
        name: r.rep_name,
      });
    }

    const itemKey = String(r.item_id);
    if (!itemMap.has(itemKey)) {
      itemMap.set(itemKey, {
        item_id: Number(r.item_id),
        item_code: r.item_code,
        item_name: r.item_name,
        cells: {},
        total: 0,
      });
    }

    const item = itemMap.get(itemKey);
    const lost = Number(r.lost_qty || 0);
    item.cells[repKey] = (item.cells[repKey] || 0) + lost;
    item.total += lost;
  });

  const reps = [...repMap.values()].sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const items = [...itemMap.values()].sort((a, b) => a.item_name.localeCompare(b.item_name, 'ar'));

  const totals = {};
  let grandTotal = 0;
  reps.forEach((rep) => {
    const key = String(rep.id);
    totals[key] = items.reduce((sum, item) => sum + (item.cells[key] || 0), 0);
    grandTotal += totals[key];
  });

  return { reps, items, totals, grandTotal };
}

/** خيارات فلاتر التقارير (مخازن + خزائن) */
async function filterOptions(conn) {
  const [warehouses] = await db(conn).query('SELECT * FROM warehouses ORDER BY type, name');
  const [treasuries] = await db(conn).query('SELECT * FROM treasuries ORDER BY type, name');
  return { warehouses, treasuries };
}

module.exports = {
  repDashboard,
  adminDashboard,
  salesByRep,
  salesByItem,
  salesByCustomer,
  customerBalances,
  repPerformance,
  inventoryVariance,
  topItems,
  warehouseLedger,
  repStock,
  treasuryBalances,
  treasuryLedger,
  salesDiscounts,
  promotionUsage,
  lostSalesMatrix,
  filterOptions,
};
