/**
 * الفواتير (بيع من مخزن المندوب للعميل) — الاستعلامات ومنطق المعاينة والإنشاء والترحيل المحاسبي.
 */
const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');
const customerModel = require('./customerModel');
const warehouseModel = require('./warehouseModel');
const pricingModel = require('./pricingModel');
const visitModel = require('./visitModel');
const documentSequenceModel = require('./documentSequenceModel');
const invoicePostingModel = require('./invoicePostingModel');
const invoiceAccountingModel = require('./invoiceAccountingModel');
const invoicePreparationModel = require('./invoicePreparationModel');
const invoiceCostModel = require('./invoiceCostModel');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const mergeQuantities = invoicePreparationModel.mergeQuantities;

async function listToday(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name as customer_name, p.name as promotion_name, v.visit_no
     FROM invoices inv
     JOIN customers c ON c.id=inv.customer_id
     LEFT JOIN promotions p ON p.id=inv.promotion_id
     LEFT JOIN visits v ON v.id=inv.visit_id
     WHERE inv.rep_id=? AND inv.invoice_date=CURDATE() ORDER BY inv.id DESC`,
    [repId]
  );
  return rows;
}

/** فواتير المندوب ليوم محدد (حد أقصى 100 صف، الأحدث أولًا) — لواجهة /app */
async function listByDate(repId, date, conn, { customer = '' } = {}) {
  const targetDate = date || (await currentDate(conn));
  const search = String(customer || '').trim();
  const customerFilter = search ? ' AND c.name LIKE ?' : '';
  const params = search ? [repId, targetDate, `%${search}%`] : [repId, targetDate];
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, c.name AS customer_name,
            inv.payment_type, inv.subtotal, inv.discount_total, inv.tax_total,
            inv.grand_total, inv.status
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     WHERE inv.rep_id = ? AND inv.invoice_date = ?${customerFilter}
     ORDER BY inv.id DESC
     LIMIT 100`,
    params
  );
  return { date: String(targetDate).slice(0, 10), rows };
}

/** مخزن وخزنة المندوب اللي الفاتورة بتتسجل منهما */
async function repAssets(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id
     FROM reps r LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=?`,
    [repId]
  );
  return rows[0] || null;
}

/** أصناف مخزن المندوب المتاحة للبيع (شاشة الفاتورة) */
async function custodyForSale(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty, i.name, i.unit, i.sale_price
     FROM warehouse_current_stock wcs JOIN items i ON i.id=wcs.item_id
     WHERE wcs.warehouse_id=? AND wcs.qty>0 AND i.is_active=1 ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/** أصناف الفاتورة (id + name + unit + التكلفة) للتأكد إنها موجودة ومفعلة */
async function findActiveItems(itemIds, conn) {
  if (!itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT id, name, unit, avg_cost, purchase_price, tax_code FROM items WHERE id IN (?) AND is_active=1',
    [itemIds]
  );
  return rows;
}

/** تاريخ اليوم من الدورة نفسها (مش ساعة السيرفر) */
async function currentDate(conn) {
  const [rows] = await db(conn).query('SELECT CURDATE() AS d');
  return rows[0].d;
}

async function insert(invoice, conn) {
  const {
    invoiceNo, repId, customerId, visitId, warehouseId, treasuryId,
    paymentType, subtotal, promotionId, discountTotal, taxTotal, grandTotal, userId, clientUuid,
  } = invoice;

  const [result] = await db(conn).query(
    `INSERT INTO invoices
       (invoice_no, rep_id, customer_id, visit_id, warehouse_id, treasury_id, payment_type,
        subtotal, promotion_id, discount_total, tax_total, grand_total, paid_amount, remaining_amount,
        payment_status, invoice_date, status, client_uuid, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'0.0000',?,'unpaid',CURDATE(),'draft',?,?)`,
    [
      invoiceNo, repId, customerId, visitId || null, warehouseId, treasuryId,
      paymentType, subtotal, promotionId, discountTotal, taxTotal, grandTotal, grandTotal, clientUuid || null, userId,
    ]
  );
  return result.insertId;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, invoice_no, rep_id, customer_id, visit_id, payment_type, subtotal, discount_total, tax_total, grand_total, status FROM invoices WHERE client_uuid=?',
    [clientUuid]
  );
  return rows[0] || null;
}

async function insertItem(line, conn) {
  const { invoiceId, itemId, qty, unitPrice, saleUnit = 'قطعة', unitsPerSale = '1.0000', stockQty = qty,
    discount, lineTotal, unitCost = '0.0000', promotionId, taxCode = 'STANDARD', taxRate = '0.0000', taxTotal = '0.0000' } = line;
  await db(conn).query(
    `INSERT INTO invoice_items
       (invoice_id, item_id, qty, unit_price, sale_unit, units_per_sale, stock_qty,
        discount, line_total, unit_cost, tax_code, tax_rate, tax_total, promotion_id, is_bonus)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
    [invoiceId, itemId, qty, unitPrice, saleUnit, unitsPerSale, stockQty, discount, lineTotal, unitCost, taxCode, taxRate, taxTotal, promotionId]
  );
}

