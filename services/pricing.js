const money = require('./money');
const pricingModel = require('../models/pricingModel');

/**
 * خدمة التسعير والعروض (قسم 1.6).
 * كل الأسعار بتتحسب على السيرفر من شريحة سعر العميل، مش من الفورم.
 * الـ SQL كله في models/pricingModel.js
 */

async function getDefaultPriceListId(conn) {
  const id = await pricingModel.findDefaultPriceListId(conn);
  if (id) return id;
  return pricingModel.findFirstActivePriceListId(conn);
}

async function resolvePriceListId(conn, customer) {
  if (customer && customer.price_list_id) {
    const id = await pricingModel.findActivePriceListId(customer.price_list_id, conn);
    if (id) return id;
  }
  return getDefaultPriceListId(conn);
}

/**
 * أسعار الأصناف من شريحة السعر، مع fallback لسعر الصنف الافتراضي.
 * @returns {Promise<Map<number, string>>} itemId -> price
 */
async function resolvePrices(conn, priceListId, itemIds) {
  const ids = [...new Set(itemIds.map(Number).filter(Boolean))];
  const result = new Map();
  if (!ids.length) return result;

  if (priceListId) {
    const rows = await pricingModel.itemPricesForList(priceListId, ids, conn);
    for (const row of rows) result.set(Number(row.item_id), String(row.price));
  }

  const missing = ids.filter((id) => !result.has(id));
  if (missing.length) {
    const items = await pricingModel.itemSalePrices(missing, conn);
    for (const item of items) result.set(Number(item.id), String(item.sale_price));
  }

  for (const id of ids) if (!result.has(id)) result.set(id, '0.0000');
  return result;
}

/** أسعار كل الأصناف لشريحة معينة (للعرض في شاشة الفاتورة) */
async function priceMapByList(conn, priceListIds) {
  const ids = [...new Set(priceListIds.map(Number).filter(Boolean))];
  const map = {};
  if (!ids.length) return map;

  const items = await pricingModel.activeItemsSalePrices(conn);
  for (const listId of ids) {
    map[listId] = {};
    for (const item of items) map[listId][item.id] = String(item.sale_price);
  }

  const rows = await pricingModel.itemPricesByLists(ids, conn);
  for (const row of rows) {
    if (!map[row.price_list_id]) continue;
    map[row.price_list_id][row.item_id] = String(row.price);
  }
  return map;
}

/**
 * تقييم كل العروض السارية واختيار الأفضل للعميل فقط (بدون تراكم).
 *
 * @param {object} conn
 * @param {object} opts { priceListId, lines:[{itemId, qty, price, gross}], subtotal, date }
 * @returns {Promise<{promotion: object|null, discount: string, bonusLines: Array}>}
 */
async function resolvePromotion(conn, { priceListId, lines, subtotal, date }) {
  const promotions = await pricingModel.activePromotionsFor(date, priceListId, conn);

  let best = null;

  for (const promo of promotions) {
    let benefit = '0.0000';
    let discount = '0.0000';
    let bonusLines = [];

    if (promo.promotion_type === 'percent_invoice') {
      const percent = String(promo.discount_percent || '0');
      if (money.lte(percent, '0') || money.gt(percent, '100')) continue;
      if (money.lt(subtotal, promo.min_invoice_total || '0')) continue;
      discount = money.percentOf(subtotal, percent);
      benefit = discount;
    } else if (promo.promotion_type === 'quantity_offer') {
      if (!promo.item_id) continue;
      const buyQty = Number(promo.buy_qty || 0);
      const bonusQtyPer = Number(promo.bonus_qty || 0);
      if (!(buyQty > 0) || !(bonusQtyPer > 0)) continue;
      const line = lines.find((l) => Number(l.itemId) === Number(promo.item_id));
      if (!line) continue;
      const groups = Math.floor(Number(line.qty) / buyQty);
      if (groups <= 0) continue;
      const bonusQty = groups * bonusQtyPer;
      benefit = money.mulQty(line.price, bonusQty);
      bonusLines = [{ itemId: Number(promo.item_id), qty: bonusQty, price: line.price }];
    }

    if (money.lte(benefit, '0')) continue;
    if (!best || money.gt(benefit, best.benefit)) {
      best = { promotion: promo, benefit, discount, bonusLines };
    }
  }

  if (!best) return { promotion: null, discount: '0.0000', bonusLines: [] };
  return { promotion: best.promotion, discount: best.discount, bonusLines: best.bonusLines };
}

/**
 * توزيع خصم الفاتورة على السطور بنسبة الإجمالي، مع تصفية فرق التقريب
 * على آخر سطر حتى يساوي مجموع توزيع الخصم خصم الفاتورة بالضبط.
 */
function allocateDiscount(lines, discountTotal) {
  const allocations = lines.map(() => '0.0000');
  if (!lines.length || money.isZero(discountTotal)) return allocations;

  const totalGross = lines.reduce((sum, line) => money.add(sum, line.gross), '0.0000');
  if (money.isZero(totalGross)) return allocations;

  let allocated = '0.0000';
  lines.forEach((line, index) => {
    if (index === lines.length - 1) {
      allocations[index] = money.sub(discountTotal, allocated);
    } else {
      let share = money.round(
        money.div(money.mul(discountTotal, line.gross), totalGross), 2);
      const remaining = money.sub(discountTotal, allocated);
      if (money.gt(share, remaining)) share = remaining;
      allocations[index] = share;
      allocated = money.add(allocated, share);
    }
  });
  return allocations;
}

/** ملخص نصي للعرض لعرضه في الواجهة/التقارير */
function describePromotion(promo) {
  if (!promo) return '';
  if (promo.promotion_type === 'percent_invoice') {
    return `${promo.name} - خصم ${Number(promo.discount_percent)}%`;
  }
  return `${promo.name} - اشتري ${Number(promo.buy_qty)} وخد ${Number(promo.bonus_qty)} مجاناً`;
}

module.exports = {
  getDefaultPriceListId,
  resolvePriceListId,
  resolvePrices,
  priceMapByList,
  resolvePromotion,
  allocateDiscount,
  describePromotion
};
