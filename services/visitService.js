/**
 * Facade مؤقت: منطق الزيارات انتقل إلى models/visitModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const visitModel = require('../models/visitModel');

module.exports = {
  ensureOpenVisit: visitModel.ensureOpenVisit,
  create: visitModel.create,
  close: visitModel.close,
  cancel: visitModel.cancel,
  formData: visitModel.formData,
  detail: visitModel.detail,
};
