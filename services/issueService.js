/**
 * منطق اعتماد إذن الصرف:
 * تحويل بضاعة من المخزن الرئيسي لمخزن المندوب + تحديث الرصيد اللحظي والـ Ledger.
 */
const pool = require('../config/db');
const IssueVoucherModel = require('../models/issueVoucherModel');
const warehouseModel = require('../models/warehouseModel');
const itemModel = require('../models/itemModel');
const stock = require('./stockService');
const accountingModel = require('../models/accountingModel');
const money = require('./money');

/**
 * @param {number|string} voucherId
 * @param {number} userId المستخدم اللي بيعتمد (أمين المخزن)
 */
async function issue(voucherId, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const voucher = await IssueVoucherModel.findForUpdate(voucherId, conn);
    if (!voucher) throw new Error('إذن الصرف غير موجود');
    if (voucher.status !== 'draft') throw new Error('الإذن ده اتصرف بالفعل');

    const toWarehouseId = voucher.to_warehouse_id || voucher.rep_warehouse_id;
    if (!toWarehouseId) throw new Error('مخزن المندوب غير محدد');

    const items = await IssueVoucherModel.items(voucherId, conn);
    if (!items.length) throw new Error('الإذن مافيهوش أصناف');
    let transferValue = '0.0000';

    for (const it of items) {
      // تحقق من كفاية الرصيد في الرئيسي قبل أي خصم
      const source = await warehouseModel.stockForUpdate(voucher.warehouse_id, it.item_id, conn);
      if (!source || Number(source.qty) < Number(it.qty)) {
        const itemRow = await itemModel.findById(it.item_id, conn);
        throw new Error(`رصيد المخزن الرئيسي غير كافٍ للصنف "${itemRow ? itemRow.name : it.item_id}"`);
      }
      const itemRow = await itemModel.findById(it.item_id, conn);
      transferValue = money.add(
        transferValue,
        money.mul(it.qty, itemRow && !money.isZero(itemRow.avg_cost) ? itemRow.avg_cost : itemRow.purchase_price)
      );

      await stock.applyMove(conn, {
        warehouseId: voucher.warehouse_id, itemId: it.item_id, direction: 'out', qty: it.qty,
        type: 'issue', refTable: 'issue_vouchers', refId: voucher.id
      });
      await stock.applyMove(conn, {
        warehouseId: toWarehouseId, itemId: it.item_id, direction: 'in', qty: it.qty,
        type: 'issue_in', refTable: 'issue_vouchers', refId: voucher.id
      });
    }

    await IssueVoucherModel.markIssued(voucher.id, { toWarehouseId, userId }, conn);

    if (money.gt(transferValue, '0')) {
      await accountingModel.postEntry(conn, {
        entryDate: new Date(),
        description: `إذن صرف للمندوب ${voucher.voucher_no || voucher.id}`,
        sourceType: 'issue_voucher',
        sourceId: voucher.id,
        eventType: 'transfer',
        createdBy: userId,
        lines: [
          { accountCode: '1105', debit: transferValue },
          { accountCode: '1104', credit: transferValue },
        ],
      });
    }

    await conn.commit();
    return voucher;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { issue };
