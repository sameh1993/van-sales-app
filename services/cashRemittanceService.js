/**
 * @deprecated منطق التوريد النقدي انتقل إلى models/cashRemittanceModel.js.
 * الملف باقٍ كواجهة رقيقة فقط حتى لا تنكسر الاستدعاءات القديمة.
 */
const cashRemittanceModel = require('../models/cashRemittanceModel');
const treasuryModel = require('../models/treasuryModel');

module.exports = {
  formData: (repId, conn) => treasuryModel.findRemittanceForm(repId, conn),
  create: cashRemittanceModel.create,
  confirm: cashRemittanceModel.confirm,
};