/** سطر كمية مجانية من عرض (سعر صفر وبدون خصم، مع تكلفة الوحدة للـ COGS) */
async function insertBonusItem(line, conn) {
  const { invoiceId, itemId, qty, saleUnit = 'قطعة', unitsPerSale = '1.0000', stockQty = qty,
    unitCost = '0.0000', promotionId } = line;
  await db(conn).query(
    `INSERT INTO invoice_items
       (invoice_id, item_id, qty, unit_price, sale_unit, units_per_sale, stock_qty,
        discount, line_total, unit_cost, promotion_id, is_bonus)
     VALUES (?,?,?,?,?,?,?,0,0,?,?,1)`,
    [invoiceId, itemId, qty, '0.0000', saleUnit, unitsPerSale, stockQty, unitCost, promotionId]
  );
}

/** فواتير المندوب النشطة (اختيار الفاتورة الأصلية عند المرتجع) */
async function listActiveForRep(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.grand_total, inv.payment_type,
            inv.visit_id, inv.status, c.name AS customer_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     WHERE inv.rep_id = ? AND inv.status IN ('active','draft')
     ORDER BY inv.id DESC LIMIT 200`,
    [repId]
  );
  return rows;
}

/** فاتورة للتحقق منها عند عمل مرتجع (مع بيانات مخزن وخزنة المندوب) */
async function findForReturn(id, conn, forUpdate = true) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name AS customer_name,
            r.warehouse_id AS rep_warehouse_id, t.id AS rep_treasury_id
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     JOIN reps r ON r.id = inv.rep_id
     LEFT JOIN treasuries t ON t.rep_id = r.id
     WHERE inv.id = ?${forUpdate ? ' FOR UPDATE' : ''}`,
    [id]
  );
  return rows[0] || null;
}

/**
 * سطور الفاتورة مع الكمية اللي اترجعت قبل كده لكل سطر.
 * الربط بـ invoice_item_id مش item_id عشان لو نفس الصنف متكرر
 * (سطر مدفوع + سطر بونص) مايتخلطوش.
 */
