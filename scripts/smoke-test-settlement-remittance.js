/**
 * فحص سريع للتسوية اليومية وتوريد النقدية في تطبيق الميدان (/app):
 *
 *   تسوية بفرق مخزون ونقدية → قيد متوازن + حركة مخزون وخزنة
 *   → إعادة إرسال بنفس client_uuid لا تكرر الترحيل
 *   → رفض فرق بدون سبب → طلب توريد جزئي لا يحرك النقدية
 *   → المندوب ممنوع من التأكيد → المحاسب يؤكد فيتحرك النقد + قيد 1101/1109
 *   → تأكيد مكرر يرفض (409) دون حركة ثانية.
 *
 * التشغيل بعد تشغيل السيرفر على داتابيز الاختبار:
 *   DB_NAME=van_sales_refactor BASE_URL=http://127.0.0.1:3101 node scripts/smoke-test-settlement-remittance.js
 *
 * السكربت يهيّئ بضاعة في مخزن المندوب عن طريق stockModel (نفس مسار الحركة الحقيقي)
 * حتى يبقى الـ Ledger متسقًا.
 */
const mysql = require('mysql2/promise');
const { randomUUID } = require('crypto');
const money = require('../lib/money');
const stock = require('../models/stockModel');
const { createTestClient } = require('./testClient');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const REP_USER = 'sayed.rep';
const ADMIN_USER = 'admin';
const ITEM = 1;
const SEED_QTY = 20;

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}
function eqMoney(actual, expected) {
  return actual !== null && actual !== undefined && money.isZero(money.sub(actual, expected));
}

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'van_sales_system',
    dateStrings: true,
  });

  async function q(sql, params = []) {
    const [rows] = await db.query(sql, params);
    return rows;
  }
  async function one(sql, params = []) {
    return (await q(sql, params))[0];
  }
  async function count(sql, params = []) {
    const row = await one(sql, params);
    return Number(Object.values(row)[0]);
  }
  async function stockQty(warehouseId, itemId) {
    const row = await one(
      'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=?',
      [warehouseId, itemId]
    );
    return row ? String(row.qty) : '0.00';
  }
  async function treasuryBalance(id) {
    const row = await one('SELECT balance FROM treasuries WHERE id=?', [id]);
    return row ? String(row.balance) : null;
  }
  async function entryBalanced(entryId) {
    const row = await one(
      `SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c
       FROM journal_lines WHERE journal_entry_id=?`, [entryId]
    );
    return eqMoney(row.d, row.c);
  }

  // ============================================================
  // التهيئة
  // ============================================================
  const rep = await one(
    `SELECT r.id, r.warehouse_id, t.id AS treasury_id, t.balance
     FROM reps r JOIN users u ON u.id=r.user_id
     JOIN treasuries t ON t.rep_id=r.id
     WHERE u.username=?`, [REP_USER]
  );
  check('rep fixture found', Boolean(rep), REP_USER);
  if (!rep) throw new Error('لا يوجد مندوب اختبار بصلاحيات التسوية والتوريد');

  const mainTreasury = await one("SELECT id, balance FROM treasuries WHERE type='main' ORDER BY id LIMIT 1");
  check('main treasury found', Boolean(mainTreasury));

  console.log('\n[تهيئة: بضاعة في مخزن المندوب]');
  await db.beginTransaction();
  await stock.applyMove(db, {
    warehouseId: rep.warehouse_id, itemId: ITEM, direction: 'in', qty: SEED_QTY,
    type: 'issue_in', refTable: 'smoke_test_settlement', refId: 1,
  });
  await db.commit();

  const repClient = createTestClient(BASE);
  const adminClient = createTestClient(BASE);
  check('rep login', (await repClient.login(REP_USER)).status === 302);
  check('admin login', (await adminClient.login(ADMIN_USER)).status === 302);

  console.log('\n[1. شاشة التسوية]');
  const meta = await repClient.getJson('/api/settlements/meta');
  check('GET /api/settlements/meta 200', meta.status === 200, String(meta.status));
  check('meta has stock items', Array.isArray(meta.data?.items) && meta.data.items.length > 0);
  check('meta cash = treasury balance', eqMoney(meta.data?.cash?.closingBalance, rep.balance),
    `${meta.data?.cash?.closingBalance} vs ${rep.balance}`);

  const todayFlow = await one(
    `SELECT
       COALESCE(SUM(CASE WHEN to_treasury_id=? THEN amount ELSE 0 END),0) AS inflow,
       COALESCE(SUM(CASE WHEN from_treasury_id=? THEN amount ELSE 0 END),0) AS outflow
     FROM treasury_transactions
     WHERE transaction_date=CURDATE() AND (from_treasury_id=? OR to_treasury_id=?)`,
    [rep.treasury_id, rep.treasury_id, rep.treasury_id, rep.treasury_id]
  );
  check('meta collectedToday = today inflow', eqMoney(meta.data?.cash?.collectedToday, todayFlow.inflow),
    `${meta.data?.cash?.collectedToday} vs ${todayFlow.inflow}`);
  check('meta remittedToday = today outflow', eqMoney(meta.data?.cash?.remittedToday, todayFlow.outflow),
    `${meta.data?.cash?.remittedToday} vs ${todayFlow.outflow}`);
  check('meta opening = closing + outflow - inflow',
    eqMoney(meta.data?.cash?.openingBalance,
      money.sub(money.add(meta.data?.cash?.closingBalance, todayFlow.outflow), todayFlow.inflow)),
    `${meta.data?.cash?.openingBalance}`);

  const expectedQty = await stockQty(rep.warehouse_id, ITEM);
  const startBalance = await treasuryBalance(rep.treasury_id);
  const startQty = expectedQty;

  console.log('\n[2. تسوية بفرق مخزون 2 ونقص نقدي 10]');
  const actualQty = money.sub(startQty, '2');
  const actualCash = money.sub(startBalance, '10');
  const settlementUuid = randomUUID();
  const created = await repClient.postJson('/api/settlements', {
    actual_cash: actualCash,
    notes: 'اختبار تسوية: تلف 2 وحدة وفرق خزنة',
    client_uuid: settlementUuid,
    items: [{ item_id: ITEM, actual_qty: actualQty }],
  });
  check('POST /api/settlements 201', created.status === 201, String(created.status));
  const settlementId = created.data?.id;
  check('settlement id returned', Boolean(settlementId));

  const settlementRow = settlementId
    ? await one('SELECT * FROM settlements WHERE id=?', [settlementId])
    : null;
  check('settlement row saved', Boolean(settlementRow));
  check('cash variance = -10.0000', eqMoney(settlementRow?.cash_variance, '-10'),
    String(settlementRow?.cash_variance));
  check('notes saved', Boolean(settlementRow?.notes));
  check('stock reduced by 2', eqMoney(await stockQty(rep.warehouse_id, ITEM), actualQty),
    `${await stockQty(rep.warehouse_id, ITEM)} vs ${actualQty}`);
  check('rep treasury reduced by 10', eqMoney(await treasuryBalance(rep.treasury_id), actualCash),
    `${await treasuryBalance(rep.treasury_id)} vs ${actualCash}`);

  const stockItem = await one('SELECT avg_cost, purchase_price FROM items WHERE id=?', [ITEM]);
  const unitCost = String(stockItem.avg_cost && Number(stockItem.avg_cost) ? stockItem.avg_cost : stockItem.purchase_price);
  const stockLoss = money.mul('2', unitCost);
  const settlementEntry = settlementId
    ? await one("SELECT id, entry_no FROM journal_entries WHERE source_type='settlement' AND source_id=?", [settlementId])
    : null;
  check('settlement journal entry posted', Boolean(settlementEntry));
  if (settlementEntry) {
    check('settlement entry balanced', await entryBalanced(settlementEntry.id));
    const lines = await q(
      `SELECT a.code, jl.debit, jl.credit, jl.party_type, jl.party_id
       FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id
       WHERE jl.journal_entry_id=? ORDER BY jl.line_no`, [settlementEntry.id]
    );
    const sum = (code, side) => lines.filter((l) => l.code === code)
      .reduce((acc, l) => money.add(acc, l[side]), '0.0000');
    check('1105 credited by stock shortage value', eqMoney(sum('1105', 'credit'), stockLoss),
      `${sum('1105', 'credit')} vs ${stockLoss}`);
    check('5110 debited by stock + cash shortage', eqMoney(sum('5110', 'debit'), money.add(stockLoss, '10'))
      && lines.filter((l) => l.code === '5110' && !money.isZero(l.debit)).length === 2,
      `${sum('5110', 'debit')} vs ${money.add(stockLoss, '10')}`);
    check('1109 credited by cash shortage (party rep_treasury)', eqMoney(sum('1109', 'credit'), '10')
      && lines.some((l) => l.code === '1109' && l.party_type === 'rep_treasury' && Number(l.party_id) === Number(rep.treasury_id)));
  }

  console.log('\n[3. إعادة إرسال نفس التسوية]');
  const settlementsBeforeReplay = await count('SELECT COUNT(*) c FROM settlements');
  const settlementEntriesBefore = await count(
    "SELECT COUNT(*) c FROM journal_entries WHERE source_type='settlement'"
  );
  const replay = await repClient.postJson('/api/settlements', {
    actual_cash: actualCash,
    notes: 'اختبار تسوية: تلف 2 وحدة وفرق خزنة',
    client_uuid: settlementUuid,
    items: [{ item_id: ITEM, actual_qty: actualQty }],
  });
  check('replay returns 200 duplicated', replay.status === 200 && replay.data?.duplicated === true,
    `${replay.status} ${JSON.stringify(replay.data)}`);
  check('no extra settlement row', (await count('SELECT COUNT(*) c FROM settlements')) === settlementsBeforeReplay);
  check('no extra settlement entry', (await count(
    "SELECT COUNT(*) c FROM journal_entries WHERE source_type='settlement'"
  )) === settlementEntriesBefore);
  check('stock unchanged after replay', eqMoney(await stockQty(rep.warehouse_id, ITEM), actualQty));
  check('treasury unchanged after replay', eqMoney(await treasuryBalance(rep.treasury_id), actualCash));

  console.log('\n[4. رفض فرق بدون سبب]');
  const beforeNoReason = await count('SELECT COUNT(*) c FROM settlements');
  const noReason = await repClient.postJson('/api/settlements', {
    actual_cash: money.sub(actualCash, '5'),
    notes: '',
    client_uuid: randomUUID(),
    items: [{ item_id: ITEM, actual_qty: actualQty }],
  });
  check('difference without reason rejected', noReason.status === 400, `${noReason.status} ${JSON.stringify(noReason.data)}`);
  check('no settlement saved on rejection', (await count('SELECT COUNT(*) c FROM settlements')) === beforeNoReason);
  check('treasury untouched on rejection', eqMoney(await treasuryBalance(rep.treasury_id), actualCash));

  console.log('\n[5. طلب توريد جزئي]');
  const remitBalance = await treasuryBalance(rep.treasury_id);
  const mainBefore = await treasuryBalance(mainTreasury.id);
  const remitUuid = randomUUID();
  const request = await repClient.postJson('/api/cash-remittances', {
    amount: '50',
    notes: 'توريد اختباري',
    client_uuid: remitUuid,
  });
  check('POST /api/cash-remittances 201', request.status === 201, `${request.status} ${JSON.stringify(request.data)}`);
  const remittanceId = request.data?.id;
  const remittanceRow = remittanceId
    ? await one('SELECT * FROM cash_remittances WHERE id=?', [remittanceId])
    : null;
  check('remittance pending', remittanceRow?.status === 'pending', String(remittanceRow?.status));
  check('requested amount = 50', eqMoney(remittanceRow?.expected_amount, '50'));
  check('rep treasury not moved before confirm', eqMoney(await treasuryBalance(rep.treasury_id), remitBalance));
  check('main treasury not moved before confirm', eqMoney(await treasuryBalance(mainTreasury.id), mainBefore));
  check('no journal entry before confirm', (await count(
    "SELECT COUNT(*) c FROM journal_entries WHERE source_type='cash_remittance' AND source_id=?", [remittanceId]
  )) === 0);

  console.log('\n[6. تكرار طلب التوريد بنفس المفتاح]');
  const remittancesBefore = await count('SELECT COUNT(*) c FROM cash_remittances');
  const remitReplay = await repClient.postJson('/api/cash-remittances', {
    amount: '50',
    notes: 'توريد اختباري',
    client_uuid: remitUuid,
  });
  check('replay returns 200 duplicated', remitReplay.status === 200 && remitReplay.data?.duplicated === true,
    `${remitReplay.status} ${JSON.stringify(remitReplay.data)}`);
  check('no duplicate remittance', (await count('SELECT COUNT(*) c FROM cash_remittances')) === remittancesBefore);

  console.log('\n[7. المندوب ممنوع من تأكيد الاستلام]');
  const repConfirm = await repClient.postJson(`/api/cash-remittances/${remittanceId}/confirm`, {
    received_amount: '45',
  });
  check('rep confirm forbidden (403)', repConfirm.status === 403, String(repConfirm.status));
  check('status still pending', (await one('SELECT status FROM cash_remittances WHERE id=?', [remittanceId])).status === 'pending');

  console.log('\n[8. تأكيد المحاسب بمبلغ أقل (عجز 5)]');
  const confirm = await adminClient.postJson(`/api/cash-remittances/${remittanceId}/confirm`, {
    received_amount: '45',
  });
  check('accountant confirm 200', confirm.status === 200, `${confirm.status} ${JSON.stringify(confirm.data)}`);
  check('status shortage', confirm.data?.status === 'shortage', String(confirm.data?.status));
  check('variance -5.0000', eqMoney(confirm.data?.variance, '-5'), String(confirm.data?.variance));
  check('rep treasury reduced by received 45',
    eqMoney(await treasuryBalance(rep.treasury_id), money.sub(remitBalance, '45')),
    `${await treasuryBalance(rep.treasury_id)} vs ${money.sub(remitBalance, '45')}`);
  check('main treasury increased by 45', eqMoney(await treasuryBalance(mainTreasury.id), money.add(mainBefore, '45')));

  const remittanceEntry = await one(
    "SELECT id FROM journal_entries WHERE source_type='cash_remittance' AND source_id=?", [remittanceId]
  );
  check('remittance journal entry posted', Boolean(remittanceEntry));
  if (remittanceEntry) {
    check('remittance entry balanced', await entryBalanced(remittanceEntry.id));
    const lines = await q(
      `SELECT a.code, jl.debit, jl.credit, jl.party_type, jl.party_id
       FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id
       WHERE jl.journal_entry_id=? ORDER BY jl.line_no`, [remittanceEntry.id]
    );
    const debit1101 = lines.filter((l) => l.code === '1101').reduce((a, l) => money.add(a, l.debit), '0.0000');
    const credit1109 = lines.filter((l) => l.code === '1109').reduce((a, l) => money.add(a, l.credit), '0.0000');
    check('1101 debited by received amount', eqMoney(debit1101, '45'), debit1101);
    check('1109 credited by received amount (party rep_treasury)', eqMoney(credit1109, '45')
      && lines.some((l) => l.code === '1109' && l.party_type === 'rep_treasury' && Number(l.party_id) === Number(rep.treasury_id)));
  }
  const confirmedRow = await one('SELECT * FROM cash_remittances WHERE id=?', [remittanceId]);
  check('received_by/confirmed_by saved', Boolean(confirmedRow.received_by) && Boolean(confirmedRow.confirmed_by));

  console.log('\n[9. تأكيد مكرر لا يحرك النقد مرة ثانية]');
  const repTreasuryAfter = await treasuryBalance(rep.treasury_id);
  const mainTreasuryAfter = await treasuryBalance(mainTreasury.id);
  const repeated = await adminClient.postJson(`/api/cash-remittances/${remittanceId}/confirm`, {
    received_amount: '45',
  });
  check('repeated confirm 409', repeated.status === 409, `${repeated.status} ${JSON.stringify(repeated.data)}`);
  check('no second treasury movement (rep)', eqMoney(await treasuryBalance(rep.treasury_id), repTreasuryAfter));
  check('no second treasury movement (main)', eqMoney(await treasuryBalance(mainTreasury.id), mainTreasuryAfter));
  check('a single remittance journal entry', (await count(
    "SELECT COUNT(*) c FROM journal_entries WHERE source_type='cash_remittance' AND source_id=?", [remittanceId]
  )) === 1);

  console.log('\n[10. مبلغ أكبر من الرصيد مرفوض]');
  const remittancesBeforeOver = await count('SELECT COUNT(*) c FROM cash_remittances');
  const over = await repClient.postJson('/api/cash-remittances', {
    amount: money.add(await treasuryBalance(rep.treasury_id), '1'),
    client_uuid: randomUUID(),
  });
  check('over-balance request rejected', over.status === 400, `${over.status} ${JSON.stringify(over.data)}`);
  check('no remittance saved', (await count('SELECT COUNT(*) c FROM cash_remittances')) === remittancesBeforeOver);

  console.log('\n[11. القيود المرحّلة متوازنة]');
  const unbalanced = await one(
    `SELECT COUNT(*) c FROM (
       SELECT je.id, SUM(jl.debit) d, SUM(jl.credit) cr
       FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
       WHERE je.source_type IN ('settlement','cash_remittance')
       GROUP BY je.id HAVING d <> cr
     ) t`
  );
  check('all settlement/remittance entries balanced', Number(unbalanced.c) === 0, String(unbalanced.c));

  console.log('\n[12. قوائم API حسب الصلاحية]');
  const repList = await repClient.getJson('/api/cash-remittances');
  check('rep list 200', repList.status === 200 && Array.isArray(repList.data?.rows));
  check('rep sees own remittances only', (repList.data?.rows || []).every((row) => Number(row.rep_id) === Number(rep.id)));
  const adminList = await adminClient.getJson('/api/cash-remittances?status=pending');
  check('accountant list 200', adminList.status === 200 && Array.isArray(adminList.data?.rows));
  check('pending filter respected', (adminList.data?.rows || []).every((row) => row.status === 'pending'));
  const repSettlements = await repClient.getJson('/api/settlements');
  check('rep settlements list 200', repSettlements.status === 200 && (repSettlements.data?.rows || []).length > 0);

  // ============================================================
  console.log('\n' + '='.repeat(52));
  console.log(`النتيجة: PASS=${pass}  FAIL=${fail}`);
  console.log('='.repeat(52));

  await db.end();
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nفشل الفحص:', err);
  process.exit(1);
});
