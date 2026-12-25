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
const dayCloseModel = require('./dayCloseModel');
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

/** أصناف مخزن المندوب المتاحة للبيع (شاشة الفاتورة) — مع التصنيف */
async function custodyForSale(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty, i.name, i.unit, i.sale_price, i.category_id,
            ic.name AS category_name, ic.sort_order AS category_sort
     FROM warehouse_current_stock wcs
     JOIN items i ON i.id=wcs.item_id
     LEFT JOIN item_categories ic ON ic.id=i.category_id AND ic.is_active=1
     WHERE wcs.warehouse_id=? AND wcs.qty>0 AND i.is_active=1
     ORDER BY ic.sort_order IS NULL, ic.sort_order, i.name`,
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
  const where = ["inv.status IN ('active','draft')"];
  const params = [];
  if (Array.isArray(repId)) {
    if (!repId.length) return [];
    where.push('inv.rep_id IN (?)');
    params.push(repId.map(Number));
  } else if (repId) {
    where.push('inv.rep_id = ?');
    params.push(Number(repId));
  }
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.grand_total, inv.payment_type,
            inv.returned_amount, inv.remaining_amount, inv.visit_id, inv.status, c.name AS customer_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     WHERE ${where.join(' AND ')}
     ORDER BY inv.id DESC LIMIT 200`,
    params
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

  const [custody, customers, allPriceLists, openVisits, categories] = await Promise.all([
    custodyForSale(rep.warehouse_id),
    customerModel.findActiveForSale(repId),
    pricingModel.listPriceLists(),
    visitModel.list({ repId, status: 'open' }),
    pricingModel.listActiveCategories(),
  ]);

  const priceLists = allPriceLists.filter((p) => p.is_active);
  const prices = await pricingModel.priceMapByList(null, priceLists.map((p) => p.id));
  const defaultPriceListId = await pricingModel.getDefaultPriceListId(null);

  return { rep, custody, customers, priceLists, prices, defaultPriceListId, openVisits, categories };
}

async function prepareInvoice(conn, input) { return invoicePreparationModel.prepareInvoice(conn, input, { repAssets, findActiveItems, currentDate }); }

