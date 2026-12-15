const money = require('../lib/money');
const customerModel = require('./customerModel');
const pricingModel = require('./pricingModel');
const warehouseModel = require('./warehouseModel');
const visitModel = require('./visitModel');
const taxModel = require('./taxModel');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

function mergeQuantities(itemIds, qtys) {
  const ids = toArray(itemIds);
  const quantities = toArray(qtys);
  const merged = new Map();
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const qty = Number(quantities[i] || 0);
    if (!(qty > 0)) continue;
    const key = String(ids[i]);
    merged.set(key, (merged.get(key) || 0) + qty);
  }
  return merged;
}

/** Validates and prepares all server-owned invoice data before preview or posting. */
async function prepareInvoice(conn, input, dependencies) {
  const { repId, customerId, visitId, paymentType, itemIds, qtys, lock } = input;
  const { repAssets, findActiveItems, currentDate } = dependencies;
  if (paymentType !== 'cash' && paymentType !== 'credit') throw new Error('نوع الدفع غير صحيح');

  const rep = await repAssets(repId, conn);
  if (!rep) throw new Error('بيانات المندوب غير موجودة');
  if (!rep.warehouse_id) throw new Error('مخزن المندوب غير موجود');
  if (paymentType === 'cash' && !rep.treasury_id) throw new Error('خزنة المندوب غير موجودة');

  const customer = await customerModel.findActiveById(customerId, repId, conn);
  if (!customer) {
    // خارج نطاق المندوب: 404 دون كشف وجود العميل (T038 / FR-012)
    const notFound = new Error('العميل غير موجود');
    notFound.status = 404;
    notFound.code = 'CUSTOMER_NOT_FOUND';
    notFound.isOperational = true;
    throw notFound;
  }
  const merged = mergeQuantities(itemIds, qtys);
  if (merged.size === 0) throw new Error('أضف كمية لصنف واحد على الأقل');

  const priceListId = await pricingModel.resolvePriceListId(conn, customer);
  const priceDetails = await pricingModel.resolvePriceDetails(conn, priceListId, [...merged.keys()]);
  const itemRows = await findActiveItems([...merged.keys()], conn);
  const itemMap = new Map(itemRows.map((row) => [Number(row.id), row]));
  for (const id of merged.keys()) {
    if (!itemMap.has(Number(id))) throw new Error('صنف غير موجود أو غير مفعل');
  }

  let subtotal = '0.0000';
  const lines = [];
  for (const [itemId, qty] of merged.entries()) {
    const item = itemMap.get(Number(itemId));
    const detail = priceDetails.get(Number(itemId));
    if (!detail || !(Number(detail.unitsPerSale) > 0)) {
      throw new Error(`سعر أو وحدة بيع الصنف "${item.name}" غير مُعدّة`);
    }
    const price = detail.price;
    const stockQty = money.mul(qty, detail.unitsPerSale);
    const gross = money.round(money.mulQty(price, qty), 2);
    subtotal = money.add(subtotal, gross);
    lines.push({
      itemId: Number(itemId), name: item.name, unit: item.unit,
      saleUnit: detail.saleUnit, unitsPerSale: detail.unitsPerSale,
      stockQty, qty, price, gross, taxCode: item.tax_code || 'STANDARD',
    });
  }
  subtotal = money.round(subtotal, 2);

  const today = await currentDate(conn);
  const promoResult = await pricingModel.resolvePromotion(conn, { priceListId, lines, subtotal, date: today });
  const promo = promoResult.promotion;
  const discountTotal = promoResult.discount;
  const allocation = pricingModel.allocateDiscount(lines, discountTotal);
  let taxTotal = '0.0000';
  for (let i = 0; i < lines.length; i++) {
    const lineNet = money.sub(lines[i].gross, allocation[i]);
    const rate = await taxModel.getItemRate(itemMap.get(lines[i].itemId), today, conn);
    lines[i].taxCode = rate.tax_code;
    lines[i].taxRate = money.round(rate.rate, 4);
    lines[i].taxTotal = money.round(money.div(money.mul(lineNet, rate.rate), '100'), 4);
    taxTotal = money.add(taxTotal, lines[i].taxTotal);
  }
  const grandTotal = money.round(money.add(money.sub(subtotal, discountTotal), taxTotal), 4);

  const required = new Map();
  for (const line of lines) {
    required.set(line.itemId, money.add(required.get(line.itemId) || '0.0000', line.stockQty));
  }
  for (const bonus of promoResult.bonusLines) {
    const detail = priceDetails.get(Number(bonus.itemId));
    bonus.saleUnit = detail ? detail.saleUnit : 'قطعة';
    bonus.unitsPerSale = detail ? detail.unitsPerSale : '1.0000';
    bonus.stockQty = money.mul(bonus.qty, bonus.unitsPerSale);
    required.set(bonus.itemId, money.add(required.get(bonus.itemId) || '0.0000', bonus.stockQty));
  }

  const stockMap = lock ? null : await warehouseModel.stockMapForItems(rep.warehouse_id, [...required.keys()], conn);
  for (const itemId of [...required.keys()].sort((a, b) => a - b)) {
    const needed = required.get(itemId);
    let available = 0;
    if (lock) {
      const stockRow = await warehouseModel.stockForUpdate(rep.warehouse_id, itemId, conn);
      available = stockRow ? Number(stockRow.qty) : 0;
    } else {
      available = stockMap.get(itemId) ?? 0;
    }
    if (available < needed) {
      const item = itemMap.get(itemId);
      const name = item ? item.name : itemId;
      const bonusNote = promoResult.bonusLines.some((line) => line.itemId === itemId) ? ' (شامل الكمية المجانية)' : '';
      throw new Error(`الكمية المطلوبة أكبر من رصيد مخزنك للصنف "${name}"${bonusNote}. المتاح ${available} والمطلوب ${needed}`);
    }
  }

  if (paymentType === 'credit' && customer.credit_limit !== null && customer.credit_limit !== undefined) {
    const projected = money.add(customer.balance, grandTotal);
    if (money.gt(projected, customer.credit_limit)) {
      throw new Error(`العميل تجاوز حد الائتمان. الحد ${money.round(customer.credit_limit, 2)} والمستحق بعد الفاتورة ${money.round(projected, 2)}`);
    }
  }

  if (visitId) {
    const visit = lock ? await visitModel.findForUpdate(visitId, conn) : await visitModel.findDetail(visitId, conn);
    if (!visit) throw new Error('الزيارة غير موجودة');
    if (Number(visit.rep_id) !== Number(repId)) throw new Error('ليس لديك صلاحية على هذه الزيارة');
    if (Number(visit.customer_id) !== Number(customer.id)) throw new Error('الزيارة مش لنفس العميل');
    if (visit.status !== 'open') throw new Error('الزيارة مقفولة، اختار زيارة مفتوحة');
  }

  return { rep, customer, today, lines, promo, bonusLines: promoResult.bonusLines, discountTotal, allocation, subtotal, taxTotal, grandTotal, required, itemMap };
}

module.exports = { prepareInvoice, mergeQuantities };