async function itemsWithReturned(invoiceId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ii.id, ii.item_id, ii.qty, ii.unit_price, ii.sale_unit, ii.units_per_sale, ii.stock_qty,
            ii.discount, ii.line_total, ii.unit_cost, ii.tax_rate, ii.tax_total, ii.is_bonus,
            i.name, i.unit,
            COALESCE((
              SELECT SUM(iri.qty)
              FROM invoice_return_items iri
              JOIN invoice_returns ir ON ir.id = iri.invoice_return_id
              WHERE iri.invoice_item_id = ii.id AND ir.status IN ('active','draft')
            ), 0) AS returned_qty
     FROM invoice_items ii
     JOIN items i ON i.id = ii.item_id
     WHERE ii.invoice_id = ?
     ORDER BY ii.id`,
    [invoiceId]
  );
  return rows;
}

/** بيانات شاشة الفاتورة: مخزون المندوب + العملاء + الشرائح + الأسعار + الزيارات المفتوحة */
async function formData(repId) {
  const rep = await repAssets(repId);
  if (!rep) return null;

  const [custody, customers, allPriceLists, openVisits] = await Promise.all([
    custodyForSale(rep.warehouse_id),
    customerModel.findActiveForSale(repId),
    pricingModel.listPriceLists(),
    visitModel.list({ repId, status: 'open' }),
  ]);

  const priceLists = allPriceLists.filter((p) => p.is_active);
  const prices = await pricingModel.priceMapByList(null, priceLists.map((p) => p.id));
  const defaultPriceListId = await pricingModel.getDefaultPriceListId(null);

  return { rep, custody, customers, priceLists, prices, defaultPriceListId, openVisits };
}

async function prepareInvoice(conn, input) { return invoicePreparationModel.prepareInvoice(conn, input, { repAssets, findActiveItems, currentDate }); }

/** معاينة الفاتورة على السيرفر بدون أي كتابة في قاعدة البيانات */
async function preview({ repId, customerId, visitId, paymentType, itemIds, qtys }) {
  const conn = await pool.getConnection();
  try {
    const prep = await prepareInvoice(conn, {
      repId,
      customerId,
      visitId,
      paymentType,
      itemIds,
      qtys,
      lock: false,
    });

    const previewLines = prep.lines.map((line, i) => {
      const lineDiscount = prep.allocation[i];
      return {
        item_id: line.itemId,
        name: line.name,
        unit: line.unit,
        sale_unit: line.saleUnit,
        units_per_sale: line.unitsPerSale,
        stock_qty: money.round(line.stockQty, 4),
        qty: Number(line.qty).toFixed(2),
        unit_price: money.round(line.price, 4),
        gross: money.round(line.gross, 4),
        discount: money.round(lineDiscount, 4),
        line_total: money.round(money.sub(line.gross, lineDiscount), 4),
        tax_code: line.taxCode,
        tax_rate: money.round(line.taxRate || '0', 4),
        tax_total: money.round(line.taxTotal || '0', 4),
        is_bonus: 0,
      };
    });

    for (const bonus of prep.bonusLines) {
      const item = prep.itemMap.get(bonus.itemId);
      previewLines.push({
        item_id: bonus.itemId,
        name: item ? item.name : String(bonus.itemId),
        unit: item ? item.unit : '',
        sale_unit: bonus.saleUnit,
        units_per_sale: bonus.unitsPerSale,
        stock_qty: money.round(bonus.stockQty, 4),
        qty: Number(bonus.qty).toFixed(2),
        unit_price: '0.0000',
        gross: '0.0000',
        discount: '0.0000',
        line_total: '0.0000',
        is_bonus: 1,
      });
    }

    return {
      lines: previewLines,
      promotion: prep.promo
        ? { id: Number(prep.promo.id), description: pricingModel.describePromotion(prep.promo) }
        : null,
      subtotal: money.round(prep.subtotal, 4),
      discount_total: money.round(prep.discountTotal, 4),
      tax_total: money.round(prep.taxTotal, 4),
      grand_total: money.round(prep.grandTotal, 4),
    };
  } finally {
    conn.release();
  }
}

async function create({ repId, userId, customerId, visitId, paymentType, itemIds, qtys, clientUuid }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب الفاتورة غير صالح');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const replay = await findByClientUuid(clientUuid, conn);
    if (replay) {
      if (Number(replay.rep_id) !== Number(repId) || Number(replay.customer_id) !== Number(customerId)) {
        throw new Error('مفتاح الطلب مستخدم لفاتورة أخرى');
      }
      await conn.commit();
      return {
        invoiceId: Number(replay.id), invoiceNo: replay.invoice_no, status: replay.status,
        visitId: replay.visit_id ? Number(replay.visit_id) : null,
        totals: {
          subtotal: money.round(replay.subtotal, 4),
          discount_total: money.round(replay.discount_total, 4),
          tax_total: money.round(replay.tax_total, 4),
          grand_total: money.round(replay.grand_total, 4),
        },
      };
    }

    const prep = await prepareInvoice(conn, {
      repId,
      customerId,
      visitId,
      paymentType,
      itemIds,
      qtys,
      lock: false,
    });

    const {
      rep, today, lines, promo, bonusLines,
      discountTotal, allocation, subtotal, taxTotal, grandTotal, required, itemMap,
    } = prep;

    const unitCostMap = await invoiceCostModel.unitCosts(conn, today, itemMap, required.keys());

    // 2) الزيارة: المختارة أو المفتوحة لنفس العميل/اليوم
    let resolvedVisitId = visitId ? Number(visitId) : null;
    if (!resolvedVisitId) {
      const ensured = await visitModel.ensureOpenVisit(conn, {
        repId,
        customerId,
        visitDate: today,
        userId,
      });
      resolvedVisitId = ensured.id;
    } else {
      const visit = await visitModel.findForUpdate(resolvedVisitId, conn);
      if (!visit || Number(visit.rep_id) !== Number(repId)
        || Number(visit.customer_id) !== Number(customerId) || visit.status !== 'open') {
        throw new Error('الزيارة غير مفتوحة أو لا تخص هذا العميل والمندوب');
      }
    }

    if (paymentType === 'credit') {
      const [[creditState]] = await db(conn).query(
        'SELECT balance,credit_limit FROM customers WHERE id=? FOR UPDATE', [customerId]
      );
      const [[reserved]] = await db(conn).query(
        `SELECT COALESCE(SUM(grand_total),0) AS amount FROM invoices
         WHERE customer_id=? AND payment_type='credit' AND status='draft'`, [customerId]
      );
      if (creditState && creditState.credit_limit !== null) {
        const projected = money.add(money.add(creditState.balance || '0.0000', reserved.amount || '0.0000'), grandTotal);
        if (money.gt(projected, creditState.credit_limit)) {
          throw new Error(`الفواتير غير المرحلة تتجاوز حد ائتمان العميل. الحد ${money.round(creditState.credit_limit, 2)} والمستحق المتوقع ${money.round(projected, 2)}`);
        }
      }
    }

    // 3) حفظ الفاتورة والسطور والحركات في نفس الـ transaction
    const invoiceNo = await documentSequenceModel.nextNumber(conn, 'INV');
    const invoiceId = await insert(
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
        taxTotal,
        grandTotal,
        userId,
        clientUuid,
      },
      conn
    );

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineDiscount = allocation[i];
      const unitCost = unitCostMap.get(line.itemId) || '0.0000';
      await insertItem(
        {
          invoiceId,
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.price,
          saleUnit: line.saleUnit,
          unitsPerSale: line.unitsPerSale,
          stockQty: line.stockQty,
          discount: lineDiscount,
          lineTotal: money.sub(line.gross, lineDiscount),
          taxCode: line.taxCode,
          taxRate: line.taxRate,
          taxTotal: line.taxTotal,
          unitCost,
          promotionId: promo ? promo.id : null,
        },
        conn
      );
    }

    for (const bonus of bonusLines) {
      const unitCost = unitCostMap.get(bonus.itemId) || '0.0000';

      await insertBonusItem(
        {
          invoiceId,
          itemId: bonus.itemId,
          qty: bonus.qty,
          saleUnit: bonus.saleUnit,
          unitsPerSale: bonus.unitsPerSale,
          stockQty: bonus.stockQty,
          unitCost,
          promotionId: promo ? promo.id : null,
        },
        conn
      );
    }

    await conn.commit();
    return {
      invoiceId,
      invoiceNo,
      visitId: resolvedVisitId,
      status: 'draft',
      promoNote: promo ? ` · تم تطبيق عرض: ${pricingModel.describePromotion(promo)}` : '',
      totals: {
        subtotal: money.round(subtotal, 4),
        discount_total: money.round(discountTotal, 4),
        tax_total: money.round(taxTotal, 4),
        grand_total: money.round(grandTotal, 4),
      },
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** ترحيل فواتير مسودة الزيارة؛ يُستدعى داخل معاملة إقفال الزيارة فقط. */
async function postDraftsForVisit(conn, visit, userId) {
  const [invoices] = await db(conn).query(
    `SELECT id, invoice_no, rep_id, customer_id, warehouse_id, treasury_id, payment_type,
            subtotal, discount_total, tax_total, grand_total, invoice_date
     FROM invoices WHERE visit_id=? AND status='draft' ORDER BY id FOR UPDATE`, [visit.id]
  );

  for (const invoice of invoices) {
    if (Number(invoice.rep_id) !== Number(visit.rep_id)
      || Number(invoice.customer_id) !== Number(visit.customer_id)) {
      throw new Error('الفاتورة لا تطابق المندوب والعميل المسجلين في الزيارة');
    }
    const [lines] = await db(conn).query(
      `SELECT item_id, stock_qty, unit_cost FROM invoice_items WHERE invoice_id=? ORDER BY id`,
      [invoice.id]
    );
    const required = new Map();
    for (const line of lines) {
      const itemId = Number(line.item_id);
      required.set(itemId, money.add(required.get(itemId) || '0.0000', line.stock_qty));
    }

    const rep = await repAssets(invoice.rep_id, conn);
    const [customerRows] = await db(conn).query(
      'SELECT id, name FROM customers WHERE id=?', [invoice.customer_id]
    );
    if (!rep || !customerRows[0]) throw new Error('بيانات المندوب أو العميل غير موجودة وقت الإقفال');
    const customer = customerRows[0];
    const cogsTotal = lines.reduce((total, line) =>
      money.add(total, money.mulQty(line.unit_cost || '0.0000', line.stock_qty)), '0.0000');

    await invoicePostingModel.applyInventoryAndPayment(conn, {
      required, rep, paymentType: invoice.payment_type, customerId: invoice.customer_id,
      grandTotal: invoice.grand_total, invoiceId: invoice.id, invoiceNo: invoice.invoice_no, userId,
    });
    const journalEntryNo = await invoicePostingModel.postSaleJournal(conn, {
      today: invoice.invoice_date, customer, paymentType: invoice.payment_type, rep,
      invoiceNo: invoice.invoice_no, invoiceId: invoice.id, userId,
      customerId: invoice.customer_id, subtotal: invoice.subtotal,
      discountTotal: invoice.discount_total, taxTotal: invoice.tax_total,
      grandTotal: invoice.grand_total, cogsTotal,
    });
    await db(conn).query(
      `UPDATE invoices SET status='active', paid_amount=?, remaining_amount=?, payment_status=?
       WHERE id=? AND status='draft'`,
      [invoice.payment_type === 'cash' ? invoice.grand_total : '0.0000',
        invoice.payment_type === 'cash' ? '0.0000' : invoice.grand_total,
        invoice.payment_type === 'cash' ? 'paid' : 'unpaid', invoice.id]
    );
    invoice.journal_entry_no = journalEntryNo;
  }
  return invoices;
}

/** إلغاء فاتورة مرحلة بعكس أثرها التشغيلي والقيد، دون حذف السجل الأصلي. */
async function cancel({ id, userId, reason }) {
  if (!reason || !String(reason).trim()) throw new Error('سبب إلغاء الفاتورة مطلوب');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const invoice = await findForReturn(id, conn, true);
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    if (invoice.status === 'cancelled') { await conn.commit(); return { cancelled: false, alreadyCancelled: true }; }
    if (invoice.status !== 'active') throw new Error('لا يمكن إلغاء فاتورة غير مرحلة');
    const [[dependent]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM invoice_returns WHERE invoice_id=? AND status='active'`, [id]
    );
    if (Number(dependent.count)) throw new Error('لا يمكن إلغاء فاتورة لها مرتجعات نشطة');
    const [[receipts]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM receipt_allocations ra
       JOIN customer_receipts cr ON cr.id=ra.receipt_id
       WHERE ra.invoice_id=? AND cr.status<>'cancelled'`, [id]
    );
    if (Number(receipts.count)) throw new Error('لا يمكن إلغاء فاتورة عليها تحصيلات');

    const [lines] = await db(conn).query('SELECT item_id,stock_qty FROM invoice_items WHERE invoice_id=?', [id]);
    for (const line of lines) {
      await stockModel.applyMove(conn, { warehouseId: invoice.rep_warehouse_id, itemId: line.item_id,
        direction: 'in', qty: line.stock_qty, type: 'sale_cancel', refTable: 'invoices', refId: id });
    }
    if (invoice.payment_type === 'cash' && money.gt(invoice.grand_total, '0')) {
      await treasuryModel.applyTransaction(conn, { toTreasuryId: invoice.rep_treasury_id,
        amount: invoice.grand_total, type: 'sale_cancel', refTable: 'invoices', refId: id,
        description: `عكس فاتورة ${invoice.invoice_no}`, createdBy: userId });
    } else if (invoice.payment_type === 'credit') {
      await customerModel.subtractBalance(invoice.customer_id, invoice.grand_total, conn);
    }
    const [entries] = await db(conn).query(
      `SELECT id FROM journal_entries WHERE source_type='invoice' AND source_id=? AND event_type='sale' FOR UPDATE`, [id]
    );
    if (!entries.length) throw new Error('القيد الأصلي للفاتورة غير موجود');
    await accountingModel.reverseEntry(conn, entries[0].id, { createdBy: userId, reason: String(reason).trim() });
    await db(conn).query(
      `UPDATE invoices SET status='cancelled', cancelled_at=NOW(), cancelled_by=?, cancellation_reason=? WHERE id=? AND status='active'`,
      [userId, String(reason).trim().slice(0, 255), id]
    );
    await conn.commit();
    return { cancelled: true };
  } catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

module.exports = {
  listToday,
  listByDate,
  repAssets,
  custodyForSale,
  findActiveItems,
  currentDate,
  insert,
  findByClientUuid,
  insertItem,
  insertBonusItem,
  listActiveForRep,
  findForReturn,
  itemsWithReturned,
  formData,
  mergeQuantities,
  buildSaleLines: invoiceAccountingModel.buildSaleLines,
  preview,
  create,
  postDraftsForVisit,
  cancel,
};
