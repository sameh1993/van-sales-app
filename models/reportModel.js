/**
 * ╪º╪│╪¬╪╣┘ä╪º┘à╪º╪¬ ╪º┘ä┘é╪▒╪º╪í╪⌐ ┘ä┘ä╪»╪º╪┤╪¿┘ê╪▒╪» ┘ê╪º┘ä╪¬┘é╪º╪▒┘è╪▒.
 * ┘â┘ä ╪»╪º┘ä╪⌐ ╪¿╪¬╪▒╪¼┘æ╪╣ ╪╡┘ü┘ê┘ü ╪ú┘ê ┘â╪º╪ª┘å ╪¼╪º┘ç╪▓ ΓÇö ┘à┘ü┘è╪┤ ╪ú┘è ╪╣╪▒╪╢/╪¬┘å╪│┘è┘é ┘ç┘å╪º.
 */
const { db } = require('./base');

function repFilter(column, repIds) {
  if (repIds === null || repIds === undefined) return { sql: '', params: [] };
  if (!repIds.length) return { sql: ' AND 1=0', params: [] };
  return { sql: ` AND ${column} IN (?)`, params: [repIds] };
}

function pagination(opts = {}) {
  const page = Math.max(1, Number.parseInt(opts.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, Number.parseInt(opts.pageSize, 10) || 100));
  return { sql: ' LIMIT ? OFFSET ?', params: [pageSize, (page - 1) * pageSize] };
}

// ΓöÇΓöÇ ╪º┘ä╪»╪º╪┤╪¿┘ê╪▒╪» ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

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

/** ┘à┘ä╪«╪╡ ╪¬╪╖╪¿┘è┘é ╪º┘ä┘à┘å╪»┘ê╪¿╪¢ ╪º┘ä╪ú╪▒╪╡╪»╪⌐ ╪º┘ä┘à╪º┘ä┘è╪⌐ ┘à╪╡╪»╪▒┘ç╪º ╪º┘ä┘é┘è┘ê╪» ╪º┘ä┘à╪▒╪¡┘æ┘ä╪⌐╪î ┘ê╪º┘ä┘à╪«╪▓┘ê┘å ┘â┘à┘è╪º╪¬ ╪¬╪┤╪║┘è┘ä┘è╪⌐. */
async function repFieldDashboard(repId, conn) {
  const [[assets]] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id, t.balance AS treasury_cash_balance
       FROM reps r LEFT JOIN treasuries t ON t.rep_id = r.id
      WHERE r.id = ? AND r.is_active = 1`,
    [repId]
  );
  if (!assets) return null;

  const [stockRows, stockCountRows, cashResult, salesResult, invoiceResult] = await Promise.all([
    db(conn).query(
      `SELECT i.id, i.name, i.unit, wcs.qty, i.sale_price
         FROM warehouse_current_stock wcs
         JOIN items i ON i.id = wcs.item_id AND i.is_active = 1
        WHERE wcs.warehouse_id = ? AND wcs.qty > 0
        ORDER BY i.name LIMIT 8`,
      [assets.warehouse_id]
    ),
    db(conn).query(
      `SELECT COUNT(*) AS item_count FROM warehouse_current_stock wcs
         JOIN items i ON i.id = wcs.item_id AND i.is_active = 1
        WHERE wcs.warehouse_id = ? AND wcs.qty > 0`,
      [assets.warehouse_id]
    ),
    assets.treasury_id
      ? db(conn).query(
        `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.journal_entry_id
           JOIN accounts a ON a.id = jl.account_id
          WHERE a.code = '1109' AND jl.party_type = 'rep_treasury'
            AND jl.party_id = ? AND je.status IN ('posted', 'reversed')`,
        [assets.treasury_id]
      )
      : Promise.resolve([[{ balance: '0.0000' }]]),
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
        WHERE je.entry_date = CURDATE() AND je.status IN ('posted', 'reversed')
          AND a.code IN ('4101', '4110', '4102')
          AND (source_invoice.rep_id = ? OR reversed_invoice.rep_id = ?)`,
      [repId, repId]
    ),
    db(conn).query(
      `SELECT COUNT(DISTINCT inv.id) AS invoice_count
         FROM invoices inv
         JOIN journal_entries je ON je.source_type = 'invoice' AND je.source_id = inv.id
        WHERE inv.rep_id = ? AND inv.invoice_date = CURDATE()
          AND je.event_type = 'sale' AND je.status = 'posted'`,
      [repId]
    ),
  ]);

  return {
    warehouseId: Number(assets.warehouse_id),
    treasuryId: assets.treasury_id ? Number(assets.treasury_id) : null,
    stockItemCount: Number(stockCountRows[0][0].item_count),
    stockItems: stockRows[0].slice(0, 8).map((row) => ({
      id: Number(row.id),
      name: row.name,
      unit: row.unit,
      qty: String(row.qty),
      unitPrice: String(row.sale_price ?? '0'),
    })),
    treasuryBalance: String(cashResult[0][0]?.balance ?? '0.0000'),
    treasuryCashBalance: String(assets.treasury_cash_balance ?? '0.0000'),
    todayNetSales: String(salesResult[0][0].net_sales ?? '0.0000'),
    todayInvoiceCount: Number(invoiceResult[0][0].invoice_count),
  };
}

