/**
 * منطق إذن الصرف «المعلق بين المخزن والمندوب» (U4):
 * - عند الصرف: يُخصم الرصيد من المخزن الرئيسي فقط، ويُوضع الإذن في حالة 'in_transit'.
 * - البضاعة لا تضاف لمخزن المندوب حتى يقوم المندوب بقبولها (accept).
 * - يمكن للمندوب رفض الإذن، مما يعيد البضاعة للمخزن المصدر ويضع الحالة 'rejected'.
 * - الإشعارات تُرسل للمندوب عند وجود إذن صرف معلق بانتظار القبول أو الرفض.
 */
const pool = require('../config/db');
const IssueVoucherModel = require('../models/issueVoucherModel');
const warehouseModel = require('../models/warehouseModel');
const itemModel = require('../models/itemModel');
const stock = require('./stockService');
const accountingModel = require('../models/accountingModel');
const money = require('./money');
const notificationModel = require('../models/notificationModel');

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

      // خصم من المخزن الرئيسي فقط (لا نضيف لمخزن المندوب حتى القبول)
      await stock.applyMove(conn, {
        warehouseId: voucher.warehouse_id, itemId: it.item_id, direction: 'out', qty: it.qty,
        type: 'issue', refTable: 'issue_vouchers', refId: voucher.id
      });
    }

    // وضع الإذن معلقًا بين المخزن والمندوب بدلاً من "مصروف" مباشرة
    await IssueVoucherModel.markInTransit(voucher.id, { toWarehouseId, userId }, conn);

    // إرسال إشعار للمندوب بوجود إذن في طريقه للقبول/الرفض
    const repUser = await getRepUserId(voucher.rep_id, conn);
    if (repUser) {
      await notificationModel.create({
        userId: repUser,
        type: 'issue_voucher_in_transit',
        entityType: 'issue_voucher',
        entityId: voucher.id,
        title: `إذن صرف معلق بين المخزن والمندوب: ${voucher.voucher_no}`,
        body: `هناك إذن صرف جديد بانتظار قبولك أو رفضك. عدد الأصناف: ${items.length}.`,
      }, conn);
    }

    if (money.gt(transferValue, '0')) {
      await accountingModel.postEntry(conn, {
        entryDate: new Date(),
        description: `إذن صرف معلق بين المخزن والمندوب ${voucher.voucher_no || voucher.id}`,
        sourceType: 'issue_voucher',
        sourceId: voucher.id,
        eventType: 'transfer',
        createdBy: userId,
        lines: [
          { accountCode: '1105', debit: transferValue },   // أصل متداول لإذن صرف معلق
          { accountCode: '1104', credit: transferValue },   // مخزون المخزن الرئيسي
        ],
      });
    }

    await conn.commit();
    return { ...voucher, status: 'in_transit' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** جلب معرف مستخدم المندوب لإرسال الإشعار */
async function getRepUserId(repId, conn) {
  const userModel = require('../models/userModel');
  return userModel.findRepUserId(repId, conn);
}

module.exports = { issue };
