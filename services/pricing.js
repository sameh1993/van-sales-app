/**
 * Facade مؤقت: منطق التسعير والعروض انتقل إلى models/pricingModel.js.
 * إعادة تصدير فقط حتى لا تنكسر المستدعيات الحالية.
 */
const pricingModel = require('../models/pricingModel');

module.exports = {
  getDefaultPriceListId: pricingModel.getDefaultPriceListId,
  resolvePriceListId: pricingModel.resolvePriceListId,
  resolvePrices: pricingModel.resolvePrices,
  priceMapByList: pricingModel.priceMapByList,
  resolvePromotion: pricingModel.resolvePromotion,
  allocateDiscount: pricingModel.allocateDiscount,
  describePromotion: pricingModel.describePromotion,
};