/** ┘à╪»┘è┘ê┘å┘è╪⌐ ╪╣┘à┘ä╪º╪í ╪º┘ä┘à┘å╪»┘ê╪¿ ┘à┘å ╪»┘ü╪¬╪▒ ╪º┘ä╪ú╪│╪¬╪º╪░ ╪º┘ä┘ü╪▒╪╣┘è╪î ┘ä╪º ┘à┘å customers.balance. */
/** ╪º┘ä┘à╪»┘è┘ê┘å┘è╪⌐ ╪º┘ä┘à┘ü╪╡┘æ┘ä╪⌐ ╪¿╪º┘ä┘à┘å╪»┘ê╪¿ = ┘ü┘ê╪º╪¬┘è╪▒┘ç ┘ç┘ê ┘ü┘é╪╖ (1.12.4 / 1.12.9). */
async function repCustomerDebts(repIdOrIds, { page = 1, pageSize = 50, search = '' } = {}, conn) {
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(pageSize, 10) || 50));
  const offset = (currentPage - 1) * limit;
  const needle = String(search || '').trim();
  const searchSql = needle ? ' AND c.name LIKE ?' : '';
  const repIds = Array.isArray(repIdOrIds)
    ? repIdOrIds
    : (repIdOrIds === null || repIdOrIds === undefined ? null : [repIdOrIds]);
  if (Array.isArray(repIds) && !repIds.length) {
    return { rows: [], total: 0, totalBalance: '0.0000', page: currentPage, pageSize: limit };
  }
  const scope = repFilter('inv.rep_id', repIds);
  const baseParams = [...scope.params, ...(needle ? [`%${needle}%`] : [])];

  const [rows] = await db(conn).query(
    `SELECT c.id, c.name, c.phone,
            COALESCE(SUM(inv.remaining_amount), 0) AS balance
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
      WHERE inv.status = 'active'
        AND inv.payment_type = 'credit'${scope.sql}
        AND inv.remaining_amount > 0${searchSql}
      GROUP BY c.id, c.name, c.phone
      ORDER BY balance DESC, c.name
      LIMIT ? OFFSET ?`,
    [...baseParams, limit, offset]
  );
  const [[aggregate]] = await db(conn).query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(balance), 0) AS total_balance FROM (
       SELECT c.id, COALESCE(SUM(inv.remaining_amount), 0) AS balance
         FROM invoices inv
         JOIN customers c ON c.id = inv.customer_id
        WHERE inv.status = 'active'
          AND inv.payment_type = 'credit'${scope.sql}
          AND inv.remaining_amount > 0${searchSql}
        GROUP BY c.id
     ) debtors`,
    baseParams
  );
  return {
    rows,
    total: Number(aggregate.total),
    totalBalance: String(aggregate.total_balance),
    page: currentPage,
    pageSize: limit,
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

// ΓöÇΓöÇ ╪º┘ä╪¬┘é╪º╪▒┘è╪▒ ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

async function salesByRep(from, to, conn, opts = {}) {
  const scope = repFilter('inv.rep_id', opts.repIds);
  const page = pagination(opts);
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, COUNT(DISTINCT inv.id) as invoice_count,
            COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoices inv JOIN reps r ON r.id=inv.rep_id JOIN users u ON u.id=r.user_id
     JOIN invoice_items ii ON ii.invoice_id=inv.id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
     GROUP BY r.id, u.name ORDER BY total_value DESC${page.sql}`,
    [from, to, ...scope.params, ...page.params]
  );
  const [[count]] = await db(conn).query(
    `SELECT COUNT(*) AS total FROM (
       SELECT r.id FROM invoices inv JOIN reps r ON r.id=inv.rep_id JOIN users u ON u.id=r.user_id
       JOIN invoice_items ii ON ii.invoice_id=inv.id
       WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
       GROUP BY r.id
     ) grouped_rows`,
    [from, to, ...scope.params],
  );
  return { rows, total: Number(count.total) };
}

