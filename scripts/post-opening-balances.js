/**
 * القيد الافتتاحي (FR-031 / FR-032 / research.md R8).
 *
 * يهيّئ items.avg_cost من أذون الإضافة (وإلا purchase_price)، ثم يبني قيدًا
 * واحدًا source_type='opening' بتاريخ بداية أول فترة مفتوحة:
 *
 *   Debit  1103  Σ customers.balance الموجبة   (طرف customer لكل عميل)
 *   Credit 1103  Σ customers.balance السالبة   (طرف customer لكل عميل)
 *   Debit  1109  أرصدة خزائن المناديب           (طرف rep_treasury)
 *   Debit  1101  رصيد الخزنة الرئيسية
 *   Debit  1104  تقييم المخزون الرئيسي = qty × avg_cost
 *   Debit  1105  تقييم مخازن المناديب  = qty × avg_cost
 *   Credit/Debit 3102 الأرباح المحتجزة بالفرق
 *
 * يرفض التشغيل إذا وُجد أي قيد مرحّل (سكربت تشغيل مرة واحدة على قاعدة نظيفة).
 *
 * التشغيل:
 *   node scripts/post-opening-balances.js
 */
require('dotenv').config();
const pool = require('../config/db');
const money = require('../lib/money');
const accountingModel = require('../models/accountingModel');

const MAIN_CASH_ACCOUNT = '1101';
const CUSTOMERS_ACCOUNT = '1103';
const SUPPLIERS_ACCOUNT = '2101';
const MAIN_INVENTORY_ACCOUNT = '1104';
const REP_INVENTORY_ACCOUNT = '1105';
const REP_CASH_ACCOUNT = '1109';
const RETAINED_EARNINGS_ACCOUNT = '3102';

function fail(message) {
  throw new Error(message);
}

/** تهيئة متوسط التكلفة من أذون الإضافة، وإلا سعر الشراء */
async function initializeAverageCost(conn) {
  const [result] = await conn.query(`
    UPDATE items i
    LEFT JOIN (
      SELECT rvi.item_id, SUM(rvi.qty) AS qty, SUM(rvi.qty * rvi.unit_cost) AS value
      FROM receipt_voucher_items rvi
      GROUP BY rvi.item_id
    ) r ON r.item_id = i.id
    SET i.avg_cost = ROUND(
      CASE
        WHEN r.qty IS NULL OR r.qty = 0 THEN i.purchase_price
        ELSE r.value / r.qty
      END, 4)`);
  return result.affectedRows;
}

/** أول سنة مالية مفتوحة + أول فترة مفتوحة فيها */
async function findOpeningPeriod(conn) {
  const [[fiscalYear]] = await conn.query(
    `SELECT id, name, start_date FROM fiscal_years
     WHERE status = 'open' ORDER BY start_date ASC LIMIT 1`
  );
  if (!fiscalYear) fail('لا توجد سنة مالية مفتوحة');

  const [[period]] = await conn.query(
    `SELECT id, name, start_date FROM accounting_periods
     WHERE fiscal_year_id = ? AND status = 'open'
     ORDER BY start_date ASC LIMIT 1`,
    [fiscalYear.id]
  );
  if (!period) fail('لا توجد فترة محاسبية مفتوحة');

  return { fiscalYear, period, entryDate: period.start_date };
}

