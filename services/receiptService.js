/**
 * Facade مؤقت: منطق إذن الإضافة انتقل إلى models/receiptVoucherModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const receiptVoucherModel = require('../models/receiptVoucherModel');

module.exports = {
  create: receiptVoucherModel.create,
  linesFromBody: receiptVoucherModel.linesFromBody,
};
