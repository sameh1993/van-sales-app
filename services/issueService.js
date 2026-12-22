/**
 * منطق إذن الصرف (1.14.1 / 1.13.8):
 * - عند الإنشاء: مسودة draft، لا تتحرك بضاعة.
 * - عند الاعتماد من أمين المخزن: الحالة تصبح pending، لا تتحرك بضاعة حتى تأكيد المندوب.
 * - عند تأكيد المندوب: تنقل الكميات من المخزن المصدر إلى مخزن المندوب في معاملة واحدة.
 * - عند الإلغاء: يُعاد مخزون المصدر (إن تم خصمه عند الإصدار) وتُحذف الأصناف أو تُلغى الحالة.
 *
 * بدون كود سري، بدون قبول/رفض، فقط تأكيد من المندوب المعني أو إلغاء من المنشئ.
 */
const pool = require('../config/db');
const IssueVoucherModel = require('../models/issueVoucherModel');
const notificationService = require('../services/notificationService');
const userModel = require('../models/userModel');

/**
 * اعتماد إذن الصرف من أمين المخزن: وضع الإذن في حالة pending في انتظار تأكيد المندوب.
 * لا يخرج أي مخزون من الرئيسي في هذه المرحلة.
 *
 * @param {number|string} voucherId
 * @param {number} userId المستخدم اللي باعتمد (أمين المخزن)
 */
async function issue(voucherId, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const voucher = await IssueVoucherModel.findForUpdate(voucherId, conn);
    if (!voucher) throw new Error('إذن الصرف غير موجود');
    if (voucher.status !== 'draft') throw new Error('الإذن ده تم معالجته بالفعل');

    const toWarehouseId = voucher.to_warehouse_id || voucher.rep_warehouse_id;
    if (!toWarehouseId) throw new Error('مخزن المندوب غير محدد');

    const items = await IssueVoucherModel.items(voucherId, conn);
    if (!items.length) throw new Error('الإذن مافيهوش أصناف');

    // وضع الإذن في انتظار تأكيد المندوب (لا تتحرك بضاعة في هذه المرحلة)
    await IssueVoucherModel.markPending(voucher.id, { toWarehouseId, userId }, conn);

    // إرسال إشعار للمندوب بوجود إذن بانتظار تأكيده
    const repUserId = await userModel.findRepUserId(voucher.rep_id, conn);
    if (repUserId) {
      try {
        await notificationService.emitVoucherCreate(
          voucher.id,
          'rep',
          `إذن صرف جديد بانتظار تأكيدك: ${voucher.voucher_no}`,
          `هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: ${items.length}.`,
          repUserId
        );
      } catch (_e) { /* فشل الإشعار لا يعطّل流程 */ }
    }

    await conn.commit();
    return { ...voucher, status: 'pending' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { issue };
