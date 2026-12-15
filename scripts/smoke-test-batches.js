/** اختبار FEFO وتتبع الدفعات — يعمل على قاعدة اختبار فقط. */
require('dotenv').config();
const pool = require('../config/db');
const stockModel = require('../models/stockModel');
const batchModel = require('../models/batchModel');

if (!/_test$/i.test(process.env.DB_NAME || '')) throw new Error('Batch smoke test requires DB_NAME ending with _test');
let passed = 0; let failed = 0;
function check(label, ok) { if (ok) { passed++; console.log(`  PASS  ${label}`); } else { failed++; console.error(`  FAIL  ${label}`); } }

async function main() {
  const conn = await pool.getConnection();
  try {
    const [[fixture]] = await conn.query('SELECT warehouse_id,item_id FROM warehouse_current_stock WHERE qty=0 LIMIT 1');
    if (!fixture) throw new Error('No zero-stock warehouse/item fixture');
    await conn.beginTransaction();
    await stockModel.applyMove(conn, { warehouseId: fixture.warehouse_id, itemId: fixture.item_id, direction: 'in', qty: 2, type: 'receipt', refTable: 'batch_smoke', refId: 1, batchNo: 'SMOKE-LATE', expiryDate: '2099-12-31' });
    await stockModel.applyMove(conn, { warehouseId: fixture.warehouse_id, itemId: fixture.item_id, direction: 'in', qty: 2, type: 'receipt', refTable: 'batch_smoke', refId: 2, batchNo: 'SMOKE-EARLY', expiryDate: '2027-01-01' });
    await stockModel.applyMove(conn, { warehouseId: fixture.warehouse_id, itemId: fixture.item_id, direction: 'out', qty: 1, type: 'sale', refTable: 'batch_smoke', refId: 3 });
    const [moves] = await conn.query(
      "SELECT b.batch_no FROM warehouse_transactions wt JOIN item_batches b ON b.id=wt.batch_id WHERE wt.reference_table='batch_smoke' AND wt.direction='out' ORDER BY wt.id DESC LIMIT 1",
    );
    check('حركة الخروج تحمل batch_id', Boolean(moves[0]));
    check('اختيار FEFO يبدأ بالدفعة الأقرب انتهاءً', moves[0]?.batch_no === 'SMOKE-EARLY');
    const report = await batchModel.list({ warehouseId: fixture.warehouse_id, itemId: fixture.item_id, days: 5000 }, conn);
    check('تقرير الدفعات يعيد تاريخ الصلاحية والكمية', report.some((row) => row.batch_no === 'SMOKE-EARLY' && Number(row.qty) > 0 && row.expiry_date));
    await conn.rollback();
  } catch (err) { try { await conn.rollback(); } catch (_) {} throw err; }
  finally { conn.release(); }
  console.log(`\nBatch smoke test: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
main().catch((err) => { console.error('Batch smoke failed:', err.message); process.exitCode = 1; }).finally(() => pool.end());