async function salesByItem(from, to, conn, opts = {}) {
  const scope = repFilter('inv.rep_id', opts.repIds);
  const page = pagination(opts);
  const [rows] = await db(conn).query(
    `SELECT i.name as item_name, COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoice_items ii JOIN items i ON i.id=ii.item_id JOIN invoices inv ON inv.id=ii.invoice_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
     GROUP BY i.id, i.name ORDER BY total_value DESC${page.sql}`,
    [from, to, ...scope.params, ...page.params]
  );
  const [[count]] = await db(conn).query(
    `SELECT COUNT(*) AS total FROM (
       SELECT ii.item_id FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id
       WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
       GROUP BY ii.item_id
     ) grouped_rows`,
    [from, to, ...scope.params],
  );
  return { rows, total: Number(count.total) };
}

async function salesByCustomer(from, to, conn, opts = {}) {
  const scope = repFilter('inv.rep_id', opts.repIds);
  const page = pagination(opts);
  const [rows] = await db(conn).query(
    `SELECT c.name as customer_name, COALESCE(SUM(ii.qty),0) as total_qty, COALESCE(SUM(ii.line_total),0) as total_value
     FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id JOIN customers c ON c.id=inv.customer_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
     GROUP BY c.id, c.name ORDER BY total_value DESC${page.sql}`,
    [from, to, ...scope.params, ...page.params]
  );
  const [[count]] = await db(conn).query(
    `SELECT COUNT(*) AS total FROM (
       SELECT inv.customer_id FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id
       WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
       GROUP BY inv.customer_id
     ) grouped_rows`,
    [from, to, ...scope.params],
  );
  return { rows, total: Number(count.total) };
}

async function customerBalances(conn, opts = {}) {
  const scope = repFilter('inv.rep_id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT c.name, c.phone, COALESCE(SUM(inv.remaining_amount), 0) AS balance
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
      WHERE inv.status = 'active'
        AND inv.payment_type = 'credit'
        AND inv.remaining_amount > 0${scope.sql}
      GROUP BY c.id, c.name, c.phone
      ORDER BY balance DESC, c.name`,
    scope.params
  );
  return rows;
}

async function repPerformance(from, to, conn, opts = {}) {
  const scope = repFilter('f.rep_id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, f.forecast_date, i.name as item_name, fi.proposed_qty,
            fi.carried_qty,
            (fi.proposed_qty + fi.carried_qty) as requested_qty,
            COALESCE((SELECT SUM(ii.qty) FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id
                      WHERE inv.rep_id=f.rep_id AND ii.item_id=fi.item_id AND inv.invoice_date=f.forecast_date),0) as actual_sold
     FROM forecasts f JOIN reps r ON r.id=f.rep_id JOIN users u ON u.id=r.user_id
     JOIN forecast_items fi ON fi.forecast_id=f.id JOIN items i ON i.id=fi.item_id
     WHERE f.forecast_date BETWEEN ? AND ?${scope.sql}
     ORDER BY f.forecast_date DESC`,
    [from, to, ...scope.params]
  );
  return rows;
}

