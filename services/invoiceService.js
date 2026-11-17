/**
 * إنشاء فاتورة بيع من مخزن المندوب.
 *
 * القواعد المطبقة:
 * - السعر بيتحدد من شريحة سعر العميل على السيرفر (مش من الفورم) ويتسجل Snapshot.
 * - أفضل عرض واحد فقط، والخصم Contra-revenue موزّع على السطور.
 * - الكمية المجانية سطر بسعر صفر وبتخصم من المخزن وتتحسب تكلفتها.
 * - كاش → خزنة المندوب، آجل → رصيد العميل.
 * - كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const invoiceModel = require('../models/invoiceModel');
const warehouseModel = require('../models/warehouseModel');
const customerModel = require('../models/customerModel');
const pricingModel = require('../models/pricingModel');
const stock = require('./stockService');
const treasury = require('./treasuryService');
const money = require('./money');
const pricing = require('./pricing');
const visitModel = require('../models/visitModel');
const visitService = require('./visitService');
const { nextNumber } = require('./numbering');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** بيانات شاشة الفاتورة: مخزون المندوب + العملاء + الشرائح + الأسعار + الزيارات المفتوحة */
async function formData(repId) {
  const rep = await invoiceModel.repAssets(repId);
  if (!rep) return null;

  const [custody, customers, allPriceLists, openVisits] = await Promise.all([
    invoiceModel.custodyForSale(rep.warehouse_id),
    customerModel.findActiveForSale(),
    pricingModel.listPriceLists(),
    visitModel.list({ repId, status: 'open' }),
  ]);

  const priceLists = allPriceLists.filter((p) => p.is_active);
  const prices = await pricing.priceMapByList(null, priceLists.map((p) => p.id));
  const defaultPriceListId = await pricing.getDefaultPriceListId(null);

  return { custody, customers, priceLists, prices, defaultPriceListId, openVisits };
}

/** يجمع كميات نفس الصنف لو اتكرر في الفورم */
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

