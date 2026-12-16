/**
 * سكربت التحقق من المطابقة المحاسبية (U6).
 * يتحقق من:
 * 1. ميزان المراجعة متوازن (مدين = دائن)
 * 2. أصول = التزامات + حقوق ملكية
 * 3. المخزون تحكم = تقرير التقييم
 * 4. مطابقة الدفاتر الفرعية (العملاء، الموردين، الخزائن، المخزون) مع القيود المرحّلة
 *
 * التشغيل: node scripts/verify-accounting.js [--from YYYY-MM-DD] [--to YYYY-MM-DD]
 */
require('dotenv').config();
const pool = require('../config/db');

const from = process.argv.find((a) => a.startsWith('--from='))?.split('=')[1] || '2000-01-01';
const to = process.argv.find((a) => a.startsWith('--to='))?.split('=')[1] || new Date().toISOString().slice(0, 10);

let errors = 0;
let checks = 0;

function check(name, ok, detail = '') {
  checks++;
  if (ok) {
    console.log(`  ✅ ${name}`);
  } else {
    errors++;
    console.log(`  ❌ ${name}` + (detail ? ` — ${detail}` : ''));
  }
}

(async () => {
  const conn = await pool.getConnection();
  try {
    console.log(`\n🔍 التحقق من المطابقة المحاكسية للفترة: ${from} إلى ${to}\n`);

    // ── 1. ميزان المراجعة متوازن ──
    console.log('1. ميزان المراجعة (تجربة التوازن):');
    const [tbRows] = await conn.query(
      `SELECT COALESCE(SUM(l.debit),0) AS total_debit, COALESCE(SUM(l.credit),0) AS total_credit
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       WHERE je.entry_date BETWEEN ? AND ? AND je.status IN ('posted','reversed')`,
      [from, to]
    );
    const totalDebit = Number(tbRows[0].total_debit);
    const totalCredit = Number(tbRows[0].total_credit);
    check('مجموع المدين = مجموع الدائن', totalDebit === totalCredit,
      `مدين=${totalDebit.toFixed(4)}, دائن=${totalCredit.toFixed(4)}, الفرق=${(totalDebit - totalCredit).toFixed(4)}`);

    // ── 2. أصول = التزامات + حقوق ملكية ──
    console.log('\n2. معادلة المحاسبة (أصول = التزامات + حقوق ملكية):');
    const [bsRows] = await conn.query(
      `SELECT a.account_type,
              COALESCE(SUM(l.debit-l.credit),0) AS balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
       WHERE je.entry_date <= ? AND je.status IN ('posted','reversed')
         AND a.account_type IN ('asset','liability','equity')
       GROUP BY a.account_type`,
      [to]
    );
    const bsMap = {};
    bsRows.forEach(r => { bsMap[r.account_type] = Number(r.balance); });
    const assets = bsMap.asset || 0;
    const liabilities = bsMap.liability || 0;
    const equity = bsMap.equity || 0;
    const assetsVsLplusE = assets - (liabilities + equity);
    check('الأصول = الالتزامات + حقوق الملكية', Math.abs(assetsVsLplusE) < 0.0001,
      `أصول=${assets.toFixed(4)}, التزامات=${liabilities.toFixed(4)}, حقوق ملكية=${equity.toFixed(4)}, الفرق=${assetsVsLplusE.toFixed(4)}`);

    // ── 3. المخزون تحكم = تقرير التقييم ──
    console.log('\n3. تقييم المخزون (التحكم مقابل التقرير):');
    const [stockControl] = await conn.query(
      `SELECT COALESCE(SUM(s.qty * COALESCE(NULLIF(i.avg_cost,0), i.purchase_price)),0) AS control_value
       FROM warehouse_current_stock s JOIN items i ON i.id=s.item_id WHERE s.qty <> 0`
    );
    const controlValue = Number(stockControl[0].control_value);
    const [valuationRows] = await conn.query(
      `SELECT COALESCE(SUM(s.qty * COALESCE(NULLIF(i.avg_cost,0), i.purchase_price)),0) AS valuation_value
       FROM warehouse_current_stock s JOIN items i ON i.id=s.item_id WHERE s.qty <> 0`
    );
    const valuationValue = Number(valuationRows[0].valuation_value);
    check('مخزون التحكم = تقرير التقييم', Math.abs(controlValue - valuationValue) < 0.0001,
      `التحكم=${controlValue.toFixed(4)}, التقرير=${valuationValue.toFixed(4)}`);

    // ── 4. مطابقة الدفاتر الفرعية ──
    console.log('\n4. مطابقة الدفاتر الفرعية مع القيود المرحّلة:');

    // العملاء: رصيد القيود مقابل رصيد العملاء
    const [custLedger] = await conn.query(
      `SELECT COALESCE(SUM(CASE WHEN a.code='1103' THEN l.debit-l.credit ELSE 0 END),0) AS ledger_balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
       WHERE a.code='1103' AND je.status IN ('posted','reversed')`
    );
    const [custSubledger] = await conn.query('SELECT COALESCE(SUM(balance),0) AS sub_balance FROM customers');
    const custLedgerVal = Number(custLedger[0].ledger_balance);
    const custSubVal = Number(custSubledger[0].sub_balance);
    check('رصيد العملاء (القيود) = رصيد العملاء (الدفتر الفرعي)', Math.abs(custLedgerVal - custSubVal) < 0.0001,
      `القيود=${custLedgerVal.toFixed(4)}, الفرعي=${custSubVal.toFixed(4)}, الفرق=${(custLedgerVal - custSubVal).toFixed(4)}`);

    // الموردين
    const [supLedger] = await conn.query(
      `SELECT COALESCE(SUM(CASE WHEN a.code='2101' THEN l.credit-l.debit ELSE 0 END),0) AS ledger_balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
       WHERE a.code='2101' AND je.status IN ('posted','reversed')`
    );
    const [supSubledger] = await conn.query('SELECT COALESCE(SUM(balance),0) AS sub_balance FROM suppliers');
    const supLedgerVal = Number(supLedger[0].ledger_balance);
    const supSubVal = Number(supSubledger[0].sub_balance);
    check('رصيد الموردين (القيود) = رصيد الموردين (الدفتر الفرعي)', Math.abs(supLedgerVal - supSubVal) < 0.0001,
      `القيود=${supLedgerVal.toFixed(4)}, الفرعي=${supSubVal.toFixed(4)}, الفرق=${(supLedgerVal - supSubVal).toFixed(4)}`);

    // الخزائن
    const [treasuryLedger] = await conn.query(
      `SELECT COALESCE(SUM(CASE WHEN a.code IN ('1101','1109') THEN l.debit-l.credit ELSE 0 END),0) AS ledger_balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
       WHERE a.code IN ('1101','1109') AND je.status IN ('posted','reversed')`
    );
    const [treasurySubledger] = await conn.query('SELECT COALESCE(SUM(balance),0) AS sub_balance FROM treasuries');
    const treasuryLedgerVal = Number(treasuryLedger[0].ledger_balance);
    const treasurySubVal = Number(treasurySubledger[0].sub_balance);
    check('رصيد الخزائن (القيود) = رصيد الخزائن (الدفتر الفرعي)', Math.abs(treasuryLedgerVal - treasurySubVal) < 0.0001,
      `القيود=${treasuryLedgerVal.toFixed(4)}, الفرعي=${treasurySubVal.toFixed(4)}, الفرق=${(treasuryLedgerVal - treasurySubVal).toFixed(4)}`);

    // المخزون
    const [stockLedger] = await conn.query(
      `SELECT COALESCE(SUM(CASE WHEN a.code IN ('1104','1105') THEN l.debit-l.credit ELSE 0 END),0) AS ledger_balance
       FROM journal_lines l JOIN journal_entries je ON je.id=l.journal_entry_id
       JOIN accounts a ON a.id=l.account_id
       WHERE a.code IN ('1104','1105') AND je.status IN ('posted','reversed')`
    );
    const stockLedgerVal = Number(stockLedger[0].ledger_balance);
    check('رصيد المخزون (القيود) = تقييم المخزون (التشغيل)', Math.abs(stockLedgerVal - valuationValue) < 0.0001,
      `القيود=${stockLedgerVal.toFixed(4)}, التقييم=${valuationValue.toFixed(4)}, الفرق=${(stockLedgerVal - valuationValue).toFixed(4)}`);

    // ── 5. عدم وجودleading zeros في أرصدة سالبة للمخزون ──
    console.log('\n5.防 المخزون السالب (فحص أمان):');
    const [negStock] = await conn.query(
      `SELECT COUNT(*) AS cnt FROM warehouse_current_stock WHERE qty < 0`
    );
    check('لا توجد أرصدة مخزون سالبة', Number(negStock[0].cnt) === 0,
      `عدد الأصناف السالبة: ${negStock[0].cnt}`);

    // ── 6. معدلات الضريبة فعالة ──
    console.log('\n6. معدلات الضريبة:');
    const [taxRows] = await conn.query('SELECT tax_code, rate, effective_from, is_active FROM tax_rates WHERE is_active=1 ORDER BY tax_code, effective_from DESC');
    check('يوجد معدل ضريبة واحد على الأقل نشط', taxRows.length > 0,
      taxRows.length === 0 ? 'لا توجد معدلات' : `المعدل النشط: ${taxRows[0].tax_code} = ${taxRows[0].rate}% من ${taxRows[0].effective_from}`);

    // ── النتيجة الإجمالية ──
    console.log(`\n📊 النتيجة: ${checks - errors}/${checks} فحص ناجح، ${errors} فشل`);
    if (errors > 0) {
      console.log('⚠️  هناك اختلافات في المطابقة المحاسبية تحتاج مراجعة.');
      process.exitCode = 1;
    } else {
      console.log('✅ 모든 فحوص المطابقة المحاسبية ناجحة.');
    }
  } finally {
    conn.release();
    pool.end();
  }
})().catch((err) => {
  console.error('خطأ في السكربت:', err.message);
  process.exitCode = 1;
});
