/** Transactional P2 scenarios. Refuses to mutate a database without a _test suffix. */
require('dotenv').config();
const pool = require('../config/db');
const money = require('../lib/money');
const invoiceModel = require('../models/invoiceModel');
const collectionModel = require('../models/collectionModel');
const receiptVoucherModel = require('../models/receiptVoucherModel');
const returnService = require('../services/returnService');
const stockModel = require('../models/stockModel');
const treasuryModel = require('../models/treasuryModel');
const accountingModel = require('../models/accountingModel');

const databaseName = process.env.DB_NAME || '';
if (!/_test$/i.test(databaseName)) {
  throw new Error('P2 financial workflows require DB_NAME ending with _test');
}

let passed = 0;
let failed = 0;
let currentPeriodId = null;
let currentPeriodWasClosed = false;

function check(label, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

async function one(sql, params = []) {
  return (await query(sql, params))[0] || null;
}

async function count(sql, params = []) {
  const row = await one(sql, params);
  return Number(row.count);
}

async function setupRepStock(repWarehouseId, itemId, qty, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await stockModel.applyMove(conn, {
      warehouseId: repWarehouseId, itemId, direction: 'in', qty,
      type: 'issue_in', refTable: 'p2_test_fixture', refId: 1, createdBy: userId,
    });
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function openMainCash(mainTreasuryId, userId, today) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await treasuryModel.applyTransaction(conn, {
      toTreasuryId: mainTreasuryId, amount: '1000.0000', type: 'p2_test_opening',
      refTable: 'p2_test_fixture', refId: 2, description: 'رصيد اختبار P2', createdBy: userId,
    });
    await accountingModel.postEntry(conn, {
      entryDate: today, description: 'رصيد اختبار P2', sourceType: 'p2_test_fixture', sourceId: 2,
      eventType: 'opening_cash', createdBy: userId,
      lines: [
        { accountCode: '1101', debit: '1000.0000' },
        { accountCode: '3102', credit: '1000.0000' },
      ],
    });
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function main() {
  try {
    const [[{ today }]] = await pool.query('SELECT CURDATE() AS today');
    const rep = await one(`SELECT r.id AS rep_id, r.warehouse_id, u.id AS user_id, rt.id AS treasury_id
      FROM reps r JOIN users u ON u.id=r.user_id JOIN treasuries rt ON rt.rep_id=r.id
      WHERE u.username='sayed.rep' AND r.is_active=1`);
    const keeper = await one("SELECT id FROM users WHERE username='hossam.wk'");
    const customer = await one('SELECT id FROM customers WHERE id=3 AND is_active=1');
    const mainTreasury = await one("SELECT id FROM treasuries WHERE type='main' ORDER BY id LIMIT 1");
    if (!rep || !keeper || !customer || !mainTreasury) throw new Error('قاعدة الاختبار لا تحتوي بيانات seed المطلوبة');

    await setupRepStock(rep.warehouse_id, 3, 100, rep.user_id);
    await openMainCash(mainTreasury.id, keeper.id, today);

    // Cash and credit invoices, followed by one receipt allocated across both credit invoices.
    const cashBefore = await one('SELECT balance FROM treasuries WHERE id=?', [rep.treasury_id]);
    const cashInvoice = await invoiceModel.create({
      repId: rep.rep_id, userId: rep.user_id, customerId: customer.id,
      paymentType: 'cash', itemIds: [3], qtys: [2],
    });
    const creditOne = await invoiceModel.create({
      repId: rep.rep_id, userId: rep.user_id, customerId: customer.id,
      paymentType: 'credit', itemIds: [3], qtys: [2],
    });
    const creditTwo = await invoiceModel.create({
      repId: rep.rep_id, userId: rep.user_id, customerId: customer.id,
      paymentType: 'credit', itemIds: [3], qtys: [3],
    });
    const cashAfter = await one('SELECT balance FROM treasuries WHERE id=?', [rep.treasury_id]);
    check('فاتورة الكاش تسجل القيد وتزيد خزنة المندوب',
      money.isZero(money.sub(money.sub(cashAfter.balance, cashBefore.balance), cashInvoice.totals.grand_total)));
    check('فاتورة الآجل تصدر لكل منها قيدًا',
      await count(`SELECT COUNT(*) AS count FROM journal_entries
        WHERE source_type='invoice' AND event_type='sale' AND source_id IN (?,?)`,
      [creditOne.invoiceId, creditTwo.invoiceId]) === 2);

    const collectionAmount = money.add(creditOne.totals.grand_total, creditTwo.totals.grand_total);
    const receipt = await collectionModel.create({
      repId: rep.rep_id, userId: rep.user_id, customerId: customer.id, visitId: null,
      amount: collectionAmount,
      allocations: [
        { invoiceId: creditOne.invoiceId, amount: creditOne.totals.grand_total },
        { invoiceId: creditTwo.invoiceId, amount: creditTwo.totals.grand_total },
      ],
      notes: 'P2 distributed receipt',
    });
    const [[receiptEntry]] = await pool.query(`SELECT id FROM journal_entries
      WHERE source_type='customer_receipt' AND source_id=? AND event_type='collection'`, [receipt.id]);
    check('تحصيل موزع على فاتورتين ينتج قيدًا واحدًا', Boolean(receiptEntry));
    check('قيد التحصيل متوازن', await count(`SELECT COUNT(*) AS count FROM (
      SELECT je.id FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
      WHERE je.id=? GROUP BY je.id HAVING SUM(jl.debit)<>SUM(jl.credit)
    ) bad`, [receiptEntry?.id || 0]) === 0);
    check('توزيع التحصيل أغلق رصيد الفاتورتين', await count(`SELECT COUNT(*) AS count FROM invoices
      WHERE id IN (?,?) AND payment_status='paid'`, [creditOne.invoiceId, creditTwo.invoiceId]) === 2);

    // Credit and cash purchases, then a supplier return against the purchase cost.
    const supplierBefore = await one('SELECT balance FROM suppliers WHERE id=2');
    const creditPurchase = await receiptVoucherModel.create({
      warehouseId: 1, supplierId: 2, paymentType: 'credit', userId: keeper.id,
      lines: [{ itemId: 3, qty: 10, unitCost: '30.0000' }],
    });
    const supplierAfterPurchase = await one('SELECT balance FROM suppliers WHERE id=2');
    check('شراء آجل يرفع رصيد المورد ويصدر قيدًا',
      money.gt(money.sub(supplierAfterPurchase.balance, supplierBefore.balance), '0')
      && await count(`SELECT COUNT(*) AS count FROM journal_entries
        WHERE source_type='receipt_voucher' AND event_type='purchase'
          AND description LIKE ?`, [`%${creditPurchase}%`]) === 1);

    const cashPurchase = await receiptVoucherModel.create({
      warehouseId: 1, supplierId: 1, paymentType: 'cash', userId: keeper.id,
      lines: [{ itemId: 3, qty: 5, unitCost: '30.0000' }],
    });
    check('شراء نقدي يسجل حركة خزنة وقيدًا', await count(`SELECT COUNT(*) AS count FROM journal_entries
      WHERE source_type='receipt_voucher' AND event_type='purchase' AND description LIKE ?`, [`%${cashPurchase}%`]) === 1);

    const supplierBeforeReturn = await one('SELECT balance FROM suppliers WHERE id=2');
    const returnNo = await returnService.create({
      warehouseId: 1, returnType: 'production_defect', supplierId: 2,
      notes: 'P2 supplier return', userId: keeper.id, lines: [{ itemId: 3, qty: 1 }],
    });
    const supplierAfterReturn = await one('SELECT balance FROM suppliers WHERE id=2');
    check('مرتجع المورد يخفض الدائن ويصدر قيدًا',
      money.lt(supplierAfterReturn.balance, supplierBeforeReturn.balance)
      && await count(`SELECT COUNT(*) AS count FROM journal_entries
        WHERE source_type='return_voucher' AND event_type='return' AND description LIKE ?`, [`%${returnNo}%`]) === 1);

    // Mid-transaction failure after receipt header insertion must leave no document behind.
    const receiptCountBefore = await count('SELECT COUNT(*) AS count FROM receipt_vouchers');
    let rollbackRejected = false;
    try {
      await receiptVoucherModel.create({
        warehouseId: 1, supplierId: 2, paymentType: 'credit', userId: keeper.id,
        lines: [{ itemId: 999999, qty: 1, unitCost: '1.0000' }],
      });
    } catch (_) { rollbackRejected = true; }
    check('الفشل بعد إنشاء رأس الشراء يعمل rollback كاملًا', rollbackRejected
      && await count('SELECT COUNT(*) AS count FROM receipt_vouchers') === receiptCountBefore);

    // Idempotency and reversal must create one immutable reversing journal entry.
    const sourceId = Date.now();
    const entryPayload = {
      entryDate: today, description: 'P2 idempotency fixture', sourceType: 'p2_quality_fixture',
      sourceId, eventType: 'idempotency', createdBy: keeper.id,
      lines: [{ accountCode: '1101', debit: '1.0000' }, { accountCode: '3102', credit: '1.0000' }],
    };
    const postOnce = async () => {
      const conn = await pool.getConnection();
      try { await conn.beginTransaction(); const result = await accountingModel.postEntry(conn, entryPayload); await conn.commit(); return result; }
      catch (error) { await conn.rollback(); throw error; }
      finally { conn.release(); }
    };
    const original = await postOnce();
    let duplicateRejected = false;
    try { await postOnce(); } catch (_) { duplicateRejected = true; }
    check('إعادة الترحيل بنفس المصدر تُرفض', duplicateRejected
      && await count(`SELECT COUNT(*) AS count FROM journal_entries
        WHERE source_type='p2_quality_fixture' AND source_id=? AND event_type='idempotency'`, [sourceId]) === 1);

    const reverseConn = await pool.getConnection();
    let reversal;
    try { await reverseConn.beginTransaction(); reversal = await accountingModel.reverseEntry(reverseConn, original.entryId, { reason: 'P2 test', createdBy: keeper.id }); await reverseConn.commit(); }
    catch (error) { await reverseConn.rollback(); throw error; }
    finally { reverseConn.release(); }
    check('عكس القيد ينشئ قيدًا معاكسًا ويحدّث حالة الأصل',
      Boolean(reversal.entryId) && (await one('SELECT status FROM journal_entries WHERE id=?', [original.entryId])).status === 'reversed');

    // A closed period blocks posting; reopen it in finally for this disposable database.
    const period = await one(`SELECT id FROM accounting_periods
      WHERE ? BETWEEN start_date AND end_date AND status='open' LIMIT 1`, [today]);
    if (!period) throw new Error('لم يُعثر على الفترة المفتوحة لتاريخ قاعدة الاختبار');
    currentPeriodId = period.id;
    const closeConn = await pool.getConnection();
    try { await closeConn.beginTransaction(); await accountingModel.closePeriod(closeConn, period.id); await closeConn.commit(); currentPeriodWasClosed = true; }
    catch (error) { await closeConn.rollback(); throw error; }
    finally { closeConn.release(); }
    let closedPeriodRejected = false;
    const blockedConn = await pool.getConnection();
    try {
      await blockedConn.beginTransaction();
      await accountingModel.postEntry(blockedConn, { ...entryPayload, sourceId: sourceId + 1, entryDate: today, eventType: 'closed_period' });
      await blockedConn.commit();
    } catch (_) { closedPeriodRejected = true; await blockedConn.rollback(); }
    finally { blockedConn.release(); }
    check('الفترة المقفولة ترفض الترحيل', closedPeriodRejected);

    const [[unbalanced]] = await pool.query(`SELECT COUNT(*) AS count FROM (
      SELECT je.id FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
      GROUP BY je.id HAVING SUM(jl.debit)<>SUM(jl.credit)
    ) bad`);
    const [[duplicates]] = await pool.query(`SELECT COUNT(*) AS count FROM (
      SELECT source_type,source_id,event_type FROM journal_entries
      GROUP BY source_type,source_id,event_type HAVING COUNT(*)>1
    ) bad`);
    check('كل قيود سيناريوهات P2 متوازنة', Number(unbalanced.count) === 0, String(unbalanced.count));
    check('لا توجد قيود مكررة بعد retries', Number(duplicates.count) === 0, String(duplicates.count));

    console.log(`\nP2 financial workflows: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
  } finally {
    if (currentPeriodWasClosed && currentPeriodId) {
      await pool.query("UPDATE accounting_periods SET status='open', closed_at=NULL WHERE id=?", [currentPeriodId]);
    }
    await pool.end();
  }
}

main().catch((error) => {
  console.error('P2 financial workflow failed:', error.stack || error.message);
  process.exitCode = 1;
});
