/**
 * مرتجع العميل (إشعار مرتجع بيع مربوط بالفاتورة الأصلية والزيارة).
 */
const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');
const invoiceModel = require('./invoiceModel');
const visitModel = require('./visitModel');
const customerModel = require('./customerModel');
const stockModel = require('./stockModel');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');
const documentSequenceModel = require('./documentSequenceModel');
const dayCloseModel = require('./dayCloseModel');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LIST_SQL = `SELECT ir.*, inv.invoice_no AS invoice_no, inv.invoice_date AS invoice_date, inv.grand_total AS invoice_grand_total, inv.returned_amount AS invoice_returned_amount, inv.remaining_amount AS invoice_remaining_amount, inv.payment_status AS invoice_payment_status,
    c.name AS customer_name,
    u.name AS rep_name, v.visit_no, v.visit_date
  FROM invoice_returns ir
  JOIN invoices inv ON inv.id = ir.invoice_id
  JOIN customers c ON c.id = ir.customer_id
  JOIN reps r ON r.id = ir.rep_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN visits v ON v.id = ir.visit_id
  `; // 1.12.5: جلب visit_date لعرضه مع كود الزيارة في شاشات المرتجع

async function list({ repId = null, repIds = null } = {}, conn) {
  if (repId) {
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE ir.rep_id = ? ORDER BY ir.id DESC`, [repId]
    );
    return rows;
  }
  if (Array.isArray(repIds)) {
    if (!repIds.length) return [];
    const [rows] = await db(conn).query(
      `${LIST_SQL} WHERE ir.rep_id IN (?) ORDER BY ir.id DESC`, [repIds]
    );
    return rows;
  }
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY ir.id DESC`);
  return rows;
}

/** جلب المرتاجعات حسب نطاق الصلاحية (FR-012): repIds=null = الكل (all)، repIds=mصفوفة = نطاق team/own */
async function listByScope(repIds, conn) {
  return list({ repIds }, conn);
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE ir.id = ?`, [id]);
  return rows[0] || null;
}

/** قفل صف المرتجع للتعديل أو الإلغاء داخل معاملة */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM invoice_returns WHERE id = ? FOR UPDATE',
    [id]
  );
  return rows[0] || null;
}

async function items(returnId, conn) {
  const [rows] = await db(conn).query(
    `SELECT iri.*, i.name, i.unit
     FROM invoice_return_items iri
     JOIN items i ON i.id = iri.item_id
     WHERE iri.invoice_return_id = ?
     ORDER BY iri.id`,
    [returnId]
  );
  return rows;
}

async function insert(returnDoc, conn) {
  const {
    returnNo, invoiceId, visitId, repId, customerId, returnDate,
    refundType, treasuryId, grandTotal, taxTotal = '0.0000', status = 'draft',
    notes, userId, clientUuid,
  } = returnDoc;

  const [result] = await db(conn).query(
    `INSERT INTO invoice_returns
       (return_no, invoice_id, visit_id, rep_id, customer_id, return_date,
        refund_type, treasury_id, grand_total, tax_total, status, client_uuid, notes, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      returnNo, invoiceId, visitId || null, repId, customerId, returnDate,
      refundType, treasuryId || null, grandTotal, taxTotal, status, clientUuid || null, notes || null, userId || null,
    ]
  );
  return result.insertId;
}