/** يبني سطور القيد والتقرير التشغيلي */
async function buildOpeningLines(conn) {
  const lines = [];
  const report = { customers: '0.0000', repCash: '0.0000', mainCash: '0.0000', inventory: {} };

  // 1) العملاء — كل عميل بسطر وطرف مستقل
  const [customers] = await conn.query(
    'SELECT id, name, balance FROM customers WHERE balance <> 0 ORDER BY id'
  );
  let customersDebit = '0.0000';
  let customersCredit = '0.0000';
  for (const customer of customers) {
    const balance = money.round(customer.balance, 4);
    if (money.gt(balance, '0')) {
      lines.push({
        accountCode: CUSTOMERS_ACCOUNT,
        debit: balance,
        partyType: 'customer',
        partyId: customer.id,
        description: `رصيد افتتاحي - عميل ${customer.name}`,
      });
      customersDebit = money.add(customersDebit, balance);
    } else {
      lines.push({
        accountCode: CUSTOMERS_ACCOUNT,
        credit: money.abs(balance),
        partyType: 'customer',
        partyId: customer.id,
        description: `رصيد افتتاحي دائن - عميل ${customer.name}`,
      });
      customersCredit = money.add(customersCredit, money.abs(balance));
    }
  }
  report.customers = { debit: customersDebit, credit: customersCredit };

  // 2) الموردون — الرصيد الموجب التزام دائن، والسالب رصيد مدين
  const [suppliers] = await conn.query(
    'SELECT id, name, balance FROM suppliers WHERE balance <> 0 ORDER BY id'
  );
  let suppliersDebit = '0.0000';
  let suppliersCredit = '0.0000';
  for (const supplier of suppliers) {
    const balance = money.round(supplier.balance, 4);
    const line = {
      accountCode: SUPPLIERS_ACCOUNT,
      partyType: 'supplier',
      partyId: supplier.id,
      description: `رصيد افتتاحي - مورد ${supplier.name}`,
    };
    if (money.gt(balance, '0')) {
      line.credit = balance;
      suppliersCredit = money.add(suppliersCredit, balance);
    } else {
      line.debit = money.abs(balance);
      suppliersDebit = money.add(suppliersDebit, money.abs(balance));
    }
    lines.push(line);
  }
  report.suppliers = { debit: suppliersDebit, credit: suppliersCredit };

  // 3) الخزائن — المناديب على 1109، والرئيسية على 1101
  const [treasuries] = await conn.query(
    'SELECT id, name, type, balance FROM treasuries ORDER BY type, id'
  );
  for (const treasury of treasuries) {
    const balance = money.round(treasury.balance, 4);
    if (money.isZero(balance)) continue;
    if (money.lt(balance, '0')) {
      fail(`رصيد الخزنة "${treasury.name}" سالب (${balance}). صحّح الرصيد قبل الترحيل.`);
    }
    if (treasury.type === 'rep') {
      lines.push({
        accountCode: REP_CASH_ACCOUNT,
        debit: balance,
        partyType: 'rep_treasury',
        partyId: treasury.id,
        description: `رصيد افتتاحي - خزنة مندوب ${treasury.name}`,
      });
      report.repCash = money.add(report.repCash, balance);
    } else {
      lines.push({
        accountCode: MAIN_CASH_ACCOUNT,
        debit: balance,
        description: `رصيد افتتاحي - ${treasury.name}`,
      });
      report.mainCash = money.add(report.mainCash, balance);
    }
  }

  // 4) المخزون — رفض أي كمية سالبة، ثم التقييم لكل نوع مخزن
  const [negatives] = await conn.query(
    `SELECT s.warehouse_id, s.item_id, s.qty FROM warehouse_current_stock s
     WHERE s.qty < 0`
  );
  if (negatives.length) {
    fail(`يوجد مخزون بكمية سالبة (${negatives.length} صف). صحّح الجرد قبل الترحيل.`);
  }

  const [stock] = await conn.query(
    `SELECT w.type AS warehouse_type,
            SUM(s.qty) AS total_qty,
            SUM(s.qty * COALESCE(NULLIF(i.avg_cost, 0), i.purchase_price)) AS total_value
     FROM warehouse_current_stock s
     JOIN warehouses w ON w.id = s.warehouse_id
     JOIN items i ON i.id = s.item_id
     GROUP BY w.type`
  );

  for (const row of stock) {
    const value = money.round(row.total_value, 4);
    if (money.isZero(value)) continue;
    const isMain = row.warehouse_type === 'main';
    lines.push({
      accountCode: isMain ? MAIN_INVENTORY_ACCOUNT : REP_INVENTORY_ACCOUNT,
      debit: value,
      description: isMain
        ? `رصيد افتتاحي - تقييم المخزن الرئيسي (${Number(row.total_qty)} وحدة)`
        : `رصيد افتتاحي - تقييم مخازن المناديب (${Number(row.total_qty)} وحدة)`,
    });
    report.inventory[row.warehouse_type] = value;
  }

  // 5) الفرق إلى الأرباح المحتجزة
  const totalDebit = lines
    .filter((line) => line.debit)
    .reduce((sum, line) => money.add(sum, line.debit), '0.0000');
  const totalCredit = lines
    .filter((line) => line.credit)
    .reduce((sum, line) => money.add(sum, line.credit), '0.0000');
  const difference = money.sub(totalDebit, totalCredit);
  report.difference = difference;

  if (money.gt(difference, '0')) {
    lines.push({
      accountCode: RETAINED_EARNINGS_ACCOUNT,
      credit: difference,
      description: 'رصيد افتتاحي - صافي الأصول مقابل حقوق الملكية (الفرق)',
    });
  } else if (money.lt(difference, '0')) {
    lines.push({
      accountCode: RETAINED_EARNINGS_ACCOUNT,
      debit: money.abs(difference),
      description: 'رصيد افتتاحي - صافي حقوق ملكية سالب (الفرق)',
    });
  }

  return { lines, report, difference };
}

