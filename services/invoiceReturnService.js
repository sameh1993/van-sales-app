/**
 * خدمة مرتجع العميل (invoice_returns).
 *
 * - المرتجع مربوط بالفاتورة الأصلية وبالزيارة اللي حصل فيها.
 * - سعر الوحدة بيتحسب من صافي سطر الفاتورة الأصلي (بعد خصم الفاتورة)،
 *   مش من أي سعر جاي من الفورم.
 * - البضاعة بترجع لمخزن المندوب، والقيمة بتتخصم من رصيد العميل (آجل)
 *   أو بتترد كاش من خزنة المندوب.
 * - كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const money = require('./money');
const stock = require('./stockService');
const treasury = require('./treasuryService');
const { nextNumber } = require('./numbering');
const invoiceModel = require('../models/invoiceModel');
const invoiceReturnModel = require('../models/invoiceReturnModel');
const customerModel = require('../models/customerModel');
const visitModel = require('../models/visitModel');
const visitService = require('./visitService');

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** يجمع كميات نفس سطر الفاتورة لو اتكرر في الفورم */
function mergeLines(invoiceItemIds, qtys) {
  const ids = toArray(invoiceItemIds);
  const quantities = toArray(qtys);
  const merged = new Map();

  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const qty = money.round(quantities[i] || '0', 2);
    if (money.lte(qty, '0')) continue;
    const key = String(ids[i]);
    merged.set(key, money.add(merged.get(key) || '0.0000', qty));
  }
  return merged;
}

async function create({ repId, userId, invoiceId, visitId, itemIds, qtys, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const invoice = await invoiceModel.findForReturn(invoiceId, conn);
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    if (invoice.rep_id !== Number(repId)) throw new Error('ليس لديك صلاحية على هذه الفاتورة');
    if (invoice.status !== 'active') throw new Error('الفاتورة ملغاة');
    if (!invoice.rep_warehouse_id) throw new Error('مخزن المندوب غير موجود');

    const merged = mergeLines(itemIds, qtys);
    if (merged.size === 0) throw new Error('أضف كمية لسطر واحد على الأقل');

    const invoiceItems = await invoiceModel.itemsWithReturned(invoice.id, conn);
    const byId = new Map(invoiceItems.map((item) => [String(item.id), item]));

    let grandTotal = '0.0000';
    const lines = [];

    for (const [key, qty] of merged.entries()) {
      const item = byId.get(key);
      if (!item) throw new Error('سطر الفاتورة غير موجود');

      const remaining = money.sub(item.qty, item.returned_qty);
      if (money.gt(qty, remaining)) {
        throw new Error(
          `الكمية المرتجعة أكبر من المتاح للصنف "${item.name}". المتاح ${remaining} والمطلوب ${qty}`
        );
      }

      // صافي سعر الوحدة بعد خصم الفاتورة (Snapshot وقت البيع)
      const netUnitPrice = money.div(item.line_total, item.qty);
      const lineTotal = money.round(money.mulQty(netUnitPrice, qty), 4);
      grandTotal = money.add(grandTotal, lineTotal);

      lines.push({
        invoiceItemId: item.id,
        itemId: item.item_id,
        qty,
        unitPrice: money.round(netUnitPrice, 4),
        lineTotal,
      });
    }
    grandTotal = money.round(grandTotal, 4);

    // الزيارة: لو اتبعتت نتأكد منها، وإلا نستخدم المفتوحة لنفس العميل/اليوم
    let resolvedVisitId;
    if (visitId) {
      const visit = await visitModel.findForUpdate(visitId, conn);
      if (!visit) throw new Error('الزيارة غير موجودة');
      if (visit.rep_id !== Number(repId)) throw new Error('ليس لديك صلاحية على هذه الزيارة');
      if (visit.customer_id !== invoice.customer_id) throw new Error('الزيارة مش لنفس العميل');
      if (visit.status !== 'open') throw new Error('الزيارة مقفولة، اختار زيارة مفتوحة');
      resolvedVisitId = visit.id;
    } else {
      const ensured = await visitService.ensureOpenVisit(conn, {
        repId: invoice.rep_id,
        customerId: invoice.customer_id,
        visitDate: null,
        userId,
      });
      resolvedVisitId = ensured.id;
    }

    const refundType = invoice.payment_type;
    const returnNo = await nextNumber(conn, 'RET');
    const returnDate = await visitModel.currentDate(conn);

    const returnId = await invoiceReturnModel.insert(
      {
        returnNo,
        invoiceId: invoice.id,
        visitId: resolvedVisitId,
        repId: invoice.rep_id,
        customerId: invoice.customer_id,
        returnDate,
        refundType,
        treasuryId: refundType === 'cash' ? invoice.rep_treasury_id : null,
        grandTotal,
        notes,
        userId,
      },
      conn
    );

    for (const line of lines) {
      await invoiceReturnModel.insertItem(
        {
          returnId,
          invoiceItemId: line.invoiceItemId,
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.unitPrice,
          lineTotal: line.lineTotal,
        },
        conn
      );

      // البضاعة ترجع لمخزن المندوب
      await stock.addIn(conn, {
        warehouseId: invoice.rep_warehouse_id,
        itemId: line.itemId,
        qty: line.qty,
        type: 'sale_return',
        refTable: 'invoice_returns',
        refId: returnId,
      });
    }

    // القيمة: آجل → خصم من رصيد العميل، كاش → رد من خزنة المندوب
    if (!money.isZero(grandTotal)) {
      if (refundType === 'credit') {
        await customerModel.subtractBalance(invoice.customer_id, grandTotal, conn);
      } else {
        if (!invoice.rep_treasury_id) throw new Error('خزنة المندوب غير موجودة');
        await treasury.applyTransaction(conn, {
          fromTreasuryId: invoice.rep_treasury_id,
          amount: grandTotal,
          type: 'sale_return_cash',
          refTable: 'invoice_returns',
          refId: returnId,
          description: `مرتجع كاش ${returnNo}`,
          createdBy: userId,
        });
      }
    }

    await conn.commit();
    return { returnNo, returnId, grandTotal };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** بيانات شاشة المرتجع: فواتير المندوب + سطور الفاتورة المختارة */
async function formData(repId, { invoiceId = null, visitId = null } = {}) {
  const [invoices, openVisits] = await Promise.all([
    invoiceModel.listActiveForRep(repId),
    visitModel.list({ repId, status: 'open' }),
  ]);

  let invoice = null;
  let items = [];

  if (invoiceId) {
    invoice = await invoiceModel.findForReturn(invoiceId, null, false);
    if (invoice && invoice.rep_id === Number(repId) && invoice.status === 'active') {
      items = await invoiceModel.itemsWithReturned(invoice.id);
    } else {
      invoice = null;
    }
  }

  const selectedVisitId = visitId
    ? Number(visitId)
    : (invoice && invoice.visit_id
      && openVisits.some((v) => Number(v.id) === Number(invoice.visit_id))
      ? Number(invoice.visit_id)
      : null);

  return { invoices, openVisits, invoice, items, selectedVisitId };
}

async function detail(id) {
  const doc = await invoiceReturnModel.findDetail(id);
  if (!doc) return null;
  const items = await invoiceReturnModel.items(id);
  return { doc, items };
}

module.exports = { create, formData, detail, mergeLines };