async function insertItem(item, conn) {
  const { returnId, invoiceItemId, itemId, qty, stockQty = qty, unitPrice, lineTotal, taxRate = '0.0000', taxTotal = '0.0000' } = item;
  // منع تكرار سطر الفاتورة داخل نفس المرتجع ( FR-004 )
  const [existing] = await db(conn).query(
    'SELECT id FROM invoice_return_items WHERE invoice_return_id=? AND invoice_item_id=?',
    [returnId, invoiceItemId]
  );
  if (existing.length) {
    throw new Error('هذا الصنف مضاف بالفعل في هذا المرتجع');
  }
  await db(conn).query(
    `INSERT INTO invoice_return_items
       (invoice_return_id, invoice_item_id, item_id, qty, unit_price, stock_qty, line_total, tax_rate, tax_total)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [returnId, invoiceItemId, itemId, qty, unitPrice, stockQty, lineTotal, taxRate, taxTotal]
  );
}

/** قراءة سطور المرتجع من الطلب: تجاهل الكميات الصفرية، رفض التكرار، واشتراط سطر موجب واحد. */
function parseReturnLines(itemIds, qtys) {
  const toArray = (value) => Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  const lines = new Map();
  const ids = toArray(itemIds);
  const quantities = toArray(qtys);
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const qty = money.round(quantities[i] || '0', 2);
    if (!money.gt(qty, 0)) continue;
    const key = String(Number(ids[i]));
    if (lines.has(key)) throw new Error('لا يمكن تكرار نفس صنف الفاتورة في نفس المرتجع');
    lines.set(key, qty);
  }
  if (!lines.size) throw new Error('يجب إدخال كمية لسطر واحد على الأقل');
  return lines;
}

module.exports = {
  list,
  findDetail,
  items,
  insert,
  insertItem,
  async findByClientUuid(clientUuid, conn) {
    if (!clientUuid) return null;
    const [rows] = await db(conn).query(
      'SELECT id, return_no, rep_id, customer_id, visit_id, grand_total, status FROM invoice_returns WHERE client_uuid=?',
      [clientUuid]
    );
    return rows[0] || null;
  },

  /** إنشاء مسودة مرتجع مرتبطة بزيارة؛ لا يحدث مخزونًا أو رصيدًا أو قيدًا. */
  async createDraft({ repId, userId, invoiceId, visitId, itemIds, qtys, notes, clientUuid }) {
    if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب المرتجع غير صالح');
    const merged = parseReturnLines(itemIds, qtys);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const replay = await module.exports.findByClientUuid(clientUuid, conn);
      if (replay) {
        if (Number(replay.rep_id) !== Number(repId)) throw new Error('مفتاح الطلب مستخدم لمرتجع آخر');
        await conn.commit();
        return {
          returnId: Number(replay.id), returnNo: replay.return_no,
          grandTotal: String(replay.grand_total), status: replay.status, replay: true,
        };
      }

      const invoice = await invoiceModel.findForReturn(invoiceId, conn);
      if (!invoice) throw new Error('الفاتورة غير موجودة');
      if (Number(invoice.rep_id) !== Number(repId)) throw new Error('ليس لديك صلاحية على هذه الفاتورة');
      if (!['active', 'draft'].includes(invoice.status)) throw new Error('الفاتورة ملغاة');

      // مسودة الفاتورة تُرحّل مع زيارتها، لذا يجب أن يكون المرتجع في نفس الزيارة.
      let resolvedVisitId = Number(visitId || invoice.visit_id || 0);
      if (invoice.status === 'draft' && Number(invoice.visit_id) !== resolvedVisitId) {
        throw new Error('لا يمكن ربط مرتجع بمسودة فاتورة في زيارة أخرى');
      }
      if (!invoice.rep_warehouse_id) throw new Error('مخزن المندوب غير موجود');

      if (!resolvedVisitId) {
        const opened = await visitModel.ensureOpenVisit(conn, {
          repId: invoice.rep_id, customerId: invoice.customer_id, userId,
        });
        resolvedVisitId = Number(opened.id);
      }
      const visit = await visitModel.findForUpdate(resolvedVisitId, conn);
      if (!visit || Number(visit.rep_id) !== Number(repId)
        || Number(visit.customer_id) !== Number(invoice.customer_id) || visit.status !== 'open') {
        throw new Error('الزيارة غير مفتوحة أو لا تخص هذا العميل والمندوب');
      }
      await dayCloseModel.assertDayOpen({ repId: invoice.rep_id, conn });

      const invoiceItems = await invoiceModel.itemsWithReturned(invoice.id, conn);
      const byId = new Map(invoiceItems.map((item) => [String(item.id), item]));
      let grandNet = '0.0000';
      let taxTotal = '0.0000';
      const lines = [];
      for (const [key, qty] of merged.entries()) {
        const item = byId.get(key);
        if (!item) throw new Error('سطر الفاتورة غير موجود');
        const remaining = money.sub(item.qty, item.returned_qty);
        if (money.gt(qty, remaining)) {
          throw new Error(`الكمية المرتجعة أكبر من المتاح للصنف "${item.name}"، المتاح ${remaining}`);
        }
        const netUnitPrice = money.div(item.line_total, item.qty);
        const lineTotal = money.round(money.mulQty(netUnitPrice, qty), 4);
        const lineTax = money.round(money.mulQty(money.div(item.tax_total || '0.0000', item.qty), qty), 4);
        const unitsPerSale = String(item.units_per_sale || '1.0000');
        grandNet = money.add(grandNet, lineTotal);
        taxTotal = money.add(taxTotal, lineTax);
        lines.push({
          invoiceItemId: item.id, itemId: item.item_id, qty,
          stockQty: money.mul(qty, unitsPerSale),
          unitPrice: money.round(netUnitPrice, 4), lineTotal,
          taxRate: item.tax_rate || '0.0000', taxTotal: lineTax,
        });
      }
      const grandTotal = money.round(money.add(grandNet, taxTotal), 4);
      const returnNo = await documentSequenceModel.nextNumber(conn, 'RET');
      const returnDate = await visitModel.currentDate(conn);
      const refundType = invoice.payment_type;
      const returnId = await module.exports.insert({
        returnNo, invoiceId: invoice.id, visitId: resolvedVisitId,
        repId: invoice.rep_id, customerId: invoice.customer_id, returnDate,
        refundType, treasuryId: refundType === 'cash' ? invoice.rep_treasury_id : null,
        grandTotal, taxTotal, notes, userId, clientUuid,
      }, conn);
      for (const line of lines) {
        await module.exports.insertItem({ returnId, ...line }, conn);
      }
      await invoiceModel.recalculateInvoiceBalance(conn, invoice.id);
      await invoiceModel.recalculateVisitCreditInvoices(conn, {
        visitId: resolvedVisitId, customerId: invoice.customer_id, repId: invoice.rep_id,
      });
      await conn.commit();
      return { returnNo, returnId, grandTotal, status: 'draft' };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** تعديل مرتجع مسودة أو مرحَّل داخل زيارة مفتوحة؛ المرحَّل يُعكس ثم يُعاد تسجيله في معاملة واحدة. */
  async updateInVisit({ visitId, returnId, repId, userId, itemIds, qtys, notes }) {
    const merged = parseReturnLines(itemIds, qtys);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [[ret]] = await db(conn).query(
        `SELECT id, return_no, invoice_id, visit_id, rep_id, customer_id, refund_type,
                treasury_id, grand_total, tax_total, status, notes, return_date
         FROM invoice_returns WHERE id = ? AND visit_id = ? FOR UPDATE`,
        [returnId, visitId]
      );
      if (!ret) throw new Error('المرتجع غير موجود في هذه الزيارة');
      if (repId !== undefined && Number(ret.rep_id) !== Number(repId)) throw new Error('هذا المرتجع ليس لك');
      if (ret.status === 'cancelled') throw new Error('لا يمكن تعديل مرتجع ملغى');
      await dayCloseModel.assertDayOpen({ repId: ret.rep_id, date: ret.return_date, conn });

      const visit = await visitModel.findForUpdate(visitId, conn);
      if (!visit || visit.status !== 'open') {
        throw new Error('الزيارة مقفلة ولا يمكن تعديل المرتجع');
      }

      const invoice = await invoiceModel.findForReturn(ret.invoice_id, conn, true);
      if (!invoice || invoice.status === 'cancelled') throw new Error('الفاتورة الأصلية غير صالحة');

      const wasActive = ret.status === 'active';
      if (wasActive) {
        const [oldLines] = await db(conn).query(
          'SELECT item_id, stock_qty FROM invoice_return_items WHERE invoice_return_id = ?',
          [returnId]
        );
        for (const oldLine of oldLines) {
          await stockModel.applyMove(conn, {
            warehouseId: invoice.rep_warehouse_id,
            itemId: oldLine.item_id,
            direction: 'out',
            qty: oldLine.stock_qty,
            type: 'sale_return_cancel',
            refTable: 'invoice_returns',
            refId: Number(returnId),
          });
        }
        if (ret.refund_type === 'credit') {
          if (money.gt(ret.grand_total, 0)) await customerModel.addBalance(ret.customer_id, ret.grand_total, conn);
        } else if (ret.refund_type === 'cash' && money.gt(ret.grand_total, 0)) {
          await treasuryModel.applyTransaction(conn, {
            toTreasuryId: ret.treasury_id,
            amount: ret.grand_total,
            type: 'sale_return_cancel',
            refTable: 'invoice_returns',
            refId: Number(returnId),
            description: `عكس تعديل مرتجع ${ret.return_no}`,
            createdBy: userId,
          });
        }
        const [entries] = await db(conn).query(
          `SELECT id FROM journal_entries
           WHERE source_type='invoice_return' AND source_id=? AND status='posted'
             AND event_type LIKE 'return%'
           ORDER BY id DESC LIMIT 1 FOR UPDATE`,
          [returnId]
        );
        if (entries.length) {
          await accountingModel.reverseEntry(conn, entries[0].id, { createdBy: userId, reason: 'تعديل مرتجع داخل زيارة مفتوحة' });
        }
      }

      const [invLines] = await db(conn).query(
        `SELECT ii.id, ii.item_id, ii.qty, ii.units_per_sale, ii.line_total, ii.tax_rate, ii.tax_total, i.name,
                COALESCE((SELECT SUM(iri.qty) FROM invoice_return_items iri
                  JOIN invoice_returns ir ON ir.id = iri.invoice_return_id
                  WHERE iri.invoice_item_id = ii.id AND ir.status IN ('active','draft') AND ir.id <> ?), 0) AS returned_qty
         FROM invoice_items ii JOIN items i ON i.id = ii.item_id
         WHERE ii.invoice_id = ? FOR UPDATE`,
        [returnId, ret.invoice_id]
      );
      const lineMap = new Map(invLines.map((l) => [String(l.id), l]));

      let grandNet = '0.0000';
      let taxTotal = '0.0000';
      const lines = [];
      for (const [invoiceItemId, qty] of merged.entries()) {
        const line = lineMap.get(String(invoiceItemId));
        if (!line) throw new Error('سطر الفاتورة غير موجود');
        const remaining = money.sub(line.qty, line.returned_qty);
        if (money.gt(qty, remaining)) throw new Error(`الكمية المرتجعة أكبر من المتاح للصنف "${line.name}"، المتاح ${remaining}`);
        const unitNet = money.gt(line.qty, 0) ? money.div(line.line_total, line.qty) : '0.0000';
        const lineNet = money.round(money.mulQty(unitNet, qty), 4);
        const lineTax = money.gt(line.qty, 0)
          ? money.round(money.mulQty(money.div(line.tax_total || '0.0000', line.qty), qty), 4)
          : '0.0000';
        const stockQty = money.mulQty(qty, line.units_per_sale || '1.0000');
        grandNet = money.add(grandNet, lineNet);
        taxTotal = money.add(taxTotal, lineTax);
        lines.push({
          invoiceItemId: Number(invoiceItemId),
          itemId: Number(line.item_id),
          qty,
          stockQty,
          unitPrice: money.round(unitNet, 4),
          lineTotal: lineNet,
          taxRate: line.tax_rate || '0.0000',
          taxTotal: lineTax,
        });
      }
      const grandTotal = money.round(money.add(grandNet, taxTotal), 4);

      await db(conn).query(
        `UPDATE invoice_returns SET grand_total = ?, tax_total = ?, notes = ?, status = 'draft' WHERE id = ?`,
        [grandTotal, taxTotal, notes || null, returnId]
      );
      await db(conn).query('DELETE FROM invoice_return_items WHERE invoice_return_id = ?', [returnId]);
      for (const line of lines) {
        await module.exports.insertItem({ returnId: Number(returnId), ...line }, conn);
      }

      if (wasActive) {
        await module.exports.postDraftsForVisit(conn, { id: Number(visitId), rep_id: ret.rep_id, customer_id: ret.customer_id }, userId);
      }
      await invoiceModel.recalculateInvoiceBalance(conn, ret.invoice_id);
      await invoiceModel.recalculateVisitCreditInvoices(conn, {
        visitId: Number(visitId), customerId: ret.customer_id, repId: ret.rep_id,
      });

      try {
        const auditModel = require('./auditModel');
        await auditModel.record(conn, {
          actorUserId: userId,
          action: 'invoice_return_updated',
          entityType: 'invoice_return',
          entityId: Number(returnId),
          before: { grandTotal: String(ret.grand_total), notes: ret.notes || null },
          after: { grandTotal, notes: notes || null, visitId: Number(visitId) },
        });
      } catch (_e) { /* لا يؤثر على المسار */ }

      await conn.commit();
      return { returnId: Number(returnId), returnNo: ret.return_no, grandTotal, status: ret.status };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** ترحيل مرتجعات المسودة بعد الفواتير وقبل إنهاء معاملة إقفال الزيارة. */
  async postDraftsForVisit(conn, visit, userId) {
    const [returns] = await db(conn).query(
      `SELECT ir.id,ir.return_no,ir.invoice_id,ir.rep_id,ir.customer_id,ir.refund_type,
              ir.treasury_id,ir.grand_total,ir.tax_total,ir.return_date
      FROM invoice_returns ir WHERE ir.visit_id=? AND ir.status='draft' ORDER BY ir.id FOR UPDATE`,
      [visit.id]
    );
    const creditPlan = await invoiceModel.buildPreviousReturnCreditPlan(conn, {
      visitId: Number(visit.id), customerId: Number(visit.customer_id), repId: Number(visit.rep_id),
    });
    for (const ret of returns) {
      if (Number(ret.rep_id) !== Number(visit.rep_id) || Number(ret.customer_id) !== Number(visit.customer_id)) {
        throw new Error('المرتجع لا يطابق المندوب والعميل المسجلين في الزيارة');
      }
      const [lines] = await db(conn).query(
        `SELECT iri.item_id,iri.stock_qty,ii.unit_cost
         FROM invoice_return_items iri JOIN invoice_items ii ON ii.id=iri.invoice_item_id
         WHERE iri.invoice_return_id=? ORDER BY iri.id`, [ret.id]
      );
      const invoice = await invoiceModel.findForReturn(ret.invoice_id, conn, true);
      if (!invoice || invoice.status !== 'active') throw new Error('الفاتورة الأصلية غير مرحلة عند إقفال الزيارة');
      let cogsReturn = '0.0000';
      for (const line of lines) {
        await stockModel.applyMove(conn, {
          warehouseId: invoice.rep_warehouse_id, itemId: line.item_id,
          direction: 'in', qty: line.stock_qty, type: 'sale_return',
          refTable: 'invoice_returns', refId: ret.id,
        });
        cogsReturn = money.add(cogsReturn, money.mulQty(line.unit_cost || '0.0000', line.stock_qty));
      }
      let receivableCredit = '0.0000';
      let advanceCredit = '0.0000';
      let appliedToCurrentInvoices = '0.0000';
      if (ret.refund_type === 'credit') {
        const previousVisitInvoice = !invoice.visit_id || Number(invoice.visit_id) !== Number(ret.visit_id);
        const planLine = creditPlan.byReturn.get(Number(ret.id));
        if (previousVisitInvoice && planLine) {
          // مرتجع على فاتورة سابقة: المتبقي عليها أولًا، ثم الزائد على فاتورة الزيارة الحالية، ثم رصيد دائن.
          receivableCredit = planLine.receivableCredit;
          appliedToCurrentInvoices = planLine.appliedCredit;
          advanceCredit = planLine.advanceCredit;
        } else {
          // مرتجع على فاتورة نفس الزيارة: يُخصم من متبقيها أولًا، والزائد رصيد دائن للعميل.
          const [[prior]] = await db(conn).query(
            `SELECT COALESCE(SUM(grand_total),0) AS returned_amount
             FROM invoice_returns WHERE invoice_id=? AND status='active' AND id<>?`,
            [ret.invoice_id, ret.id]
          );
          const priorReturned = money.round(prior.returned_amount || '0.0000', 4);
          const rawBefore = money.sub(
            money.sub(invoice.grand_total || '0.0000', invoice.paid_amount || '0.0000'),
            priorReturned
          );
          const remainingBefore = money.gt(rawBefore, 0) ? rawBefore : '0.0000';
          receivableCredit = money.gte(remainingBefore, ret.grand_total) ? ret.grand_total : remainingBefore;
          advanceCredit = money.sub(ret.grand_total, receivableCredit);
        }
        // رصيد العميل صافي: يُخصم كامل قيمة المرتجع ويتحول الزائد إلى رصيد دائن.
        if (money.gt(ret.grand_total, 0)) {
          await customerModel.subtractBalance(ret.customer_id, ret.grand_total, conn);
        }
      } else if (money.gt(ret.grand_total, 0)) {
        await treasuryModel.applyTransaction(conn, {
          fromTreasuryId: ret.treasury_id, amount: ret.grand_total,
          type: 'sale_return_cash', refTable: 'invoice_returns', refId: ret.id,
          description: `مرتجع كاش ${ret.return_no}`, createdBy: userId,
        });
      }

      const returnNet = money.sub(ret.grand_total, ret.tax_total || '0.0000');
      const journalLines = [{
        accountCode: '4102', debit: returnNet, description: `مردودات بيع ${ret.return_no}`,
      }];
      if (money.gt(ret.tax_total || '0.0000', '0')) journalLines.push({
        accountCode: '2102', debit: ret.tax_total, description: `عكس ضريبة مخرجات ${ret.return_no}`,
      });
      if (ret.refund_type === 'credit') {
        const arCredit = money.add(receivableCredit, appliedToCurrentInvoices);
        if (money.gt(arCredit, 0)) journalLines.push({
          accountCode: '1103', credit: arCredit, partyType: 'customer', partyId: ret.customer_id,
        });
        if (money.gt(advanceCredit, 0)) journalLines.push({
          accountCode: '2104', credit: advanceCredit, partyType: 'customer', partyId: ret.customer_id,
        });
      } else if (money.gt(ret.grand_total, 0)) {
        journalLines.push({
          accountCode: '1109', credit: ret.grand_total, partyType: 'rep_treasury', partyId: ret.treasury_id,
        });
      }
      if (money.gt(cogsReturn, 0)) {
        journalLines.push(
          { accountCode: '1105', debit: cogsReturn },
          { accountCode: '5101', credit: cogsReturn }
        );
      }
      const [existingEntries] = await db(conn).query(
        `SELECT id, status FROM journal_entries
         WHERE source_type='invoice_return' AND source_id=? AND event_type LIKE 'return%'
         ORDER BY id FOR UPDATE`, [ret.id]
      );
      if (existingEntries.some((entry) => entry.status === 'posted')) {
        throw new Error('تم ترحيل قيد هذا المرتجع بالفعل');
      }
      const eventType = existingEntries.length ? `return_r${existingEntries.length + 1}` : 'return';
      await accountingModel.postEntry(conn, {
        entryDate: ret.return_date, description: `مرتجع بيع ${ret.return_no}`,
        sourceType: 'invoice_return', sourceId: ret.id, eventType, createdBy: userId,
        lines: journalLines,
      });
      await db(conn).query(
        "UPDATE invoice_returns SET status='active' WHERE id=? AND status='draft'",
        [ret.id]
      );
      await invoiceModel.recalculateInvoiceBalance(conn, ret.invoice_id);
    }
    await invoiceModel.recalculateVisitCreditInvoices(conn, {
      visitId: Number(visit.id), customerId: visit.customer_id, repId: visit.rep_id,
    });
    return returns;
  },

  /** إلغاء مرتجع مرحلة بعكس أثره، مع إبقاء الإشعار والقيد الأصليين. */
  async cancel({ id, userId, reason }) {
    if (!reason || !String(reason).trim()) throw new Error('سبب إلغاء المرتجع مطلوب');
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[ret]] = await db(conn).query('SELECT * FROM invoice_returns WHERE id=? FOR UPDATE', [id]);
      if (!ret) throw new Error('المرتجع غير موجود');
      if (ret.status === 'cancelled') { await conn.commit(); return { cancelled: false, alreadyCancelled: true }; }
      if (!['draft', 'active'].includes(ret.status)) throw new Error('لا يمكن إلغاء مرتجع غير صالح');
      await dayCloseModel.assertDayOpen({ repId: ret.rep_id, date: ret.return_date, conn });
      const invoice = await invoiceModel.findForReturn(ret.invoice_id, conn, true);
      if (!invoice) throw new Error('الفاتورة الأصلية غير موجودة');
      if (ret.status === 'draft') {
        await db(conn).query(
          `UPDATE invoice_returns SET status='cancelled' WHERE id=? AND status='draft'`, [id]
        );
        await invoiceModel.recalculateInvoiceBalance(conn, ret.invoice_id);
        if (ret.visit_id) {
          await invoiceModel.recalculateVisitCreditInvoices(conn, {
            visitId: Number(ret.visit_id), customerId: ret.customer_id, repId: ret.rep_id,
          });
        }
        await conn.commit();
        return { cancelled: true };
      }
      const [lines] = await db(conn).query('SELECT item_id,stock_qty FROM invoice_return_items WHERE invoice_return_id=?', [id]);
      for (const line of lines) {
        await stockModel.applyMove(conn, { warehouseId: invoice.rep_warehouse_id, itemId: line.item_id,
          direction: 'out', qty: line.stock_qty, type: 'sale_return_cancel', refTable: 'invoice_returns', refId: id });
      }
      if (ret.refund_type === 'cash' && money.gt(ret.grand_total, '0')) {
        await treasuryModel.applyTransaction(conn, { toTreasuryId: ret.treasury_id,
          amount: ret.grand_total, type: 'sale_return_cancel', refTable: 'invoice_returns', refId: id,
          description: `عكس مرتجع ${ret.return_no}`, createdBy: userId });
      } else if (ret.refund_type === 'credit') {
        // Reverse both the AR reduction and any excess customer credit.
        if (money.gt(ret.grand_total, '0')) await customerModel.addBalance(ret.customer_id, ret.grand_total, conn);
      }
      const [entries] = await db(conn).query(
        `SELECT id FROM journal_entries
         WHERE source_type='invoice_return' AND source_id=? AND event_type LIKE 'return%' AND status='posted'
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [id]
      );
      if (!entries.length) throw new Error('القيد الأصلي للمرتجع غير موجود');
      await accountingModel.reverseEntry(conn, entries[0].id, { createdBy: userId, reason: String(reason).trim() });
      await db(conn).query(
        `UPDATE invoice_returns SET status='cancelled' WHERE id=? AND status='active'`, [id]
      );
      await invoiceModel.recalculateInvoiceBalance(conn, ret.invoice_id);
      if (ret.visit_id) {
        await invoiceModel.recalculateVisitCreditInvoices(conn, {
          visitId: Number(ret.visit_id), customerId: ret.customer_id, repId: ret.rep_id,
        });
      }
      await conn.commit();
      return { cancelled: true };
    } catch (err) { await conn.rollback(); throw err; }
    finally { conn.release(); }
  },
};