/** معاينة الفاتورة على السيرفر بدون أي كتابة في قاعدة البيانات */
async function preview({ repId, customerId, visitId, paymentType, itemIds, qtys, categoryIds }) {
  const conn = await pool.getConnection();
  try {
    const prep = await prepareInvoice(conn, {
      repId,
      customerId,
      visitId,
      paymentType,
      itemIds,
      qtys,
      categoryIds,
      lock: true,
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

async function create({ repId, userId, customerId, visitId, paymentType = 'credit', itemIds, qtys, clientUuid, categoryIds }) {
  const resolvedPaymentType = paymentType === 'cash' ? 'cash' : 'credit';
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
        invoiceId: Number(replay.invoiceId), invoiceNo: replay.invoice_no, status: replay.status,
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
      paymentType: resolvedPaymentType,
      itemIds,
      qtys,
      lock: true,
    });

    const {
      rep, today, lines, promo, bonusLines,
      discountTotal, allocation, subtotal, taxTotal, grandTotal, required, itemMap,
    } = prep;

    await dayCloseModel.assertDayOpen({ repId, date: today, conn });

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

    if (resolvedPaymentType === 'credit') {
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
        treasuryId: resolvedPaymentType === 'cash' ? rep.treasury_id : null,
        paymentType: resolvedPaymentType,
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
    if (invoice.payment_type === 'credit') {
      await recalculateInvoiceBalance(conn, invoice.id);
    }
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
    await dayCloseModel.assertDayOpen({ repId: invoice.rep_id, date: invoice.invoice_date, conn });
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
      `SELECT id FROM journal_entries WHERE source_type='invoice' AND source_id=? AND event_type='sale' AND status='posted' ORDER BY id DESC LIMIT 1 FOR UPDATE`, [id]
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


/** 1.12.3/2.2: تعديل سطر فاتورة مسودة داخل زيارة مفتوحة.
 * يُحدّث الكمية والخصم وإعادة حساب إجمالي السطر والفاتورة.
 * لا يُطبّق على الفواتير المرحلة (active) - يجب إلغاء الفاتورة بالكامل أولاً.
 */
async function modifyInvoiceLine({ invoiceId, lineId, qty, discount, repId, userId }, conn) {
  if (!qty && discount === undefined && discount === null) {
    throw new Error('يجب تحديد كمية أو خصم على الأقل للتعديل');
  }

  const connOwner = conn || await pool.getConnection();
  const ownConn = !conn;
  try {
    if (!ownConn) await connOwner.beginTransaction();

    // التحقق من أن الفاتورة مسودة ومرتبطة بزيارة مفتوحة
    const [invoices] = await connOwner.query(
      `SELECT inv.id, inv.status, inv.visit_id, inv.rep_id, inv.invoice_date, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE`,
      [invoiceId]
    );
    if (!invoices.length) {
      throw new Error('الفاتورة غير موجودة أو ليست في حالة مسودة أو لا ترتبط بزيارة مفتوحة');
    }
    const inv = invoices[0];
    await dayCloseModel.assertDayOpen({ repId: inv.rep_id, date: inv.invoice_date, conn: connOwner });
    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن تعديل سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }

    // التحقق من وجود السطر
    const [lines] = await connOwner.query(
      'SELECT id, item_id, qty, discount, line_total, unit_price FROM invoice_items WHERE id = ? AND invoice_id = ? FOR UPDATE',
      [lineId, invoiceId]
    );
    if (!lines.length) {
      throw new Error('سطر الفاتورة غير موجود');
    }
    const line = lines[0];

    const newQty = qty !== undefined ? String(qty) : line.qty;
    const newDiscount = discount !== undefined ? String(discount) : line.discount;

    // إعادة حساب إجمالي السطر
    const unitPrice = String(line.unit_price);
    const gross = money.mul(unitPrice, newQty);
    const lineTotal = money.sub(gross, newDiscount);

    await connOwner.query(
      'UPDATE invoice_items SET qty = ?, discount = ?, line_total = ? WHERE id = ?',
      [newQty, newDiscount, lineTotal, lineId]
    );

    // إعادة حساب إجماليات الفاتورة
    const [items] = await connOwner.query(
      'SELECT line_total, tax_total, discount FROM invoice_items WHERE invoice_id = ?',
      [invoiceId]
    );
    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      // line_total في قاعدة البيانات هو بالفعل (الكمية × السعر - الخصم)، أي صافي السطر
      newSubtotal = money.add(newSubtotal, it.line_total || '0');
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);

    await connOwner.query(
      `UPDATE invoices SET subtotal = ?, discount_total = ?, tax_total = ?, grand_total = ?
       WHERE id = ?`,
      [newSubtotal, newDiscountTotal, newTaxTotal, newGrandTotal, invoiceId]
    );

    if (ownConn) await connOwner.commit();
    return { modified: true, invoiceId, lineId, newQty, newDiscount, newGrandTotal };
  } catch (err) {
    if (ownConn) await connOwner.rollback();
    throw err;
  } finally {
    if (ownConn) connOwner.release();
  }
}

/** 1.12.3/2.2: إلغاء سطر فاتورة مسودة داخل زيارة مفتوحة.
 * يحذف السطر بشكل منطقي ويعيد حساب إجماليات الفاتورة.
 * لا يُطبّق على الفواتير المرحلة (active) - يجب إلغاء الفاتورة بالكامل أولاً.
 */
async function cancelInvoiceLine({ invoiceId, lineId, repId, userId, reason }, conn) {
  if (!reason || !String(reason).trim()) {
    throw new Error('سبب الإلغاء مطلوب');
  }

  const connOwner = conn || await pool.getConnection();
  const ownConn = !conn;
  try {
    if (!ownConn) await connOwner.beginTransaction();

    // التحقق من أن الفاتورة مسودة ومرتبطة بزيارة مفتوحة
    const [invoices] = await connOwner.query(
      `SELECT inv.id, inv.status, inv.visit_id, inv.rep_id, inv.invoice_date, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE`,
      [invoiceId]
    );
    if (!invoices.length) {
      throw new Error('الفاتورة غير موجودة أو ليست في حالة مسودة أو لا ترتبط بزيارة مفتوحة');
    }
    const inv = invoices[0];
    await dayCloseModel.assertDayOpen({ repId: inv.rep_id, date: inv.invoice_date, conn: connOwner });
    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن إلغاء سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }

    // التحقق من وجود السطر
    const [lines] = await connOwner.query(
      'SELECT id FROM invoice_items WHERE id = ? AND invoice_id = ? FOR UPDATE',
      [lineId, invoiceId]
    );
    if (!lines.length) {
      throw new Error('سطر الفاتورة غير موجود');
    }

    // حذف السطر (إلغاء منطقي)
    await connOwner.query(
      'DELETE FROM invoice_items WHERE id = ? AND invoice_id = ?',
      [lineId, invoiceId]
    );

    // إعادة حساب إجماليات الفاتورة
    const [items] = await connOwner.query(
      'SELECT line_total, tax_total, discount FROM invoice_items WHERE invoice_id = ?',
      [invoiceId]
    );
    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      // line_total في قاعدة البيانات هو بالفعل (الكمية × السعر - الخصم)، أي صافي السطر
      newSubtotal = money.add(newSubtotal, it.line_total || '0');
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);

    await connOwner.query(
      `UPDATE invoices SET subtotal = ?, discount_total = ?, tax_total = ?, grand_total = ?
       WHERE id = ?`,
      [newSubtotal, newDiscountTotal, newTaxTotal, newGrandTotal, invoiceId]
    );

    // تسجيل في سجل التدقيق
    try {
      const auditModel = require('./auditModel');
      await auditModel.record(connOwner, {
        actorUserId: userId,
        action: 'invoice_line_cancelled',
        entityType: 'invoice_item',
        entityId: Number(lineId),
        after: { invoiceId, cancelledLineId: Number(lineId), reason: String(reason).trim() },
      });
    } catch (_e) { /* لا يؤثر على流程 */ }

    if (ownConn) await connOwner.commit();
    return { cancelled: true, invoiceId, lineId, newGrandTotal };
  } catch (err) {
    if (ownConn) await connOwner.rollback();
    throw err;
  } finally {
    if (ownConn) connOwner.release();
  }
}

