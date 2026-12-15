/**
 * خط أساس المرحلة 0 — قراءة فقط.
 *
 * يجمع أعداد المستندات والأرصدة التشغيلية وفحوص الاتساق من قاعدة محددة،
 * ويكتب النتيجة JSON حتى يمكن مقارنتها قبل/بعد أي ترحيل.
 * يتعامل مع قاعدة قديمة ناقصة جداول/أعمدة ويسجل الفروق بدل أن يتوقف.
 *
 * التشغيل:
 *   DB_NAME=van_sales_refactor node scripts/phase0-baseline.js
 *   DB_NAME=van_sales_system   node scripts/phase0-baseline.js --out docs/phase0-baseline-production.json
 *
 * لا يكتب أي شيء في قاعدة البيانات.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const money = require('../lib/money');

const DB_NAME = process.env.DB_NAME || 'van_sales_system';
const outIndex = process.argv.indexOf('--out');
const OUT_FILE = outIndex > -1 ? process.argv[outIndex + 1] : null;

const EXPECTED_TABLES = [
  'users', 'permissions', 'roles', 'role_permissions', 'user_roles', 'audit_log', 'document_sequences',
  'reps', 'warehouses', 'treasuries', 'items', 'customers', 'suppliers',
  'price_lists', 'item_prices', 'promotions',
  'forecasts', 'forecast_items', 'issue_vouchers', 'issue_voucher_items',
  'receipt_vouchers', 'receipt_voucher_items', 'return_vouchers', 'return_voucher_items',
  'transfer_vouchers', 'transfer_voucher_items', 'visits', 'invoices', 'invoice_items',
  'invoice_returns', 'invoice_return_items', 'settlements', 'settlement_items',
  'cash_remittances',
  'warehouse_current_stock', 'warehouse_transactions',
  'treasury_transactions', 'treasury_daily_closings',
  'journal_entries', 'journal_lines', 'accounts', 'fiscal_years', 'accounting_periods', 'settings',
];

const KEY_COLUMNS = {
  users: ['role'],
  items: ['avg_cost', 'purchase_price', 'unit'],
  customers: ['default_rep_id', 'price_list_id', 'balance'],
  invoices: ['visit_id', 'status', 'discount_total', 'tax_total'],
  invoice_items: ['unit_cost', 'is_bonus', 'promotion_id'],
  invoice_returns: ['visit_id', 'refund_type', 'status'],
  reps: ['supervisor_id'],
  price_lists: ['is_default'],
  journal_lines: ['party_type', 'party_id'],
};

function toMoney(value) {
  if (value === null || value === undefined) return '0.0000';
  return money.round(String(value), 4);
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: DB_NAME,
    dateStrings: true,
  });

  const report = {
    generated_at: new Date().toISOString(),
    database: DB_NAME,
    server_version: null,
    schema: { missing_tables: [], key_columns: {} },
    counts: {},
    balances: {},
    price_coverage: [],
    accounting: {},
    checks: [],
    warnings: [],
  };
  const tableSet = new Set();
  const columnSet = new Map();

  async function loadSchema() {
    const [tables] = await conn.query(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'
    );
    for (const row of tables) tableSet.add(row.name);

    const [columns] = await conn.query(
      `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`
    );
    for (const row of columns) {
      if (!columnSet.has(row.table_name)) columnSet.set(row.table_name, new Set());
      columnSet.get(row.table_name).add(row.column_name);
    }

    report.schema.missing_tables = EXPECTED_TABLES.filter((table) => !tableSet.has(table));
    for (const [table, columns] of Object.entries(KEY_COLUMNS)) {
      report.schema.key_columns[table] = {};
      for (const column of columns) {
        report.schema.key_columns[table][column] = Boolean(
          columnSet.get(table) && columnSet.get(table).has(column)
        );
      }
    }

    const [[roleColumn]] = await conn.query(
      `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
    );
    report.schema.users_role_type = roleColumn ? roleColumn.type : null;
  }

  const hasTable = (table) => tableSet.has(table);
  const hasColumn = (table, column) => Boolean(columnSet.get(table) && columnSet.get(table).has(column));
  const addCheck = (name, ok, detail, skipped = false) => {
    report.checks.push({ name, ok: skipped ? null : Boolean(ok), skipped, detail });
  };

  try {
    const [[version]] = await conn.query('SELECT VERSION() AS v');
    report.server_version = version.v;
    await loadSchema();

    // ---------- الأعداد ----------
    for (const table of EXPECTED_TABLES) {
      if (!hasTable(table)) {
        report.counts[table] = null;
        continue;
      }
      const [[row]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
      report.counts[table] = Number(row.c);
    }

    // ---------- الأرصدة ----------
    const customerRepExpr = hasColumn('customers', 'default_rep_id')
      ? 'COALESCE(SUM(default_rep_id IS NULL), 0)'
      : 'NULL';
    const [[customers]] = await conn.query(
      `SELECT COUNT(*) AS c,
              COALESCE(SUM(balance), 0) AS total,
              COALESCE(SUM(balance < 0), 0) AS negative,
              ${customerRepExpr} AS without_rep
       FROM customers`
    );
    report.balances.customers = {
      count: Number(customers.c),
      total: toMoney(customers.total),
      negative_balances: Number(customers.negative),
      without_default_rep: customers.without_rep === null ? null : Number(customers.without_rep),
    };

    const [[suppliers]] = await conn.query(
      `SELECT COUNT(*) AS c,
              COALESCE(SUM(balance), 0) AS total,
              COALESCE(SUM(balance < 0), 0) AS negative
       FROM suppliers`
    );
    report.balances.suppliers = {
      count: Number(suppliers.c),
      total: toMoney(suppliers.total),
      negative_balances: Number(suppliers.negative),
    };

    const [treasuries] = await conn.query(
      `SELECT type, COUNT(*) AS c, COALESCE(SUM(balance), 0) AS total,
              COALESCE(SUM(balance < 0), 0) AS negative
       FROM treasuries GROUP BY type ORDER BY type`
    );
    report.balances.treasuries = treasuries.map((row) => ({
      type: row.type,
      count: Number(row.c),
      total: toMoney(row.total),
      negative_balances: Number(row.negative),
    }));

    const costExpr = hasColumn('items', 'avg_cost')
      ? 'COALESCE(NULLIF(i.avg_cost, 0), i.purchase_price)'
      : 'i.purchase_price';
    const [stock] = await conn.query(
      `SELECT w.type,
              COUNT(*) AS rows_count,
              COALESCE(SUM(s.qty), 0) AS qty,
              COALESCE(SUM(s.qty * ${costExpr}), 0) AS value
       FROM warehouse_current_stock s
       JOIN warehouses w ON w.id = s.warehouse_id
       JOIN items i ON i.id = s.item_id
       GROUP BY w.type ORDER BY w.type`
    );
    report.balances.stock = stock.map((row) => ({
      warehouse_type: row.type,
      rows: Number(row.rows_count),
      qty: toMoney(row.qty),
      value: toMoney(row.value),
      valuation_basis: hasColumn('items', 'avg_cost') ? 'avg_cost_then_purchase_price' : 'purchase_price_only',
    }));

    const invoiceStatusExpr = hasColumn('invoices', 'status')
      ? "COALESCE(SUM(status = 'cancelled'), 0)"
      : '0';
    const invoiceDiscountExpr = hasColumn('invoices', 'discount_total')
      ? 'COALESCE(SUM(discount_total), 0)'
      : '0';
    const invoiceTaxExpr = hasColumn('invoices', 'tax_total') ? 'COALESCE(SUM(tax_total), 0)' : '0';
    const [[invoices]] = await conn.query(
      `SELECT COUNT(*) AS c,
              COALESCE(SUM(grand_total), 0) AS total,
              ${invoiceDiscountExpr} AS discounts,
              ${invoiceTaxExpr} AS tax,
              ${invoiceStatusExpr} AS cancelled
       FROM invoices`
    );
    report.balances.invoices = {
      count: Number(invoices.c),
      grand_total: toMoney(invoices.total),
      discounts: toMoney(invoices.discounts),
      tax: toMoney(invoices.tax),
      cancelled: Number(invoices.cancelled),
    };

    const returnStatusExpr = hasColumn('invoice_returns', 'status')
      ? "COALESCE(SUM(status = 'cancelled'), 0)"
      : '0';
    const [[returns]] = await conn.query(
      `SELECT COUNT(*) AS c, COALESCE(SUM(grand_total), 0) AS total,
              ${returnStatusExpr} AS cancelled
       FROM invoice_returns`
    );
    report.balances.invoice_returns = {
      count: Number(returns.c),
      grand_total: toMoney(returns.total),
      cancelled: Number(returns.cancelled),
    };

    if (hasTable('journal_lines')) {
      const [[journal]] = await conn.query(
        `SELECT COUNT(*) AS c, COALESCE(SUM(debit), 0) AS debit,
                COALESCE(SUM(credit), 0) AS credit
         FROM journal_lines`
      );
      report.balances.journal_lines = {
        count: Number(journal.c),
        debit: toMoney(journal.debit),
        credit: toMoney(journal.credit),
        difference: toMoney(money.sub(journal.debit, journal.credit)),
      };
    } else {
      report.balances.journal_lines = null;
    }

    // ---------- تغطية شرائح الأسعار ----------
    if (hasTable('price_lists') && hasTable('item_prices')) {
      const [coverage] = await conn.query(
        `SELECT pl.id, pl.name, pl.code,
                COUNT(DISTINCT i.id) AS active_items,
                COUNT(DISTINCT ip.item_id) AS priced_items
         FROM price_lists pl
         CROSS JOIN items i
         LEFT JOIN item_prices ip ON ip.price_list_id = pl.id AND ip.item_id = i.id
         WHERE i.is_active = 1
         GROUP BY pl.id, pl.name, pl.code
         ORDER BY pl.id`
      );
      report.price_coverage = coverage.map((row) => ({
        id: Number(row.id),
        name: row.name,
        code: row.code,
        active_items: Number(row.active_items),
        priced_items: Number(row.priced_items),
        missing: Number(row.active_items) - Number(row.priced_items),
      }));
    }

    // ---------- المحاسبة ----------
    if (hasTable('fiscal_years') && hasTable('accounting_periods')) {
      const [years] = await conn.query(
        `SELECT id, name, start_date, end_date, status FROM fiscal_years ORDER BY start_date`
      );
      const [periods] = await conn.query(
        `SELECT COUNT(*) AS c, COALESCE(SUM(status = 'closed'), 0) AS closed
         FROM accounting_periods`
      );
      const [[firstOpenPeriod]] = await conn.query(
        `SELECT p.name, p.start_date, p.end_date, fy.name AS fiscal_year
         FROM accounting_periods p
         JOIN fiscal_years fy ON fy.id = p.fiscal_year_id
         WHERE p.status = 'open' ORDER BY p.start_date LIMIT 1`
      );
      const [settings] = hasTable('settings')
        ? await conn.query(
            `SELECT setting_key, setting_value, effective_from
             FROM settings ORDER BY setting_key, effective_from`
          )
        : [[]];
      report.accounting = {
        fiscal_years: years.map((row) => ({
          id: Number(row.id),
          name: row.name,
          start_date: row.start_date,
          end_date: row.end_date,
          status: row.status,
        })),
        periods: { count: Number(periods.c), closed: Number(periods.closed) },
        first_open_period: firstOpenPeriod
          ? {
              name: firstOpenPeriod.name,
              start_date: firstOpenPeriod.start_date,
              end_date: firstOpenPeriod.end_date,
              fiscal_year: firstOpenPeriod.fiscal_year,
            }
          : null,
        settings: settings.map((row) => ({
          key: row.setting_key,
          value: row.setting_value,
          effective_from: row.effective_from,
        })),
      };
    }

    // ---------- الفحوص ----------
    const [[negativeStock]] = await conn.query(
      'SELECT COUNT(*) AS c FROM warehouse_current_stock WHERE qty < 0'
    );
    addCheck('لا يوجد رصيد مخزون سالب', Number(negativeStock.c) === 0, `${negativeStock.c} صف`);

    if (hasTable('warehouse_transactions')) {
      const [[stockMismatch]] = await conn.query(
        `SELECT COUNT(*) AS c FROM (
           SELECT s.warehouse_id, s.item_id
           FROM warehouse_current_stock s
           LEFT JOIN (
             SELECT warehouse_id, item_id,
                    SUM(CASE WHEN direction = 'in' THEN qty ELSE -qty END) AS ledger_qty
             FROM warehouse_transactions
             GROUP BY warehouse_id, item_id
           ) m ON m.warehouse_id = s.warehouse_id AND m.item_id = s.item_id
           WHERE ABS(s.qty - COALESCE(m.ledger_qty, 0)) > 0.0001
           UNION ALL
           SELECT m.warehouse_id, m.item_id
           FROM (
             SELECT warehouse_id, item_id,
                    SUM(CASE WHEN direction = 'in' THEN qty ELSE -qty END) AS ledger_qty
             FROM warehouse_transactions
             GROUP BY warehouse_id, item_id
           ) m
           LEFT JOIN warehouse_current_stock s
             ON s.warehouse_id = m.warehouse_id AND s.item_id = m.item_id
           WHERE s.warehouse_id IS NULL AND ABS(m.ledger_qty) > 0.0001
         ) x`
      );
      addCheck(
        'رصيد المخزن اللحظي = مجموع حركات المخزن',
        Number(stockMismatch.c) === 0,
        `${stockMismatch.c} زوج (مخزن/صنف) مختلف`
      );
    } else {
      addCheck('رصيد المخزن اللحظي = مجموع حركات المخزن', null, 'جدول الحركات غير موجود', true);
    }

    const [[negativeTreasury]] = await conn.query(
      'SELECT COUNT(*) AS c FROM treasuries WHERE balance < 0'
    );
    addCheck('لا يوجد رصيد خزنة سالب', Number(negativeTreasury.c) === 0, `${negativeTreasury.c} خزنة`);

    if (hasTable('treasury_transactions')) {
      const [[treasuryMismatch]] = await conn.query(
        `SELECT COUNT(*) AS c FROM (
           SELECT t.id
           FROM treasuries t
           LEFT JOIN (
             SELECT treasury_id, SUM(amount) AS ledger_amount FROM (
               SELECT to_treasury_id AS treasury_id, amount FROM treasury_transactions
               WHERE to_treasury_id IS NOT NULL
               UNION ALL
               SELECT from_treasury_id AS treasury_id, -amount FROM treasury_transactions
               WHERE from_treasury_id IS NOT NULL
             ) moves GROUP BY treasury_id
           ) m ON m.treasury_id = t.id
           WHERE ABS(t.balance - COALESCE(m.ledger_amount, 0)) > 0.0001
         ) x`
      );
      addCheck(
        'رصيد الخزنة اللحظي = مجموع حركات الخزنة',
        Number(treasuryMismatch.c) === 0,
        `${treasuryMismatch.c} خزنة مختلفة`
      );
    } else {
      addCheck('رصيد الخزنة اللحظي = مجموع حركات الخزنة', null, 'جدول الحركات غير موجود', true);
    }

    if (hasTable('journal_lines') && hasTable('journal_entries')) {
      const [[journalMismatch]] = await conn.query(
        `SELECT COUNT(*) AS c FROM (
           SELECT journal_entry_id
           FROM journal_lines
           GROUP BY journal_entry_id
           HAVING ABS(SUM(debit) - SUM(credit)) > 0.0001
         ) x`
      );
      addCheck('كل قيد يومي متوازن', Number(journalMismatch.c) === 0, `${journalMismatch.c} قيد غير متوازن`);

      const [[duplicateJournals]] = await conn.query(
        `SELECT COUNT(*) AS c FROM (
           SELECT source_type, source_id, event_type
           FROM journal_entries
           GROUP BY source_type, source_id, event_type
           HAVING COUNT(*) > 1
         ) x`
      );
      addCheck(
        'لا يوجد ترحيل مكرر لنفس المصدر',
        Number(duplicateJournals.c) === 0,
        `${duplicateJournals.c} مصدر مكرر`
      );
    } else {
      addCheck('كل قيد يومي متوازن', null, 'جداول القيود غير موجودة', true);
      addCheck('لا يوجد ترحيل مكرر لنفس المصدر', null, 'جداول القيود غير موجودة', true);
    }

    if (hasTable('invoice_items') && hasColumn('invoices', 'status')) {
      const [[invoiceTotals]] = await conn.query(
        `SELECT COUNT(*) AS c FROM invoices i
         LEFT JOIN (
           SELECT invoice_id, SUM(line_total) AS lines_total
           FROM invoice_items GROUP BY invoice_id
         ) l ON l.invoice_id = i.id
         WHERE i.status = 'active'
           AND ABS(i.grand_total - COALESCE(l.lines_total, 0)) > 0.0001`
      );
      addCheck(
        'إجمالي الفاتورة = مجموع سطورها',
        Number(invoiceTotals.c) === 0,
        `${invoiceTotals.c} فاتورة مختلفة`
      );
    } else {
      addCheck('إجمالي الفاتورة = مجموع سطورها', null, 'الجدول/العمود غير موجود', true);
    }

    const completeList = report.price_coverage.find((list) => list.missing === 0);
    addCheck(
      'شريحة واحدة على الأقل تغطي كل الأصناف النشطة',
      Boolean(completeList),
      completeList ? `${completeList.name} (${completeList.code})` : 'لا توجد شريحة مكتملة'
    );

    // ---------- تحذيرات وبيانات ناقصة لا توقف التشغيل ----------
    if (hasTable('journal_entries') && hasColumn('invoices', 'status')) {
      const [[unposted]] = await conn.query(
        `SELECT COUNT(*) AS c FROM invoices i
         LEFT JOIN journal_entries je
           ON je.source_type = 'invoice' AND je.source_id = i.id
         WHERE i.status = 'active' AND je.id IS NULL`
      );
      report.warnings.push({
        code: 'invoices_without_journal',
        message: 'فواتير نشطة بلا قيد محاسبي (متوقع قبل بدء الترحيل المحاسبي)',
        count: Number(unposted.c),
      });
    }

    if (hasColumn('items', 'avg_cost') && hasTable('warehouse_current_stock')) {
      const [[zeroCost]] = await conn.query(
        `SELECT COUNT(*) AS c FROM items i
         WHERE i.is_active = 1 AND i.avg_cost = 0
           AND EXISTS (
             SELECT 1 FROM warehouse_current_stock s
             WHERE s.item_id = i.id AND s.qty > 0
           )`
      );
      report.warnings.push({
        code: 'stock_items_without_cost',
        message: 'أصناف عليها مخزون ومتوسط تكلفتها صفر (سيُقيَّم بسعر الشراء مؤقتًا)',
        count: Number(zeroCost.c),
      });
    }

    if (hasColumn('invoice_items', 'unit_cost') && hasColumn('invoice_items', 'is_bonus')) {
      const [[zeroCostLines]] = await conn.query(
        `SELECT COUNT(*) AS c FROM invoice_items ii
         JOIN invoices i ON i.id = ii.invoice_id
         WHERE i.status = 'active' AND ii.unit_cost = 0 AND ii.is_bonus = 0`
      );
      report.warnings.push({
        code: 'invoice_lines_without_cost',
        message: 'سطور فواتير نشطة بلا لقطة تكلفة (COGS = 0)',
        count: Number(zeroCostLines.c),
      });
    }

    if (report.schema.missing_tables.length) {
      report.warnings.push({
        code: 'missing_tables',
        message: 'جداول موجودة في schema.sql وغير موجودة في القاعدة',
        count: report.schema.missing_tables.length,
        tables: report.schema.missing_tables,
      });
    }

    // ---------- الإخراج ----------
    const failed = report.checks.filter((check) => check.ok === false);
    const skipped = report.checks.filter((check) => check.skipped);
    console.log(`قاعدة البيانات: ${DB_NAME} (${report.server_version})`);
    console.log(
      `الفحوص: ${report.checks.length - failed.length - skipped.length} ناجح، ` +
        `${failed.length} فاشل، ${skipped.length} متوقف`
    );
    for (const check of report.checks) {
      const label = check.skipped ? 'SKIP' : check.ok ? 'OK  ' : 'FAIL';
      console.log(`  ${label} ${check.name} — ${check.detail}`);
    }
    for (const warning of report.warnings) {
      console.log(`  تنبيه: ${warning.message} (${warning.count})`);
    }

    if (OUT_FILE) {
      const full = path.isAbsolute(OUT_FILE) ? OUT_FILE : path.join(process.cwd(), OUT_FILE);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, JSON.stringify(report, null, 2) + '\n', 'utf8');
      console.log(`\nتم حفظ التقرير: ${full}`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('فشل إنتاج خط الأساس:', err.message);
  process.exit(1);
});
