/**
 * التسعير والعروض — شرائح الأسعار والأسعار والعروض، ومنطق الحساب نفسه.
 */
const { db } = require('./base');
const money = require('../lib/money');

// ── شرائح الأسعار ───────────────────────────────────────────

async function findDefaultPriceListId(conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE is_default=1 AND is_active=1 ORDER BY id LIMIT 1'
  );
  return rows[0] ? rows[0].id : null;
}

async function findFirstActivePriceListId(conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE is_active=1 ORDER BY id LIMIT 1'
  );
  return rows[0] ? rows[0].id : null;
}

async function findActivePriceListId(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT id FROM price_lists WHERE id=? AND is_active=1', [id]
  );
  return rows[0] ? rows[0].id : null;
}

/** أسعار أصناف محددة في شريحة معيّنة */
async function itemPricesForList(priceListId, itemIds, conn) {
  if (!priceListId || !itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT item_id, price, sale_unit, units_per_sale FROM item_prices WHERE price_list_id=? AND item_id IN (?)',
    [priceListId, itemIds]
  );
  return rows;
}

/** أسعار البيع الافتراضية لأصناف محددة */
async function itemSalePrices(itemIds, conn) {
  if (!itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT id, sale_price FROM items WHERE id IN (?)', [itemIds]
  );
  return rows;
}

/** أسعار البيع لكل الأصناف النشطة (للـ fallback في شاشة الفاتورة) */
async function activeItemsSalePrices(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, sale_price, unit FROM items WHERE is_active=1'
  );
  return rows;
}

/** أسعار عدة شرائح مرة واحدة */
async function itemPricesByLists(priceListIds, conn) {
  if (!priceListIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT item_id, price_list_id, price, sale_unit, units_per_sale FROM item_prices WHERE price_list_id IN (?)',
    [priceListIds]
  );
  return rows;
}

async function listPriceLists(conn) {
  const [rows] = await db(conn).query('SELECT * FROM price_lists ORDER BY id');
  return rows;
}

/** التصنيفات النشطة مرتبة حسب sort_order (لأزرار التصفية في الفاتورة) */
async function listActiveCategories(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, sort_order FROM item_categories WHERE is_active=1 ORDER BY sort_order, name'
  );
  return rows;
}

/** الشرائح مع عدد الأصناف وعدد العملاء (شاشة القائمة) */
async function listPriceListsWithCounts(conn) {
  const [rows] = await db(conn).query(
    `SELECT pl.*,
            (SELECT COUNT(*) FROM item_prices ip WHERE ip.price_list_id=pl.id) AS item_count,
            (SELECT COUNT(*) FROM customers c WHERE c.price_list_id=pl.id) AS customer_count
     FROM price_lists pl ORDER BY pl.id`
  );
  return rows;
}

async function findPriceList(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM price_lists WHERE id=?', [id]);
  return rows[0] || null;
}

async function insertPriceList({ name, code, isDefault }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO price_lists (name, code, is_default, is_active) VALUES (?,?,?,1)',
    [name, code, isDefault]
  );
  return result.insertId;
}

async function updatePriceList(id, { name, code, isDefault, isActive }, conn) {
  await db(conn).query(
    'UPDATE price_lists SET name=?, code=?, is_default=?, is_active=? WHERE id=?',
    [name, code, isDefault, isActive, id]
  );
}

/** شريحة افتراضية واحدة بس — نصفّر الباقي */
async function clearDefaultExcept(id, conn) {
  await db(conn).query('UPDATE price_lists SET is_default=0 WHERE id<>?', [id]);
}

async function hasDefault(conn) {
  const [rows] = await db(conn).query('SELECT id FROM price_lists WHERE is_default=1 LIMIT 1');
  return rows.length > 0;
}

async function listItemPrices(priceListId, conn) {
  const [rows] = await db(conn).query(
    'SELECT item_id, price, sale_unit, units_per_sale FROM item_prices WHERE price_list_id=?', [priceListId]
  );
  return rows;
}