/** جلب بيانات فاتورة مسودة لتعديلها من تطبيق المندوب داخل زيارة مفتوحة. */
async function findDraftForEdit({ id, repId }) {
  const [rows] = await db(null).query(
    `SELECT inv.id, inv.invoice_no, inv.rep_id, inv.customer_id, inv.visit_id,
            inv.payment_type, inv.status, inv.subtotal, inv.discount_total,
            inv.tax_total, inv.grand_total, v.status AS visit_status
     FROM invoices inv
     LEFT JOIN visits v ON v.id = inv.visit_id
     WHERE inv.id = ?`,
    [id]
  );
  const inv = rows[0];
  if (!inv) {
    const err = new Error('الفاتورة غير موجودة');
    err.status = 404; err.isOperational = true;
    throw err;
  }
  if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
    const err = new Error('هذه الفاتورة ليست لك');
    err.status = 403; err.isOperational = true;
    throw err;
  }
  if (!['draft', 'active'].includes(inv.status)) {
    const err = new Error('لا يمكن تعديل فاتورة ملغاة');
    err.status = 400; err.isOperational = true;
    throw err;
  }
  if (!inv.visit_id || inv.visit_status !== 'open') {
    const err = new Error('لا يمكن تعديل فاتورة لزيارة غير مفتوحة');
    err.status = 400; err.isOperational = true;
    throw err;
  }

  const [items] = await db(null).query(
    `SELECT item_id, qty
     FROM invoice_items
     WHERE invoice_id = ? AND is_bonus = 0
     ORDER BY id`,
    [id]
  );

  return {
    id: Number(inv.id),
    invoice_no: inv.invoice_no,
    customer_id: Number(inv.customer_id),
    visit_id: inv.visit_id ? Number(inv.visit_id) : null,
    payment_type: inv.payment_type,
    status: inv.status,
    items: items.map((it) => ({
      item_id: Number(it.item_id),
      qty: Number(it.qty),
    })),
  };
}