/** جدول مطابقة بعد الترحيل: أرصدة الدفتر مقابل الأرصدة التشغيلية */
async function printReconciliation(conn, report) {
  const [balances] = await conn.query(`
    SELECT a.code,
           SUM(l.debit) AS debit,
           SUM(l.credit) AS credit
    FROM journal_lines l
    JOIN accounts a ON a.id = l.account_id
    GROUP BY a.code`);

  const byCode = new Map(balances.map((row) => [row.code, row]));
  const netDebit = (code) => {
    const row = byCode.get(code);
    if (!row) return '0.0000';
    return money.sub(row.debit, row.credit);
  };

  const [[customers]] = await conn.query('SELECT COALESCE(SUM(balance),0) AS total FROM customers');
  const [[repCash]] = await conn.query(
    "SELECT COALESCE(SUM(balance),0) AS total FROM treasuries WHERE type = 'rep'"
  );
  const [[mainCash]] = await conn.query(
    "SELECT COALESCE(SUM(balance),0) AS total FROM treasuries WHERE type = 'main'"
  );

  const [[ledger]] = await conn.query(
    'SELECT COALESCE(SUM(debit),0) AS debit, COALESCE(SUM(credit),0) AS credit FROM journal_lines'
  );

  const rows = [
    ['1103 العملاء', netDebit(CUSTOMERS_ACCOUNT), customers.total],
    ['1109 خزائن المناديب', netDebit(REP_CASH_ACCOUNT), repCash.total],
    ['1101 الخزنة الرئيسية', netDebit(MAIN_CASH_ACCOUNT), mainCash.total],
    ['1104 المخزون الرئيسي', netDebit(MAIN_INVENTORY_ACCOUNT), report.inventory.main || '0.0000'],
    ['1105 مخزون المناديب', netDebit(REP_INVENTORY_ACCOUNT), report.inventory.rep || '0.0000'],
    ['3102 الأرباح المحتجزة', money.neg(netDebit(RETAINED_EARNINGS_ACCOUNT)), report.difference],
  ];

  console.log('\nتقرير المطابقة (الدفتر مقابل الأرصدة التشغيلية):');
  console.log('  الحساب'.padEnd(30) + 'الدفتر'.padStart(18) + 'التشغيلي'.padStart(18) + '  الحالة');
  let mismatches = 0;
  for (const [label, ledgerValue, operatingValue] of rows) {
    const expected = money.round(operatingValue, 4);
    const actual = money.round(ledgerValue, 4);
    const ok = money.toUnits(actual) === money.toUnits(expected);
    if (!ok) mismatches += 1;
    console.log(
      '  ' + label.padEnd(28) + actual.padStart(18) + expected.padStart(18) + '  ' + (ok ? 'مطابق' : 'فرق')
    );
  }

  const ledgerBalanced = money.toUnits(ledger.debit) === money.toUnits(ledger.credit);
  console.log(
    `\n  إجمالي المدين ${money.round(ledger.debit, 4)} = إجمالي الدائن ${money.round(ledger.credit, 4)}`
    + (ledgerBalanced ? '  (الدفتر متوازن)' : '  (الدفتر غير متوازن!)')
  );
  if (!ledgerBalanced) mismatches += 1;

  const [[suppliers]] = await conn.query(
    'SELECT COALESCE(SUM(balance),0) AS total FROM suppliers'
  );
  rows.push(['2101 الموردون', netDebit(SUPPLIERS_ACCOUNT), money.neg(suppliers.total)]);

  return mismatches;
}

async function main() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[existing]] = await conn.query('SELECT COUNT(*) AS c FROM journal_entries');
    if (Number(existing.c) > 0) {
      fail('يوجد قيد مرحّل بالفعل. القيد الافتتاحي يُرحّل مرة واحدة فقط على قاعدة نظيفة.');
    }

    const { fiscalYear, entryDate } = await findOpeningPeriod(conn);
    const updated = await initializeAverageCost(conn);
    console.log(`تهيئة متوسط التكلفة: ${updated} صنف`);
    console.log(`القيد الافتتاحي بتاريخ ${entryDate} — ${fiscalYear.name}`);

    const { lines, report, difference } = await buildOpeningLines(conn);
    if (lines.length < 2) fail('لا توجد أرصدة افتتاحية لترحيلها');

    const { entryNo } = await accountingModel.postEntry(conn, {
      entryDate,
      description: `قيد افتتاحي - ${fiscalYear.name}`,
      sourceType: 'opening',
      sourceId: fiscalYear.id,
      eventType: 'opening',
      createdBy: null,
      lines,
    });

    await conn.commit();
    console.log(`\nتم ترحيل القيد الافتتاحي ${entryNo} بـ ${lines.length} سطر.`);
    console.log(`  فرق الأرباح المحتجزة: ${difference}`);

    const mismatches = await printReconciliation(conn, report);
    if (mismatches > 0) {
      console.error('\nتوجد فروق في المطابقة — راجع التقرير أعلاه.');
      process.exitCode = 1;
    } else {
      console.log('\nالمطابقة سليمة.');
    }
  } catch (err) {
    await conn.rollback();
    console.error('\nفشل القيد الافتتاحي:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل غير متوقع:', err.message);
  process.exit(1);
});