async function create({ repId, userId, customerId, visitId, paymentType, itemIds, qtys }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (paymentType !== 'cash' && paymentType !== 'credit') {
      throw new Error('نوع الدفع غير صحيح');
    }

    const rep = await invoiceModel.repAssets(repId, conn);
    if (!rep) throw new Error('بيانات المندوب غير موجودة');

    const customer = await customerModel.findActiveById(customerId, conn);
    if (!customer) throw new Error('العميل غير موجود');

    // 1) الكميات من الفورم فقط — الأسعار من السيرفر
    const merged = mergeQuantities(itemIds, qtys);
    if (merged.size === 0) throw new Error('أضف كمية لصنف واحد على الأقل');

    const priceListId = await pricing.resolvePriceListId(conn, customer);
    const prices = await pricing.resolvePrices(conn, priceListId, [...merged.keys()]);

    const itemRows = await invoiceModel.findActiveItems([...merged.keys()], conn);
    const itemNames = new Map(itemRows.map((r) => [Number(r.id), r.name]));
    for (const id of merged.keys()) {
      if (!itemNames.has(Number(id))) throw new Error('صنف غير موجود أو غير مفعل');
    }

    let subtotal = '0.0000';
    const lines = [];
    for (const [itemId, qty] of merged.entries()) {
      const price = prices.get(Number(itemId));
      const gross = money.round(money.mulQty(price, qty), 2);
      subtotal = money.add(subtotal, gross);
      lines.push({ itemId: Number(itemId), qty, price, gross });
    }
    subtotal = money.round(subtotal, 2);

    // 2) أفضل عرض واحد فقط (بدون تراكم)
    const today = await invoiceModel.currentDate(conn);
    const promoResult = await pricing.resolvePromotion(conn, {
      priceListId,
      lines,
      subtotal,
      date: today,
    });
    const promo = promoResult.promotion;
    const discountTotal = promoResult.discount;
    const allocation = pricing.allocateDiscount(lines, discountTotal);
    const grandTotal = money.round(money.sub(subtotal, discountTotal), 2);

    // 3) تجميع الكميات (المدفوعة + المجانية) والتحقق من رصيد مخزن المندوب
    const required = new Map();
    for (const line of lines) {
      required.set(line.itemId, (required.get(line.itemId) || 0) + line.qty);
    }
    for (const bonus of promoResult.bonusLines) {
      required.set(bonus.itemId, (required.get(bonus.itemId) || 0) + bonus.qty);
    }

    for (const itemId of [...required.keys()].sort((a, b) => a - b)) {
      const needed = required.get(itemId);
      const stockRow = await warehouseModel.stockForUpdate(rep.warehouse_id, itemId, conn);
      if (!stockRow || Number(stockRow.qty) < needed) {
        const name = itemNames.get(itemId) || itemId;
        const available = stockRow ? Number(stockRow.qty) : 0;
        const bonusNote = promoResult.bonusLines.some((b) => b.itemId === itemId)
          ? ' (شامل الكمية المجانية)'
          : '';
        throw new Error(
          `الكمية المطلوبة أكبر من رصيد مخزنك للصنف "${name}"${bonusNote}. المتاح ${available} والمطلوب ${needed}`
        );
      }
    }

    // 4) حد الائتمان على الصافي بعد الخصم
    if (paymentType === 'credit'
      && customer.credit_limit !== null
      && customer.credit_limit !== undefined) {
      const projected = money.add(customer.balance, grandTotal);
      if (money.gt(projected, customer.credit_limit)) {
        throw new Error(
          `العميل تجاوز حد الائتمان. الحد ${money.round(customer.credit_limit, 2)} والمستحق بعد الفاتورة ${money.round(projected, 2)}`
        );
      }
    }

    // 5) الزيارة: المختارة أو المفتوحة لنفس العميل/اليوم
    let resolvedVisitId;
    if (visitId) {
      const visit = await visitModel.findForUpdate(visitId, conn);
      if (!visit) throw new Error('الزيارة غير موجودة');
      if (visit.rep_id !== Number(repId)) throw new Error('ليس لديك صلاحية على هذه الزيارة');
      if (visit.customer_id !== customer.id) throw new Error('الزيارة مش لنفس العميل');
      if (visit.status !== 'open') throw new Error('الزيارة مقفولة، اختار زيارة مفتوحة');
      resolvedVisitId = visit.id;
    } else {
      const ensured = await visitService.ensureOpenVisit(conn, {
        repId,
        customerId,
        visitDate: today,
        userId,
      });
      resolvedVisitId = ensured.id;
    }

    // 6) حفظ الفاتورة والسطور والحركات في نفس الـ transaction
    const invoiceNo = await nextNumber(conn, 'INV');
    const invoiceId = await invoiceModel.insert(
      {
        invoiceNo,
        repId,
        customerId,
        visitId: resolvedVisitId,
        warehouseId: rep.warehouse_id,
        treasuryId: paymentType === 'cash' ? rep.treasury_id : null,
        paymentType,
        subtotal,
        promotionId: promo ? promo.id : null,
        discountTotal,
        grandTotal,
        userId,
      },
      conn
    );

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineDiscount = allocation[i];
      await invoiceModel.insertItem(
        {
          invoiceId,
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.price,
          discount: lineDiscount,
          lineTotal: money.sub(line.gross, lineDiscount),
          promotionId: promo ? promo.id : null,
        },
        conn
      );
    }

    for (const bonus of promoResult.bonusLines) {
      await invoiceModel.insertBonusItem(
        {
          invoiceId,
          itemId: bonus.itemId,
          qty: bonus.qty,
          promotionId: promo ? promo.id : null,
        },
        conn
      );
    }

    // خصم البضاعة (المدفوعة + المجانية) من مخزن المندوب
    for (const [itemId, neededQty] of required.entries()) {
      await stock.applyMove(conn, {
        warehouseId: rep.warehouse_id,
        itemId,
        direction: 'out',
        qty: neededQty,
        type: 'sale',
        refTable: 'invoices',
        refId: invoiceId,
      });
    }

    if (paymentType === 'credit') {
      await customerModel.addBalance(customerId, grandTotal, conn);
    } else {
      if (!rep.treasury_id) throw new Error('خزنة المندوب غير موجودة');
      await treasury.applyTransaction(conn, {
        toTreasuryId: rep.treasury_id,
        amount: grandTotal,
        type: 'sale_cash',
        refTable: 'invoices',
        refId: invoiceId,
        description: `فاتورة كاش ${invoiceNo}`,
        createdBy: userId,
      });
    }

    await conn.commit();
    return {
      invoiceNo,
      promoNote: promo ? ` · تم تطبيق عرض: ${pricing.describePromotion(promo)}` : '',
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { create, mergeQuantities, formData };