/** تعديل فاتورة مسودة بالكامل داخل زيارة مفتوحة مع إعادة تسعيرها وحساب عروضها وضريبتها على السيرفر. */
async function updateDraft({ id, repId, userId, customerId, visitId, paymentType = 'credit', itemIds, qtys }) {
  const resolvedPaymentType = paymentType === 'cash' ? 'cash' : 'credit';
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await db(conn).query(
      `SELECT id, invoice_no, rep_id, customer_id, visit_id, status, payment_type, grand_total,
              warehouse_id, treasury_id
       FROM invoices WHERE id = ? FOR UPDATE`,
      [id]
    );
    const existing = rows[0];
    if (!existing) throw new Error('الفاتورة غير موجودة');
    if (Number(existing.rep_id) !== Number(repId)) throw new Error('هذه الفاتورة ليست لك');
    if (!['draft', 'active'].includes(existing.status)) throw new Error('لا يمكن تعديل فاتورة ملغاة');

    const resolvedVisitId = Number(existing.visit_id || visitId);
    if (!resolvedVisitId) throw new Error('الزيارة مطلوبة لتعديل الفاتورة');

    const visit = await visitModel.findForUpdate(resolvedVisitId, conn);
    if (!visit || Number(visit.rep_id) !== Number(repId)
      || Number(visit.customer_id) !== Number(existing.customer_id) || visit.status !== 'open') {
      throw new Error('الزيارة مقفلة أو لا تخص هذا العميل والمندوب');
    }

    const [[retCount]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM invoice_returns WHERE invoice_id = ? AND status <> 'cancelled'`,
      [id]
    );
    if (Number(retCount.count)) throw new Error('لا يمكن تعديل فاتورة عليها مرتجعات');

    const [[recCount]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM receipt_allocations ra
       JOIN customer_receipts cr ON cr.id = ra.receipt_id
       WHERE ra.invoice_id = ? AND cr.status <> 'cancelled'`,
      [id]
    );
    if (Number(recCount.count)) throw new Error('لا يمكن تعديل فاتورة عليها تحصيلات');

    const wasActive = existing.status === 'active';
    if (wasActive) {
      const [oldLines] = await db(conn).query('SELECT item_id, stock_qty FROM invoice_items WHERE invoice_id=?', [id]);
      for (const oldLine of oldLines) {
        await stockModel.applyMove(conn, {
          warehouseId: existing.warehouse_id,
          itemId: oldLine.item_id,
          direction: 'in',
          qty: oldLine.stock_qty,
          type: 'sale_cancel',
          refTable: 'invoices',
          refId: id,
        });
      }
      if (existing.payment_type === 'cash' && money.gt(existing.grand_total, '0')) {
        await treasuryModel.applyTransaction(conn, {
          toTreasuryId: existing.treasury_id,
          amount: existing.grand_total,
          type: 'sale_cancel',
          refTable: 'invoices',
          refId: id,
          description: `عكس تعديل فاتورة ${existing.invoice_no}`,
          createdBy: userId,
        });
      } else if (existing.payment_type === 'credit' && money.gt(existing.grand_total, '0')) {
        await customerModel.subtractBalance(existing.customer_id, existing.grand_total, conn);
      }
      const [entries] = await db(conn).query(
        `SELECT id FROM journal_entries
         WHERE source_type='invoice' AND source_id=? AND event_type='sale' AND status='posted'
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [id]
      );
      if (!entries.length) throw new Error('القيد الأصلي للفاتورة غير موجود');
      await accountingModel.reverseEntry(conn, entries[0].id, { createdBy: userId, reason: 'تعديل فاتورة مرحّلة داخل زيارة مفتوحة' });
    }

    const lockedCustomerId = Number(existing.customer_id);
    const prep = await prepareInvoice(conn, {
      repId,
      customerId: lockedCustomerId,
      visitId: resolvedVisitId,
      paymentType,
      itemIds,
      qtys,
      lock: true,
    });

    const {
      rep, today, lines, promo, bonusLines,
      discountTotal, allocation, subtotal, taxTotal, grandTotal, required, itemMap,
    } = prep;

    if (resolvedPaymentType === 'credit') {
      const [[creditState]] = await db(conn).query(
        'SELECT balance, credit_limit FROM customers WHERE id = ? FOR UPDATE',
        [lockedCustomerId]
      );
      const [[reserved]] = await db(conn).query(
        `SELECT COALESCE(SUM(grand_total), 0) AS amount FROM invoices
         WHERE customer_id = ? AND payment_type = 'credit' AND status = 'draft' AND id <> ?`,
        [lockedCustomerId, id]
      );
      if (creditState && creditState.credit_limit !== null) {
        const projected = money.add(money.add(creditState.balance || '0.0000', reserved.amount || '0.0000'), grandTotal);
        if (money.gt(projected, creditState.credit_limit)) {
          throw new Error(`الفواتير غير المرحلة تتجاوز حد ائتمان العميل. الحد ${money.round(creditState.credit_limit, 2)} والمستحق المتوقع ${money.round(projected, 2)}`);
        }
      }
    }

    const unitCostMap = await invoiceCostModel.unitCosts(conn, today, itemMap, required.keys());

    await db(conn).query(
      `UPDATE invoices
       SET treasury_id = ?, payment_type = ?,
           subtotal = ?, promotion_id = ?, discount_total = ?, tax_total = ?, grand_total = ?,
           paid_amount = ?, remaining_amount = ?, payment_status = ?
       WHERE id = ?`,
      [
        resolvedPaymentType === 'cash' ? rep.treasury_id : null,
        resolvedPaymentType,
        subtotal,
        promo ? promo.id : null,
        discountTotal,
        taxTotal,
        grandTotal,
        wasActive ? (resolvedPaymentType === 'cash' ? grandTotal : '0.0000') : '0.0000',
        wasActive ? (paymentType === 'cash' ? '0.0000' : grandTotal) : grandTotal,
        wasActive ? (paymentType === 'cash' ? 'paid' : 'unpaid') : 'unpaid',
        id,
      ]
    );

    await db(conn).query('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);

    let cogsTotal = '0.0000';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineDiscount = allocation[i];
      const unitCost = unitCostMap.get(line.itemId) || '0.0000';
      cogsTotal = money.add(cogsTotal, money.mulQty(unitCost, line.stockQty));
      await insertItem(
        {
          invoiceId: id,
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
      cogsTotal = money.add(cogsTotal, money.mulQty(unitCost, bonus.stockQty));
      await insertBonusItem(
        {
          invoiceId: id,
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

    if (wasActive) {
      const [customerRows] = await db(conn).query('SELECT id, name FROM customers WHERE id=?', [lockedCustomerId]);
      await invoicePostingModel.applyInventoryAndPayment(conn, {
        required,
        rep,
        paymentType,
        customerId: lockedCustomerId,
        grandTotal,
        invoiceId: Number(id),
        invoiceNo: existing.invoice_no,
        userId,
      });
      await invoicePostingModel.postSaleJournal(conn, {
        today,
        customer: customerRows[0],
        paymentType,
        rep,
        invoiceNo: existing.invoice_no,
        invoiceId: Number(id),
        userId,
        customerId: lockedCustomerId,
        subtotal,
        discountTotal,
        taxTotal,
        grandTotal,
        cogsTotal,
      });
    }

    // إعادة حساب مستحق فواتير الزيارة بعد تغيير قيمة الفاتورة (قد تكون مطبّقًا عليها رصيد مرتجع سابق).
    await recalculateVisitCreditInvoices(conn, {
      visitId: resolvedVisitId, customerId: lockedCustomerId, repId,
    });

    try {
      const auditModel = require('./auditModel');
      await auditModel.record(conn, {
        actorUserId: userId,
        action: wasActive ? 'invoice_posted_updated' : 'invoice_draft_updated',
        entityType: 'invoice',
        entityId: Number(id),
        before: { grandTotal: String(existing.grand_total), paymentType: existing.payment_type },
        after: { invoiceId: Number(id), grandTotal, paymentType },
      });
    } catch (_e) { /* لا يؤثر على المسار */ }

    await conn.commit();
    return {
      invoiceId: Number(id),
      invoiceNo: existing.invoice_no,
      visitId: resolvedVisitId,
      status: existing.status,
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

/** إلغاء فاتورة مسودة داخل زيارة مفتوحة دون حذفها فعلياً من قاعدة البيانات. */
async function cancelDraft({ id, repId, userId, reason }) {
  const cleanReason = String(reason || '').trim() || 'حذف الفاتورة من الزيارة';
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await db(conn).query(
      `SELECT id, invoice_no, status, visit_id, rep_id, customer_id
       FROM invoices WHERE id = ? FOR UPDATE`,
      [id]
    );
    const inv = rows[0];
    if (!inv) throw new Error('الفاتورة غير موجودة');
    if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) throw new Error('هذه الفاتورة ليست لك');
    if (inv.status === 'cancelled') {
      await conn.commit();
      return { cancelled: false, alreadyCancelled: true, id: Number(id), status: 'cancelled' };
    }
    if (inv.status !== 'draft') throw new Error('لا يمكن حذف فاتورة مرحّلة');

    if (inv.visit_id) {
      const visit = await visitModel.findForUpdate(inv.visit_id, conn);
      if (!visit || visit.status !== 'open') {
        throw new Error('لا يمكن حذف فاتورة لزيارة غير مفتوحة');
      }
    }

    const [[retCount]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM invoice_returns WHERE invoice_id = ? AND status <> 'cancelled'`,
      [id]
    );
    if (Number(retCount.count)) throw new Error('لا يمكن حذف فاتورة عليها مرتجعات');

    const [[recCount]] = await db(conn).query(
      `SELECT COUNT(*) AS count FROM receipt_allocations ra
       JOIN customer_receipts cr ON cr.id = ra.receipt_id
       WHERE ra.invoice_id = ? AND cr.status <> 'cancelled'`,
      [id]
    );
    if (Number(recCount.count)) throw new Error('لا يمكن حذف فاتورة عليها تحصيلات');

    await db(conn).query(
      `UPDATE invoices
       SET status = 'cancelled', cancelled_at = NOW(), cancelled_by = ?, cancellation_reason = ?
       WHERE id = ? AND status = 'draft'`,
      [userId, cleanReason.slice(0, 255), id]
    );

    if (inv.visit_id) {
      await recalculateVisitCreditInvoices(conn, {
        visitId: Number(inv.visit_id), customerId: inv.customer_id, repId: inv.rep_id,
      });
    }

    try {
      const auditModel = require('./auditModel');
      await auditModel.record(conn, {
        actorUserId: userId,
        action: 'invoice_draft_cancelled',
        entityType: 'invoice',
        entityId: Number(id),
        after: { invoiceId: Number(id), invoiceNo: inv.invoice_no, reason: cleanReason.slice(0, 255) },
      });
    } catch (_e) { /* لا يؤثر على المسار */ }

    await conn.commit();
    return { cancelled: true, id: Number(id), status: 'cancelled' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * إعادة حساب مستحق الفاتورة من مصدر واحد:
 * returned_amount = مجموع grand_total للمرتجعات غير الملغاة (draft/active)
 * remaining_amount = max(0, grand_total - returned_amount - paid_amount - credit_applied)
 * credit_applied = الجزء الزائد من مرتجعات الزيارة على فواتير سابقة والمُخصَّص لهذه الفاتورة
 * payment_status = paid عند صفر المتبقي، partial عند وجود مدفوع أو مرتجع أو رصيد مطبق، وإلا unpaid
 * @param {Object} conn - اتصال قاعدة البيانات (يُفضّل داخل نفس الـ transaction)
 * @param {number} invoiceId
 */
async function recalculateInvoiceBalance(conn, invoiceId) {
  const executor = db(conn);
  const [[invoice]] = await executor.query(
    `SELECT id, visit_id, customer_id, rep_id, payment_type, grand_total, paid_amount, status
     FROM invoices WHERE id = ? FOR UPDATE`,
    [invoiceId]
  );
  if (!invoice) return null;

  const [[sum]] = await executor.query(
    `SELECT COALESCE(SUM(grand_total), 0) AS returned_amount
     FROM invoice_returns
     WHERE invoice_id = ? AND status IN ('draft','active')`,
    [invoiceId]
  );

  const returned = money.round(sum.returned_amount || '0.0000', 4);
  const grand = money.round(invoice.grand_total || '0.0000', 4);
  const paid = money.round(invoice.paid_amount || '0.0000', 4);

  let creditApplied = '0.0000';
  if (invoice.visit_id && invoice.payment_type === 'credit'
    && ['draft', 'active'].includes(invoice.status)) {
    const plan = await buildPreviousReturnCreditPlan(conn, {
      visitId: Number(invoice.visit_id),
      customerId: Number(invoice.customer_id),
      repId: Number(invoice.rep_id),
    });
    creditApplied = plan.targetApplied.get(Number(invoiceId)) || '0.0000';
  }

  const rawRemaining = money.sub(
    money.sub(money.sub(grand, returned), paid),
    creditApplied
  );
  const remaining = money.gt(rawRemaining, 0) ? rawRemaining : '0.0000';
  const hasActivity = money.gt(paid, 0) || money.gt(returned, 0) || money.gt(creditApplied, 0);
  const paymentStatus = money.isZero(remaining) ? 'paid' : (hasActivity ? 'partial' : 'unpaid');

  await executor.query(
    'UPDATE invoices SET returned_amount=?, remaining_amount=?, payment_status=? WHERE id=?',
    [returned, remaining, paymentStatus, invoice.id]
  );

  return {
    invoiceId: Number(invoice.id),
    grandTotal: grand,
    paidAmount: paid,
    returnedAmount: returned,
    creditApplied,
    remainingAmount: remaining,
    paymentStatus,
  };
}

/** فواتير العميل التي عليها مديونية (آجل ولها remaining_amount > 0)
 *  تعتمد على القيم المخزنة المحدّثة مركزيًا عبر recalculateInvoiceBalance.
 * @param {Object} params
 * @param {number} params.repId - معرف المندوب
 * @param {number} params.customerId - معرف العميل
 * @param {number} [params.visitId] - معرف الزيارة (اختياري) لتضمين مسودات الزيارة
 * @param {Object} [params.conn] - اتصال قاعدة البيانات (اختياري)
 */
async function getCustomerInvoicesWithBalance({ repId, customerId, visitId = null, conn = null }) {
  const useConn = conn || db();
  const [invoices] = await useConn.query(
    `SELECT i.id, i.invoice_no, i.invoice_date, i.grand_total, i.returned_amount,
            i.paid_amount, i.remaining_amount, i.payment_status
     FROM invoices i
     WHERE i.rep_id = ?
       AND i.customer_id = ?
       AND i.payment_type = 'credit'
       AND i.remaining_amount > 0
       AND (
         i.status = 'active'
         OR (i.status = 'draft' AND i.visit_id = ?)
       )
     ORDER BY i.invoice_date DESC, i.id DESC`,
    [repId, customerId, visitId || 0]
  );
  return invoices;
}

/**
 * خطة توزيع مرتجعات الزيارة الحالية على الفواتير السابقة (فواتير زيارة سابقة أو بدون زيارة):
 * - أولًا: يُخصم من متبقي الفاتورة الأصلية (مرتجع مباشر على الفاتورة القديمة).
 * - ثانيًا: الجزء الزائد يُخصم من فواتير الآجل الخاصة بالزيارة الحالية بالترتيب.
 * - ثالثًا: أي زيادة متبقية تظل رصيدًا دائنًا للعميل (2104).
 * تُحسب الخطة من حالة الفواتير والمرتجعات الحالية، لذا تختفي تلقائيًا عند إلغاء/تعديل المرتجع.
 * @param {Object} conn
 * @param {Object} params
 * @param {number} params.visitId
 * @param {number} params.customerId
 * @param {number} params.repId
 */
async function buildPreviousReturnCreditPlan(conn, { visitId, customerId, repId }) {
  const targetApplied = new Map();
  const byReturn = new Map();
  if (!visitId || !customerId || !repId) return { targetApplied, byReturn };

  const [returns] = await db(conn).query(
    `SELECT ir.id, ir.invoice_id, ir.grand_total,
            inv.grand_total AS invoice_grand_total,
            inv.paid_amount AS invoice_paid_amount
     FROM invoice_returns ir
     JOIN invoices inv ON inv.id = ir.invoice_id
     WHERE ir.visit_id = ? AND ir.status IN ('draft','active')
       AND ir.customer_id = ? AND ir.rep_id = ?
       AND inv.payment_type = 'credit'
       AND (inv.visit_id IS NULL OR inv.visit_id <> ?)
     ORDER BY ir.id`,
    [Number(visitId), Number(customerId), Number(repId), Number(visitId)]
  );
  if (!returns.length) return { targetApplied, byReturn };

  const originalIds = [...new Set(returns.map((row) => Number(row.invoice_id)))];
  const [priorRows] = await db(conn).query(
    `SELECT invoice_id, COALESCE(SUM(grand_total), 0) AS returned_amount
     FROM invoice_returns
     WHERE invoice_id IN (?) AND status IN ('draft','active')
       AND (visit_id IS NULL OR visit_id <> ?)
     GROUP BY invoice_id`,
    [originalIds, Number(visitId)]
  );
  const priorReturned = new Map(priorRows.map((row) => [
    Number(row.invoice_id), money.round(row.returned_amount || '0.0000', 4),
  ]));

  const originalCapacity = new Map();
  for (const row of returns) {
    const invoiceId = Number(row.invoice_id);
    if (originalCapacity.has(invoiceId)) continue;
    const grand = money.round(row.invoice_grand_total || '0.0000', 4);
    const paid = money.round(row.invoice_paid_amount || '0.0000', 4);
    const prior = priorReturned.get(invoiceId) || '0.0000';
    const raw = money.sub(money.sub(grand, paid), prior);
    originalCapacity.set(invoiceId, money.gt(raw, 0) ? raw : '0.0000');
  }

  const [targets] = await db(conn).query(
    `SELECT inv.id, inv.grand_total, inv.paid_amount,
            COALESCE((
              SELECT SUM(tir.grand_total) FROM invoice_returns tir
              WHERE tir.invoice_id = inv.id AND tir.status IN ('draft','active')
            ), 0) AS returned_amount
     FROM invoices inv
     WHERE inv.visit_id = ? AND inv.customer_id = ? AND inv.rep_id = ?
       AND inv.payment_type = 'credit' AND inv.status IN ('draft','active')
     ORDER BY inv.invoice_date, inv.id`,
    [Number(visitId), Number(customerId), Number(repId)]
  );
  const targetOrder = [];
  const targetCapacity = new Map();
  for (const row of targets) {
    const invoiceId = Number(row.id);
    const grand = money.round(row.grand_total || '0.0000', 4);
    const paid = money.round(row.paid_amount || '0.0000', 4);
    const returned = money.round(row.returned_amount || '0.0000', 4);
    const raw = money.sub(money.sub(grand, returned), paid);
    targetOrder.push(invoiceId);
    targetCapacity.set(invoiceId, money.gt(raw, 0) ? raw : '0.0000');
  }

  for (const row of returns) {
    const returnId = Number(row.id);
    const originalId = Number(row.invoice_id);
    let remaining = money.round(row.grand_total || '0.0000', 4);

    let originalCap = originalCapacity.get(originalId) || '0.0000';
    const receivableCredit = money.gt(remaining, 0) && money.gt(originalCap, 0)
      ? (money.gte(originalCap, remaining) ? remaining : originalCap)
      : '0.0000';
    originalCapacity.set(originalId, money.sub(originalCap, receivableCredit));
    remaining = money.sub(remaining, receivableCredit);

    let appliedCredit = '0.0000';
    for (const targetId of targetOrder) {
      if (!money.gt(remaining, 0)) break;
      const capacity = targetCapacity.get(targetId) || '0.0000';
      if (!money.gt(capacity, 0)) continue;
      const applied = money.gte(capacity, remaining) ? remaining : capacity;
      targetCapacity.set(targetId, money.sub(capacity, applied));
      targetApplied.set(targetId, money.add(targetApplied.get(targetId) || '0.0000', applied));
      appliedCredit = money.add(appliedCredit, applied);
      remaining = money.sub(remaining, applied);
    }

    byReturn.set(returnId, {
      returnAmount: money.round(row.grand_total || '0.0000', 4),
      receivableCredit,
      appliedCredit,
      advanceCredit: remaining,
    });
  }

  return { targetApplied, byReturn };
}

/** إعادة حساب كل فواتير الآجل (مسودة/مرحلة) في الزيارة بعد أي تغيير في المرتجعات أو التحصيلات. */
async function recalculateVisitCreditInvoices(conn, { visitId, customerId, repId }) {
  if (!visitId || !customerId || !repId) return [];
  const [rows] = await db(conn).query(
    `SELECT id FROM invoices
     WHERE visit_id = ? AND customer_id = ? AND rep_id = ?
       AND payment_type = 'credit' AND status IN ('draft','active')
     ORDER BY invoice_date, id`,
    [Number(visitId), Number(customerId), Number(repId)]
  );
  const results = [];
  for (const row of rows) {
    const result = await recalculateInvoiceBalance(conn, Number(row.id));
    if (result) results.push(result);
  }
  return results;
}

async function findReceiptForRep({ id, repId, conn }) {
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.rep_id, inv.customer_id, inv.visit_id, inv.invoice_date,
            inv.payment_type, inv.status, inv.subtotal, inv.discount_total, inv.tax_total,
            inv.grand_total, inv.paid_amount, inv.returned_amount, inv.remaining_amount,
            c.name AS customer_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     WHERE inv.id = ?`,
    [id]
  );
  const inv = rows[0];
  if (!inv) {
    const err = new Error('الفاتورة غير موجودة');
    err.status = 404; err.isOperational = true;
    throw err;
  }
  if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
    const err = new Error('هذه الفاتورة ليست لك');
    err.status = 403; err.isOperational = true;
    throw err;
  }
  const [items] = await db(conn).query(
    `SELECT ii.id, ii.item_id, i.name, ii.qty, ii.unit_price, ii.line_total, ii.is_bonus
     FROM invoice_items ii
     JOIN items i ON i.id = ii.item_id
     WHERE ii.invoice_id = ?
     ORDER BY ii.id`,
    [id]
  );
  return {
    id: Number(inv.id),
    invoice_no: inv.invoice_no,
    customer_id: Number(inv.customer_id),
    customer_name: inv.customer_name,
    visit_id: inv.visit_id ? Number(inv.visit_id) : null,
    invoice_date: String(inv.invoice_date).slice(0, 10),
    payment_type: inv.payment_type,
    status: inv.status,
    subtotal: String(inv.subtotal),
    discount_total: String(inv.discount_total),
    tax_total: String(inv.tax_total),
    grand_total: String(inv.grand_total),
    paid_amount: String(inv.paid_amount),
    returned_amount: String(inv.returned_amount),
    remaining_amount: String(inv.remaining_amount),
    items: items.map((item) => ({
      id: Number(item.id),
      item_id: Number(item.item_id),
      name: item.name,
      qty: String(item.qty),
      unit_price: String(item.unit_price),
      line_total: String(item.line_total),
      is_bonus: Number(item.is_bonus),
    })),
  };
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
  modifyInvoiceLine,
  cancelInvoiceLine,
  findDraftForEdit,
  findReceiptForRep,
  updateDraft,
  cancelDraft,
  recalculateInvoiceBalance,
  recalculateVisitCreditInvoices,
  getCustomerInvoicesWithBalance,
  buildPreviousReturnCreditPlan,
};
