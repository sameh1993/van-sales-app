/**
 * @deprecated منطق التسوية اليومية انتقل إلى models/settlementModel.js.
 * الملف باقٍ كواجهة رقيقة فقط حتى لا تنكسر الاستدعاءات القديمة.
 */
const settlementModel = require('../models/settlementModel');

module.exports = { create: settlementModel.create };
