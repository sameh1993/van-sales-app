/**
 * Facade مؤقت: منطق الخزائن انتقل إلى models/treasuryModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const treasuryModel = require('../models/treasuryModel');

module.exports = {
  applyTransaction: treasuryModel.applyTransaction,
  closeDaily: treasuryModel.closeDaily,
};
