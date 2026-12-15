/**
 * Facade مؤقت: منطق المخزون انتقل إلى models/stockModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const stockModel = require('../models/stockModel');

module.exports = {
  applyMove: stockModel.applyMove,
  transfer: stockModel.transfer,
  addIn: stockModel.addIn,
  takeOutUnchecked: stockModel.takeOutUnchecked,
  money: require('./money'),
};
