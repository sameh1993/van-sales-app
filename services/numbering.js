/**
 * Facade مؤقت: توليد أرقام المستندات انتقل إلى models/documentSequenceModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const documentSequenceModel = require('../models/documentSequenceModel');

module.exports = {
  nextNumber: documentSequenceModel.nextNumber,
};
