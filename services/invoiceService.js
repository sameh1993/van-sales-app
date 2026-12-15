/**
 * Facade مؤقت: منطق الفاتورة انتقل إلى models/invoiceModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const invoiceModel = require('../models/invoiceModel');

module.exports = {
  create: invoiceModel.create,
  mergeQuantities: invoiceModel.mergeQuantities,
  formData: invoiceModel.formData,
};