async function upsertItemPrice({ itemId, priceListId, price, saleUnit = 'قطعة', unitsPerSale = '1.0000', userId }, conn) {
  await db(conn).query(
    `INSERT INTO item_prices (item_id, price_list_id, price, sale_unit, units_per_sale, updated_by)
     VALUES (?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE price=VALUES(price), sale_unit=VALUES(sale_unit),
       units_per_sale=VALUES(units_per_sale), updated_by=VALUES(updated_by)`,
    [itemId, priceListId, price, saleUnit, unitsPerSale, userId]
  );
}

/** أصناف نشطة (id فقط) — لتحديث أسعار الشريحة */
async function activeItemIds(conn) {
  const [rows] = await db(conn).query('SELECT id FROM items WHERE is_active=1');
  return rows;
}

/** أصناف نشطة للقوائم المنسدلة ولشاشة أسعار الشريحة */
async function activeItemsLite(conn) {
  const [rows] = await db(conn).query(
    'SELECT id, name, sku, unit, package_unit, units_per_package, sale_price FROM items WHERE is_active=1 ORDER BY name'
  );
  return rows;
}

// ── العروض ──────────────────────────────────────────────────

/** العروض السارية في تاريخ معيّن لشريحة سعر معيّنة */
async function activePromotionsFor(date, priceListId, conn) {
  const [rows] = await db(conn).query(
    `SELECT * FROM promotions
     WHERE is_active=1
       AND start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
       AND (price_list_id IS NULL OR price_list_id = ?)
     ORDER BY priority DESC, id DESC`,
    [date, date, priceListId || 0]
  );
  return rows;
}

async function listPromotions(conn) {
  const [rows] = await db(conn).query(
    `SELECT p.*, pl.name AS price_list_name, i.name AS item_name,
            (SELECT COUNT(*) FROM invoices inv WHERE inv.promotion_id=p.id) AS usage_count
     FROM promotions p
     LEFT JOIN price_lists pl ON pl.id=p.price_list_id
     LEFT JOIN items i ON i.id=p.item_id
     ORDER BY p.is_active DESC, p.id DESC`
  );
  return rows;
}

async function findPromotion(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM promotions WHERE id=?', [id]);
  return rows[0] || null;
}

async function insertPromotion(values, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO promotions
       (name, code, promotion_type, price_list_id, item_id, discount_percent,
        min_invoice_total, buy_qty, bonus_qty, start_date, end_date, priority, is_active, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    values
  );
  return result.insertId;
}

async function updatePromotion(id, values, conn) {
  await db(conn).query(
    `UPDATE promotions SET
       name=?, code=?, promotion_type=?, price_list_id=?, item_id=?, discount_percent=?,
       min_invoice_total=?, buy_qty=?, bonus_qty=?, start_date=?, end_date=?,
       priority=?, is_active=?
     WHERE id=?`,
    [...values, id]
  );
}

async function togglePromotion(id, conn) {
  await db(conn).query('UPDATE promotions SET is_active = IF(is_active=1,0,1) WHERE id=?', [id]);
}

