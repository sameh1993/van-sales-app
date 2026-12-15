/**
 * إدارة شرائح الأسعار والعروض (شاشات الأدمن).
 * قواعد التحقق والتزامن هنا، والـ SQL في models/pricingModel.js
 */
const pool = require('../config/db');
const pricingModel = require('../models/pricingModel');
const money = require('./money');

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : null;
}

/**
 * ترجمة خطأ التكرار من الداتابيز (عمود UNIQUE) لرسالة عربية.
 * الراوت مش المفروض يعرف أكواد أخطاء MySQL.
 */
function duplicateError(err, message) {
  return err && err.code === 'ER_DUP_ENTRY' ? new Error(message) : err;
}

// ── شرائح الأسعار ───────────────────────────────────────────

async function createPriceList({ name, code, isDefault }) {
  if (!name || !code) throw new Error('الاسم والكود مطلوبين');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const id = await pricingModel.insertPriceList(
      { name: name.trim(), code: code.trim().toLowerCase(), isDefault: isDefault ? 1 : 0 },
      conn
    );
    if (isDefault) await pricingModel.clearDefaultExcept(id, conn);

    await conn.commit();
    return id;
  } catch (err) {
    await conn.rollback();
    throw duplicateError(err, 'كود شريحة السعر مستخدم بالفعل');
  } finally {
    conn.release();
  }
}

async function updatePriceList(id, { name, code, isDefault, isActive }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await pricingModel.updatePriceList(
      id,
      {
        name,
        code: code.trim().toLowerCase(),
        isDefault: isDefault ? 1 : 0,
        isActive: isActive ? 1 : 0,
      },
      conn
    );

    if (isDefault) {
      await pricingModel.clearDefaultExcept(id, conn);
    } else if (!(await pricingModel.hasDefault(conn))) {
      throw new Error('لازم شريحة افتراضية واحدة على الأقل');
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw duplicateError(err, 'كود شريحة السعر مستخدم بالفعل');
  } finally {
    conn.release();
  }
}

/** حفظ أسعار كل الأصناف في الشريحة */
async function savePrices(priceListId, body, userId) {
  const conn = await pool.getConnection();
  try {
    const priceList = await pricingModel.findPriceList(priceListId, conn);
    if (!priceList) throw new Error('شريحة السعر غير موجودة');

    const items = await pricingModel.activeItemsLite(conn);
    await conn.beginTransaction();

    for (const item of items) {
      const raw = body['price_' + item.id];
      if (raw === undefined || raw === '') continue;
      if (money.lt(raw, '0')) throw new Error('السعر لا يمكن أن يكون سالباً');

      const saleUnit = priceList.code === 'wholesale'
        ? (item.package_unit || item.unit)
        : item.unit;
      const unitsPerSale = priceList.code === 'wholesale'
        ? (item.units_per_package || 1)
        : 1;

      await pricingModel.upsertItemPrice(
        { itemId: item.id, priceListId: priceList.id, price: money.round(raw, 4),
          saleUnit, unitsPerSale, userId },
        conn
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ── العروض ──────────────────────────────────────────────────

function validatePromotion(body) {
  const type = body.promotion_type;
  if (!['percent_invoice', 'quantity_offer'].includes(type)) throw new Error('نوع العرض غير صحيح');
  if (!body.name) throw new Error('اسم العرض مطلوب');
  if (!body.start_date) throw new Error('تاريخ البداية مطلوب');

  if (type === 'percent_invoice') {
    if (!(Number(body.discount_percent) > 0) || Number(body.discount_percent) > 100) {
      throw new Error('نسبة الخصم لازم تكون بين 0 و 100');
    }
    if (money.lt(body.min_invoice_total || '0', '0')) {
      throw new Error('أقل إجمالي للفاتورة لا يمكن أن يكون سالباً');
    }
  } else {
    if (!body.item_id) throw new Error('عرض الكمية لازم يكون على صنف محدد');
    if (!(Number(body.buy_qty) > 0)) throw new Error('الكمية المشتراة لازم تكون أكبر من صفر');
    if (!(Number(body.bonus_qty) > 0)) throw new Error('الكمية المجانية لازم تكون أكبر من صفر');
  }

  if (body.end_date && normalizeDate(body.end_date) < normalizeDate(body.start_date)) {
    throw new Error('تاريخ النهاية لا يمكن أن يكون قبل البداية');
  }
}

function promotionValues(body) {
  const isPercent = body.promotion_type === 'percent_invoice';
  return [
    body.name.trim(),
    body.code ? body.code.trim().toLowerCase() : null,
    body.promotion_type,
    body.price_list_id || null,
    isPercent ? null : body.item_id,
    isPercent ? money.round(body.discount_percent, 2) : null,
    isPercent ? money.round(body.min_invoice_total || '0', 4) : '0.0000',
    isPercent ? null : Number(body.buy_qty),
    isPercent ? null : Number(body.bonus_qty),
    normalizeDate(body.start_date),
    normalizeDate(body.end_date),
    Number(body.priority || 0),
    body.is_active ? 1 : 0,
  ];
}

async function createPromotion(body, userId) {
  validatePromotion(body);
  try {
    return await pricingModel.insertPromotion([...promotionValues(body), userId]);
  } catch (err) {
    throw duplicateError(err, 'كود العرض مستخدم بالفعل');
  }
}

async function updatePromotion(id, body) {
  validatePromotion(body);
  try {
    await pricingModel.updatePromotion(id, promotionValues(body));
  } catch (err) {
    throw duplicateError(err, 'كود العرض مستخدم بالفعل');
  }
}

async function togglePromotion(id) {
  await pricingModel.togglePromotion(id);
}

module.exports = {
  createPriceList,
  updatePriceList,
  savePrices,
  validatePromotion,
  promotionValues,
  createPromotion,
  updatePromotion,
  togglePromotion,
};