async function inventoryVariance(from, to, conn, opts = {}) {
  const scope = repFilter('s.rep_id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, s.settlement_date, i.name as item_name, si.expected_qty, si.actual_qty, si.variance_qty
     FROM settlement_items si JOIN settlements s ON s.id=si.settlement_id
     JOIN reps r ON r.id=s.rep_id JOIN users u ON u.id=r.user_id JOIN items i ON i.id=si.item_id
     WHERE s.settlement_date BETWEEN ? AND ? AND si.variance_qty <> 0${scope.sql}
     ORDER BY s.settlement_date DESC`,
    [from, to, ...scope.params]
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
    `SELECT wt.transaction_date, i.name as item_name, wt.transaction_type, wt.direction, wt.qty,
       COALESCE((SELECT SUM(CASE WHEN b.direction='in' THEN b.qty ELSE -b.qty END)
         FROM warehouse_transactions b WHERE b.warehouse_id=wt.warehouse_id AND b.item_id=wt.item_id AND b.transaction_date < ?),0) AS opening_qty,
       COALESCE((SELECT SUM(CASE WHEN b.direction='in' THEN b.qty ELSE -b.qty END)
         FROM warehouse_transactions b WHERE b.warehouse_id=wt.warehouse_id AND b.item_id=wt.item_id AND b.transaction_date <= ?),0) AS closing_qty
     FROM warehouse_transactions wt JOIN items i ON i.id=wt.item_id
     WHERE wt.warehouse_id = ? AND wt.transaction_date BETWEEN ? AND ?
     ORDER BY wt.transaction_date DESC, wt.id DESC`,
    [from, to, warehouseId, from, to]
  );
  return rows;
}

async function repStock(conn, opts = {}) {
  const scope = repFilter('r.id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT u.name as rep_name, w.name as warehouse_name, i.name as item_name, wcs.qty
     FROM warehouse_current_stock wcs
     JOIN warehouses w ON w.id=wcs.warehouse_id
     JOIN items i ON i.id=wcs.item_id
     LEFT JOIN reps r ON r.warehouse_id=w.id
     LEFT JOIN users u ON u.id=r.user_id
     WHERE w.type='rep' AND wcs.qty <> 0${scope.sql}
     ORDER BY u.name, i.name`,
    scope.params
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

async function salesDiscounts(from, to, conn, opts = {}) {
  const scope = repFilter('inv.rep_id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT inv.invoice_no, inv.invoice_date, c.name as customer_name, u.name as rep_name,
            inv.subtotal, inv.discount_total, inv.grand_total, p.name as promotion_name
     FROM invoices inv
     JOIN customers c ON c.id=inv.customer_id
     JOIN reps r ON r.id=inv.rep_id JOIN users u ON u.id=r.user_id
     LEFT JOIN promotions p ON p.id=inv.promotion_id
     WHERE inv.invoice_date BETWEEN ? AND ? AND inv.status='active'${scope.sql}
       AND inv.discount_total > 0
     ORDER BY inv.invoice_date DESC, inv.id DESC`,
    [from, to, ...scope.params]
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
 * ┘à╪╡┘ü┘ê┘ü╪⌐ ┘ü╪º┘é╪» ╪º┘ä╪¿┘è╪╣: ╪╡┘ü┘ê┘ü = ╪ú╪╡┘å╪º┘ü╪î ╪ú╪╣┘à╪»╪⌐ = ┘à┘å╪º╪»┘è╪¿ (┘â┘ê╪» ┘à╪«╪▓┘å ╪º┘ä┘à┘å╪»┘ê╪¿).
 *
 * ╪º┘ä┘ü╪º┘é╪» = ╪º┘ä┘â┘à┘è╪⌐ ╪º┘ä┘à╪╣╪¬┘à╪»╪⌐ ┘ü┘è ╪º┘ä┘ü┘ê╪▒┘â╪º╪│╪¬
 *          ΓêÆ ╪º┘ä┘à┘å╪╡╪▒┘ü ┘ü╪╣┘ä┘è┘ï╪º ┘à┘å ╪º┘ä┘à╪«╪▓┘å (issue_voucher_items ┘ä╪ú╪░┘ê┘å ╪¿╪¡╪º┘ä╪⌐ issued/settled)╪î
 *          ┘ê╪¿╪¡╪» ╪ú╪»┘å┘ë ╪╡┘ü╪▒.
 *
 * ╪º┘ä┘â┘à┘è╪º╪¬ ╪º┘ä┘à╪¬╪▒╪¡┘æ┘ä╪⌐ ┘à┘å ┘ü┘ê╪▒┘â╪º╪│╪¬ ╪│╪º╪¿┘é ╪¿╪¬╪¬╪╢╪º┘ü ╪╣┘ä┘ë ╪╖┘ä╪¿ ╪º┘ä┘ü┘ê╪▒┘â╪º╪│╪¬ ╪º┘ä╪¼╪»┘è╪»╪î ┘ü╪¿╪¬╪¬╪│┘à╪╣ ┘ü┘è ╪º┘ä╪¬┘é╪▒┘è╪▒.
 *
 * ╪¿╪¬╪¬╪¡╪│╪¿ ╪º┘ä┘ü┘ê╪▒┘â╪º╪│╪¬╪º╪¬ ╪º┘ä┘ä┘è ╪«┘ä╪╡╪¬ ╪»┘ê╪▒╪¬┘ç╪º:
 *   - converted + ╪Ñ╪░┘å ╪º┘ä╪╡╪▒┘ü ╪º╪¬╪╡╪▒┘ü ┘ü╪╣┘ä╪º┘ï (issued/settled)
 *   - rejected (┘à┘å╪╡╪▒┘ü = ╪╡┘ü╪▒ ┘ä╪ú┘å┘ç╪º ╪º╪¬╪▒┘ü╪╢╪¬ ╪¿╪º┘ä┘â╪º┘à┘ä)
 * ╪º┘ä┘ü┘ê╪▒┘â╪º╪│╪¬╪º╪¬ ╪º┘ä┘à┘é╪¬╪▒╪¡╪⌐ (proposed) ┘ê╪º┘ä╪ú╪░┘ê┘å ╪º┘ä┘à╪│┘ê╪»╪⌐ ┘à╪┤ ╪¿╪¬╪¬╪¡╪│╪¿ ┘ä╪ú┘å ╪º┘ä┘å╪¬┘è╪¼╪⌐ ┘ä╪│┘ç ┘à╪┤ ┘å┘ç╪º╪ª┘è╪⌐.
 */
async function lostSalesMatrix(from, to, conn, opts = {}) {
  const scope = repFilter('f.rep_id', opts.repIds);
  const [rows] = await db(conn).query(
    `SELECT fi.item_id, i.sku AS item_code, i.name AS item_name,
            f.rep_id, w.code AS rep_code, u.name AS rep_name,
            SUM(GREATEST(
              CASE WHEN f.status = 'rejected'
                THEN fi.proposed_qty + fi.carried_qty
                ELSE COALESCE(fi.approved_qty, 0)
              END - COALESCE(ivi.issued_qty, 0), 0
            )) AS lost_qty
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
       WHERE f.forecast_date BETWEEN ? AND ?${scope.sql}
       AND (
         (f.status = 'converted' AND iv.status IN ('issued','settled'))
         OR f.status = 'rejected'
       )
     GROUP BY fi.item_id, i.sku, i.name, f.rep_id, w.code, u.name`,
    [from, to, ...scope.params]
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

/** ╪«┘è╪º╪▒╪º╪¬ ┘ü┘ä╪º╪¬╪▒ ╪º┘ä╪¬┘é╪º╪▒┘è╪▒ (┘à╪«╪º╪▓┘å + ╪«╪▓╪º╪ª┘å) */
async function filterOptions(conn) {
  const [warehouses] = await db(conn).query('SELECT * FROM warehouses ORDER BY type, name');
  const [treasuries] = await db(conn).query('SELECT * FROM treasuries ORDER BY type, name');
  return { warehouses, treasuries };
}

/** ┘à┘è╪▓╪º┘å ╪º┘ä┘à╪▒╪º╪¼╪╣╪⌐ ┘à┘å ╪º┘ä┘é┘è┘ê╪» ╪º┘ä┘à╪▒╪¡┘ä╪⌐ ┘ü┘é╪╖. */
async function trialBalance(opts, conn) {
  const from = (opts && opts.from) || '2000-01-01';
  const to = (opts && opts.to) || '2099-12-31';
  const [rows] = await db(conn).query(
    `SELECT a.code, a.name, a.account_type, a.normal_balance,
            COALESCE(SUM(l.debit),0) AS debit, COALESCE(SUM(l.credit),0) AS credit,
            COALESCE(SUM(l.debit-l.credit),0) AS balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
      WHERE je.entry_date BETWEEN ? AND ? AND je.status IN ('posted','reversed')
      GROUP BY a.id, a.code, a.name, a.account_type, a.normal_balance ORDER BY a.code`, [from, to]
  );
  const [[totals]] = await db(conn).query(
    `SELECT COALESCE(SUM(l.debit),0) AS totalDebit, COALESCE(SUM(l.credit),0) AS totalCredit
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
      WHERE je.entry_date BETWEEN ? AND ? AND je.status IN ('posted','reversed')`, [from, to]
  );
  return {
    rows,
    totalDebit: String(totals.totalDebit),
    totalCredit: String(totals.totalCredit),
  };
}

/** إحصائيات الخزينة: رصيد وإجمالي movements */
async function treasuryStats(opts, conn) {
  const fromDate = (opts && opts.from) || '2000-01-01';
  const toDate = (opts && opts.to) || '2099-12-31';

  // رصيد الخزنة الرئيسية من القيود (حساب 1101)
  const [mainTreasury] = await db(conn).query(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.journal_entry_id
       JOIN accounts a ON a.id = jl.account_id
      WHERE a.code = '1101' AND je.status IN ('posted','reversed')
        AND je.entry_date BETWEEN ? AND ?`, [fromDate, toDate]
  );

  // رصيد خزائن المناديب من القيود (حساب 1109)
  const [repTreasury] = await db(conn).query(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS balance
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.journal_entry_id
       JOIN accounts a ON a.id = jl.account_id
      WHERE a.code = '1109' AND je.status IN ('posted','reversed')
        AND je.entry_date BETWEEN ? AND ?`, [fromDate, toDate]
  );

  // إجمالي المدفوعات من خزائن المناديب
  const [totalPaid] = await db(conn).query(
    `SELECT COALESCE(SUM(jl.credit - jl.debit), 0) AS totalPaid
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.journal_entry_id
       JOIN accounts a ON a.id = jl.account_id
      WHERE a.code = '1109' AND je.status IN ('posted','reversed')
        AND je.entry_date BETWEEN ? AND ?`, [fromDate, toDate]
  );

  // إجمالي الإيداعات (المحصولات) لخزائن المناديب
  const [totalCollected] = await db(conn).query(
    `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS totalCollected
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.journal_entry_id
       JOIN accounts a ON a.id = jl.account_id
      WHERE a.code = '1109' AND je.status IN ('posted','reversed')
        AND je.entry_date BETWEEN ? AND ?`, [fromDate, toDate]
  );

  // حركةtransactions dernière 20
  const [recentTxns] = await db(conn).query(
    `SELECT tt.id, tt.transaction_type, tt.amount, tt.transaction_date, tt.description,
            u.name AS created_by_name,
            CASE WHEN tt.from_treasury_id IS NOT NULL THEN (SELECT name FROM treasuries WHERE id = tt.from_treasury_id)
                 WHEN tt.to_treasury_id IS NOT NULL THEN (SELECT name FROM treasuries WHERE id = tt.to_treasury_id)
            END AS treasury_name
       FROM treasury_transactions tt
       LEFT JOIN users u ON u.id = tt.created_by
      ORDER BY tt.id DESC LIMIT 20`
  );

  // إغلاقات اليومية الأخيرة
  const [recentClosings] = await db(conn).query(
    `SELECT tdc.*, u.name AS closed_by_name FROM treasury_daily_closings tdc
     LEFT JOIN users u ON u.id = tdc.closed_by
     ORDER BY tdc.closing_date DESC LIMIT 10`
  );

  return {
    mainTreasuryBalance: String(mainTreasury[0]?.balance || 0),
    repTreasuryBalance: String(repTreasury[0]?.balance || 0),
    totalPaid: String(totalPaid[0]?.totalPaid || 0),
    totalCollected: String(totalCollected[0]?.totalCollected || 0),
    recentTxns,
    recentClosings,
  };
}

async function activeReps(repIds = null, conn) {
  let sql = `SELECT r.id, u.name, w.code AS rep_code
               FROM reps r
               JOIN users u ON u.id = r.user_id
               LEFT JOIN warehouses w ON w.id = r.warehouse_id
              WHERE r.is_active = 1 AND u.is_active = 1`;
  const params = [];
  if (Array.isArray(repIds) && repIds.length > 0) {
    sql += ` AND r.id IN (?)`;
    params.push(repIds);
  }
  sql += ` ORDER BY u.name`;
  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function incomeStatement(from, to, conn) {
  const [rows] = await db(conn).query(
    `SELECT a.code, a.name, a.account_type,
            COALESCE(SUM(l.debit),0) AS debit, COALESCE(SUM(l.credit),0) AS credit,
            COALESCE(SUM(l.credit-l.debit),0) AS net
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
      WHERE je.entry_date BETWEEN ? AND ? AND je.status IN ('posted','reversed')
        AND a.account_type IN ('revenue','expense')
      GROUP BY a.id, a.code, a.name, a.account_type ORDER BY a.code`, [from, to]
  );
  return rows;
}

async function balanceSheet(asOf, conn) {
  const [rows] = await db(conn).query(
    `SELECT a.code, a.name, a.account_type,
            COALESCE(SUM(l.debit),0) AS debit, COALESCE(SUM(l.credit),0) AS credit,
            COALESCE(SUM(l.debit-l.credit),0) AS balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
      WHERE je.entry_date <= ? AND je.status IN ('posted','reversed')
        AND a.account_type IN ('asset','liability','equity')
      GROUP BY a.id, a.code, a.name, a.account_type ORDER BY a.code`, [asOf]
  );
  return rows;
}

async function inventoryValuation(conn) {
  const [rows] = await db(conn).query(
    `SELECT w.id AS warehouse_id, w.name AS warehouse_name, w.type AS warehouse_type,
            i.id AS item_id, i.name AS item_name, s.qty,
            COALESCE(NULLIF(i.avg_cost,0), i.purchase_price) AS unit_cost,
            s.qty * COALESCE(NULLIF(i.avg_cost,0), i.purchase_price) AS value
       FROM warehouse_current_stock s JOIN warehouses w ON w.id=s.warehouse_id
       JOIN items i ON i.id=s.item_id WHERE s.qty <> 0 ORDER BY w.name, i.name`
  );
  return rows;
}

async function subledgerReconciliation(conn) {
  const [rows] = await db(conn).query(`
    SELECT a.code, a.name,
      COALESCE(SUM(CASE WHEN a.code='1103' THEN l.debit-l.credit
                        WHEN a.code IN ('1101','1109','1104','1105') THEN l.debit-l.credit
                        WHEN a.code='2101' THEN l.credit-l.debit ELSE 0 END),0) AS ledger_balance
    FROM accounts a LEFT JOIN journal_lines l ON l.account_id=a.id
    LEFT JOIN journal_entries je ON je.id=l.journal_entry_id AND je.status IN ('posted','reversed')
    WHERE a.code IN ('1101','1103','1104','1105','1109','2101')
    GROUP BY a.id, a.code, a.name ORDER BY a.code`);
  const [[customers]] = await db(conn).query('SELECT COALESCE(SUM(balance),0) AS value FROM customers');
  const [[suppliers]] = await db(conn).query('SELECT COALESCE(SUM(balance),0) AS value FROM suppliers');
  const [[treasuries]] = await db(conn).query('SELECT COALESCE(SUM(balance),0) AS value FROM treasuries');
  const [[stock]] = await db(conn).query(`
    SELECT COALESCE(SUM(s.qty*COALESCE(NULLIF(i.avg_cost,0),i.purchase_price)),0) AS value
      FROM warehouse_current_stock s JOIN items i ON i.id=s.item_id`);
  return { rows, operating: { customers: customers.value, suppliers: suppliers.value, treasuries: treasuries.value, inventory: stock.value } };
}


// ── US8-10: تقارير كشوف الحساب والأعمار والربح ───────────────────────────────

function agingBucket(days) {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  if (days <= 180) return '91-180';
  return '181+';
}

/** كشف حساب عميل من القيود المرحلة */
async function customerStatement(customerId, opts, conn) {
  const from = (opts && opts.from) || '2000-01-01';
  const to = (opts && opts.to) || '2099-12-31';
  const [rows] = await db(conn).query(`SELECT je.entry_no, je.entry_date, je.description,
           jl.line_no, a.code as account_code, a.name as account_name,
           jl.debit, jl.credit, jl.party_type, jl.party_id,
           c.name as customer_name
    FROM journal_entries je
    JOIN journal_lines jl ON jl.journal_entry_id = je.id
    JOIN accounts a ON a.id = jl.account_id
    LEFT JOIN customers c ON c.id = jl.party_id AND jl.party_type = 'customer'
    WHERE je.status IN ('posted','reversed')
      AND jl.party_type = 'customer'
      AND jl.party_id = ?
      AND je.entry_date >= ?
      AND je.entry_date <= ?
    ORDER BY je.entry_date DESC, je.id DESC`, [customerId, from, to]);
  return rows;
}

/** كشف حساب مورد من القيود المرحلة */
async function supplierStatement(supplierId, opts, conn) {
  const from = (opts && opts.from) || '2000-01-01';
  const to = (opts && opts.to) || '2099-12-31';
  const [rows] = await db(conn).query(`SELECT je.entry_no, je.entry_date, je.description,
           jl.line_no, a.code as account_code, a.name as account_name,
           jl.debit, jl.credit, jl.party_type, jl.party_id,
           s.name as supplier_name
    FROM journal_entries je
    JOIN journal_lines jl ON jl.journal_entry_id = je.id
    JOIN accounts a ON a.id = jl.account_id
    LEFT JOIN suppliers s ON s.id = jl.party_id AND jl.party_type = 'supplier'
    WHERE je.status IN ('posted','reversed')
      AND jl.party_type = 'supplier'
      AND jl.party_id = ?
      AND je.entry_date >= ?
      AND je.entry_date <= ?
    ORDER BY je.entry_date DESC, je.id DESC`, [supplierId, from, to]);
  return rows;
}

/** كشف حساب مندوب (خزنة مندوب) من القيود المرحلة */
async function repStatement(repId, opts, conn) {
  const from = (opts && opts.from) || '2000-01-01';
  const to = (opts && opts.to) || '2099-12-31';
  const [rows] = await db(conn).query(`SELECT je.entry_no, je.entry_date, je.description,
           jl.line_no, a.code as account_code, a.name as account_name,
           jl.debit, jl.credit, jl.party_type, jl.party_id
    FROM journal_entries je
    JOIN journal_lines jl ON jl.journal_entry_id = je.id
    JOIN accounts a ON a.id = jl.account_id
    WHERE je.status IN ('posted','reversed')
      AND jl.party_type = 'rep_treasury'
      AND jl.party_id = ?
      AND je.entry_date >= ?
      AND je.entry_date <= ?
    ORDER BY je.entry_date DESC, je.id DESC`, [repId, from, to]);
  return rows;
}

/** أعمار ديون العملاء (AR Aging) من الفواتير المفتوحة */
async function arAging(opts, conn) {
  const date = (opts && opts.asOf) || new Date().toISOString().slice(0, 10);
  const [rows] = await db(conn).query(`SELECT i.id, i.invoice_no, i.customer_id, c.name as customer_name, i.rep_id,
           i.grand_total, i.paid_amount, i.remaining_amount, i.invoice_date
    FROM invoices i
    LEFT JOIN customers c ON c.id = i.customer_id
    WHERE i.status = 'active' AND i.payment_type = 'credit' AND i.remaining_amount > 0
      AND i.invoice_date <= ?
    ORDER BY i.invoice_date DESC`, [date]);
  return rows.map(r => {
    const days = Math.max(0, Math.floor((new Date(date) - new Date(r.invoice_date)) / 86400000));
    return {
      customerId: r.customer_id,
      customerName: r.customer_name,
      invoiceNo: r.invoice_no,
      grandTotal: r.grand_total,
      paidAmount: r.paid_amount,
      remainingAmount: r.remaining_amount,
      invoiceDate: r.invoice_date,
      daysOutstanding: days,
      agingBucket: agingBucket(days),
    };
  });
}

/** تقرير الربح والخسارة التفصيلي من القيود المرحلة */
async function incomeStatementDetailed(opts, conn) {
  const from = (opts && opts.from) || '2000-01-01';
  const to = (opts && opts.to) || '2099-12-31';
  const [rows] = await db(conn).query(`SELECT je.entry_no, je.entry_date, je.description,
           a.code as account_code, a.name as account_name,
           jl.debit, jl.credit,
           CASE WHEN a.normal_balance = 'debit' THEN (jl.debit - jl.credit) ELSE (jl.credit - jl.debit) END as amount,
           CASE WHEN a.account_type = 'revenue' THEN 'revenue' ELSE 'expense' END as line_type
    FROM journal_entries je
    JOIN journal_lines jl ON jl.journal_entry_id = je.id
    JOIN accounts a ON a.id = jl.account_id
    WHERE je.status IN ('posted','reversed')
      AND a.account_type IN ('revenue','expense')
      AND je.entry_date >= ?
      AND je.entry_date <= ?
    ORDER BY je.entry_date DESC, je.id DESC`, [from, to]);
  return rows;
}

module.exports = {
  customerStatement,
  supplierStatement,
  repStatement,
  arAging,
  incomeStatementDetailed,
  repDashboard,
  repFieldDashboard,
  repCustomerDebts,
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
  activeReps,
  trialBalance,
  incomeStatement,
  balanceSheet,
  inventoryValuation,
  subledgerReconciliation,
  treasuryStats,
};