module.exports = {
  findDefaultPriceListId,
  findFirstActivePriceListId,
  findActivePriceListId,
  itemPricesForList,
  itemSalePrices,
  activeItemsSalePrices,
  itemPricesByLists,
  listPriceLists,
  listPriceListsWithCounts,
  listActiveCategories,
  findPriceList,
  insertPriceList,
  updatePriceList,
  clearDefaultExcept,
  hasDefault,
  listItemPrices,
  upsertItemPrice,
  activeItemIds,
  activeItemsLite,
  activePromotionsFor,
  listPromotions,
  findPromotion,
  insertPromotion,
  updatePromotion,
  togglePromotion,

  // ── منطق التسعير والعروض (نُقل من services/pricing.js) ─────

  async getDefaultPriceListId(conn) {
    const id = await findDefaultPriceListId(conn);
    if (id) return id;
    return findFirstActivePriceListId(conn);
  },

  async resolvePriceListId(conn, customer) {
    if (customer && customer.price_list_id) {
      const id = await findActivePriceListId(customer.price_list_id, conn);
      if (id) return id;
    }
    return module.exports.getDefaultPriceListId(conn);
  },

  /**
   * أسعار الأصناف من شريحة السعر، مع fallback لسعر الصنف الافتراضي.
   * @returns {Promise<Map<number, string>>} itemId -> price
   */
  async resolvePrices(conn, priceListId, itemIds) {
    const ids = [...new Set(itemIds.map(Number).filter(Boolean))];
    const result = new Map();
    if (!ids.length) return result;

    if (priceListId) {
      const rows = await itemPricesForList(priceListId, ids, conn);
      for (const row of rows) result.set(Number(row.item_id), String(row.price));
    }

    const missing = ids.filter((id) => !result.has(id));
    if (missing.length) {
      const items = await itemSalePrices(missing, conn);
      for (const item of items) result.set(Number(item.id), String(item.sale_price));
    }

    for (const id of ids) if (!result.has(id)) result.set(id, '0.0000');
    return result;
  },

  /** سعر ووحدة البيع من شريحة العميل، مع fallback للوحدة الداخلية. */
  async resolvePriceDetails(conn, priceListId, itemIds) {
    const ids = [...new Set(itemIds.map(Number).filter(Boolean))];
    const result = new Map();
    if (!ids.length) return result;

    const [items] = await db(conn).query(
      'SELECT id, sale_price, unit FROM items WHERE id IN (?) AND is_active=1', [ids]
    );
    for (const item of items) {
      result.set(Number(item.id), {
        price: String(item.sale_price),
        saleUnit: item.unit || 'قطعة',
        unitsPerSale: '1.0000',
      });
    }
    if (priceListId) {
      const rows = await itemPricesForList(priceListId, ids, conn);
      for (const row of rows) {
        result.set(Number(row.item_id), {
          price: String(row.price),
          saleUnit: row.sale_unit || 'قطعة',
          unitsPerSale: String(row.units_per_sale || '1.0000'),
        });
      }
    }
    return result;
  },

  /** أسعار كل الأصناف لشريحة معينة (للعرض في شاشة الفاتورة) */
  async priceMapByList(conn, priceListIds) {
    const ids = [...new Set(priceListIds.map(Number).filter(Boolean))];
    const map = {};
    if (!ids.length) return map;

    const items = await activeItemsSalePrices(conn);
    for (const listId of ids) {
      map[listId] = {};
      for (const item of items) map[listId][item.id] = {
        price: String(item.sale_price), saleUnit: item.unit || 'قطعة', unitsPerSale: '1.0000'
      };
    }

    const rows = await itemPricesByLists(ids, conn);
      for (const row of rows) {
      if (!map[row.price_list_id]) continue;
      map[row.price_list_id][row.item_id] = {
        price: String(row.price),
        saleUnit: row.sale_unit || 'قطعة',
        unitsPerSale: String(row.units_per_sale || '1.0000'),
      };
    }
    return map;
  },

  /**
   * تقييم كل العروض السارية واختيار الأفضل للعميل فقط (بدون تراكم).
   *
   * @param {object} conn
   * @param {object} opts { priceListId, lines:[{itemId, qty, price, gross}], subtotal, date }
   * @returns {Promise<{promotion: object|null, discount: string, bonusLines: Array}>}
   */
  async resolvePromotion(conn, { priceListId, lines, subtotal, date }) {
    const promotions = await activePromotionsFor(date, priceListId, conn);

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
  },

  /**
   * توزيع خصم الفاتورة على السطور بنسبة الإجمالي، مع تصفية فرق التقريب
   * على آخر سطر حتى يساوي مجموع توزيع الخصم خصم الفاتورة بالضبط.
   */
  allocateDiscount(lines, discountTotal) {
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
  },

  /** ملخص نصي للعرض لعرضه في الواجهة/التقارير */
  describePromotion(promo) {
    if (!promo) return '';
    if (promo.promotion_type === 'percent_invoice') {
      return `${promo.name} - خصم ${Number(promo.discount_percent)}%`;
    }
    return `${promo.name} - اشتري ${Number(promo.buy_qty)} وخد ${Number(promo.bonus_qty)} مجاناً`;
  },
};
