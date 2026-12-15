/** فحوص P2 قراءة فقط: قيود، عدم تكرار، مخزون، ونطاقات RBAC. */
require('dotenv').config();
const pool = require('../config/db');
const authorizationModel = require('../models/authorizationModel');
const invoicePreparationModel = require('../models/invoicePreparationModel');
const invoiceCostModel = require('../models/invoiceCostModel');
const invoiceAccountingModel = require('../models/invoiceAccountingModel');
const genericRepository = require('../models/genericRepository');
const money = require('../lib/money');

let passed = 0;
let failed = 0;
function check(name, condition, details = '') {
  if (condition) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; console.log(`  FAIL  ${name}${details ? ` — ${details}` : ''}`); }
}

async function main() {
  const [[unbalanced]] = await pool.query(`
    SELECT COUNT(*) AS c FROM (
      SELECT je.id FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
      GROUP BY je.id HAVING SUM(jl.debit) <> SUM(jl.credit)
    ) x`);
  check('كل القيود متوازنة', Number(unbalanced.c) === 0, `${unbalanced.c} غير متوازن`);

  const [[duplicates]] = await pool.query(`
    SELECT COUNT(*) AS c FROM (
      SELECT source_type, source_id, event_type FROM journal_entries
      GROUP BY source_type, source_id, event_type HAVING COUNT(*) > 1
    ) x`);
  check('لا يوجد مصدر محاسبي مكرر', Number(duplicates.c) === 0, `${duplicates.c} مصادر مكررة`);

  const [[negativeStock]] = await pool.query('SELECT COUNT(*) AS c FROM warehouse_current_stock WHERE qty < 0');
  check('لا يوجد مخزون سالب', Number(negativeStock.c) === 0, `${negativeStock.c} صفوف`);

  const own = { userId: 10, repId: 3, teamRepIds: [4], warehouseIds: [7], grants: { report: [{ scope: 'own' }] } };
  const team = { userId: 10, repId: 3, teamRepIds: [4], warehouseIds: [7], grants: { report: [{ scope: 'team' }] } };
  const all = { userId: 10, repId: 3, teamRepIds: [4], warehouseIds: [7], grants: { report: [{ scope: 'all' }] } };
  check('RBAC own يقيّد بالمندوب الحالي', JSON.stringify(authorizationModel.allowedRepIds(own, 'report')) === '[3]');
  check('RBAC team يشمل الفريق', JSON.stringify(authorizationModel.allowedRepIds(team, 'report')) === '[3,4]');
  check('RBAC all لا يفرض قائمة مندوبين', authorizationModel.allowedRepIds(all, 'report') === null);
  const scoped = authorizationModel.scopePredicate(team, 'report', { repColumn: 'rep_id' });
  check('scopePredicate يبني شرطًا parameterized', scoped.sql.includes('rep_id IN (?)') && scoped.params.length === 1);

  const pageOne = await genericRepository.listPage('users', { page: 1, pageSize: 2, columns: ['username'] });
  const pageTwo = await genericRepository.listPage('users', { page: 2, pageSize: 2, columns: ['username'] });
  check('pagination تعيد العدد الكلي وصفحتين منفصلتين',
    pageOne.total >= 4 && pageOne.rows.length === 2 && pageTwo.rows.length === 2
      && pageOne.rows[0].id !== pageTwo.rows[0].id);
  const cappedPage = await genericRepository.listPage('users', { page: 1, pageSize: 1000 });
  check('pagination تفرض حدًا أقصى لحجم الصفحة', cappedPage.pageSize === 200);

  const merged = invoicePreparationModel.mergeQuantities(['1', '1', '2'], ['2', '3', '0']);
  check('تجميع كميات الأصناف المكررة مع تجاهل الصفر', merged.get('1') === 5 && !merged.has('2'));

  const unitCosts = new Map([[1, '12.5000'], [2, '8.2500']]);
  const cogs = invoiceCostModel.totalCogs(
    [{ itemId: 1, stockQty: '2.0000' }],
    [{ itemId: 2, stockQty: '1.0000' }],
    unitCosts,
  );
  check('تكلفة البيع تشمل السطر المجاني بدقة DECIMAL', money.isZero(money.sub(cogs, '33.2500')));

  for (const paymentType of ['cash', 'credit']) {
    const lines = invoiceAccountingModel.buildSaleLines({
      paymentType, customerId: 7, treasuryId: 9, invoiceNo: 'P2-1', customerName: 'عميل اختبار',
      subtotal: '100.0000', discountTotal: '5.0000', taxTotal: '0.0000',
      grandTotal: '95.0000', cogsTotal: '33.2500',
    });
    const debit = lines.reduce((sum, line) => money.add(sum, line.debit || '0'), '0.0000');
    const credit = lines.reduce((sum, line) => money.add(sum, line.credit || '0'), '0.0000');
    check(`قيد فاتورة ${paymentType} متوازن`, money.isZero(money.sub(debit, credit)));
  }

  console.log(`\nP2 quality checks: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((err) => { console.error('P2 check failed:', err.message); process.exitCode = 1; })
  .finally(() => pool.end());
