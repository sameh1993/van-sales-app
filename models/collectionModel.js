const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');
const treasuryModel = require('./treasuryModel');
const customerModel = require('./customerModel');
const documentSequenceModel = require('./documentSequenceModel');
const accountingModel = require('./accountingModel');
const dayCloseModel = require('./dayCloseModel');
const invoiceModel = require('./invoiceModel');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function openInvoices(customerId, repId, visitId, conn) {
  const draftScope = visitId ? " OR (inv.status='draft' AND inv.visit_id=?)" : '';
  const params = visitId ? [customerId, repId, Number(visitId)] : [customerId, repId];
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.grand_total,
            inv.returned_amount, inv.paid_amount, inv.payment_status, inv.status, inv.visit_id,
            GREATEST(0, inv.remaining_amount
              - COALESCE((SELECT SUM(ra.amount) FROM receipt_allocations ra JOIN customer_receipts cr ON cr.id = ra.receipt_id WHERE ra.invoice_id = inv.id AND cr.status = 'draft'), 0)
            ) AS remaining_amount
     FROM invoices inv
     WHERE inv.customer_id=? AND inv.rep_id=? AND inv.payment_type='credit'
       AND (inv.status='active'${draftScope})
     HAVING remaining_amount > 0
     ORDER BY inv.invoice_date, inv.id LIMIT 200`, params);
  return rows;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id,receipt_no,rep_id,customer_id,visit_id,amount,status FROM customer_receipts WHERE client_uuid=?',
    [clientUuid]
  );
  return rows[0] || null;
}

/** حفظ تحصيل كمسودة؛ الأثر المالي وتخصيص الفواتير يحدث عند إقفال الزيارة. */
async function create({ repId, userId, customerId, visitId, amount, allocations, notes, clientUuid }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التحصيل غير صالح');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const replay = await findByClientUuid(clientUuid, conn);
    if (replay) {
      if (Number(replay.rep_id) !== Number(repId) || Number(replay.customer_id) !== Number(customerId)) {
        throw new Error('مفتاح الطلب مستخدم لتحصيل آخر');
      }
      await conn.commit();
      return { id: Number(replay.id), receiptNo: replay.receipt_no, amount: String(replay.amount), status: replay.status };
    }

    await dayCloseModel.assertDayOpen({ repId, conn });
    const repTreasury = await treasuryModel.findRepTreasuryForUpdate(repId, conn);
    if (!repTreasury) throw new Error('خزنة المندوب غير موجودة');
    const customer = await customerModel.findActiveById(customerId, repId, conn);
    if (!customer) throw new Error('العميل غير متاح للمندوب');
    let visit = null;
    if (visitId) {
      [[visit]] = await db(conn).query(
        "SELECT id FROM visits WHERE id=? AND rep_id=? AND customer_id=? AND status='open' FOR UPDATE",
        [visitId, repId, customerId]
      );
      if (!visit) throw new Error('الزيارة غير مفتوحة أو لا تخص هذا العميل والمندوب');
    }
    if (!money.gt(amount, 0)) throw new Error('قيمة التحصيل يجب أن تكون أكبر من صفر');

    const allocationMap = new Map();
    for (const line of (Array.isArray(allocations) ? allocations : [])) {
      if (!line.invoiceId || !money.gt(line.amount, 0)) throw new Error('توزيع التحصيل غير صالح');
      const key = String(line.invoiceId);
      allocationMap.set(key, money.add(allocationMap.get(key) || '0.0000', line.amount));
    }
    const lines = [...allocationMap.entries()].map(([invoiceId, lineAmount]) => ({ invoiceId: Number(invoiceId), amount: lineAmount }));
    let allocated = '0.0000';
    for (const line of lines) {
      const [[invoice]] = await db(conn).query(
        `SELECT id,customer_id,rep_id,remaining_amount,payment_type,status,visit_id
         FROM invoices WHERE id=? AND (status='active' OR (status='draft' AND visit_id=?)) FOR UPDATE`,
        [line.invoiceId, visitId || 0]
      );
      if (!invoice || Number(invoice.customer_id) !== Number(customerId) || Number(invoice.rep_id) !== Number(repId)) {
        throw new Error('فاتورة التحصيل غير متاحة');
      }
      if (invoice.status === 'draft' && Number(invoice.visit_id) !== Number(visitId)) {
        throw new Error('لا يمكن توزيع تحصيل على مسودة فاتورة في زيارة أخرى');
      }
      if (invoice.payment_type !== 'credit') throw new Error('لا يمكن توزيع تحصيل على فاتورة كاش');
      const [[pending]] = await db(conn).query(
        `SELECT COALESCE(SUM(ra.amount),0) AS amount
         FROM receipt_allocations ra JOIN customer_receipts cr ON cr.id=ra.receipt_id
         WHERE ra.invoice_id=? AND cr.status='draft'`, [line.invoiceId]
      );
      const available = money.sub(invoice.remaining_amount, pending.amount);
      if (!money.gt(line.amount, 0) || money.gt(line.amount, available)) throw new Error('المبلغ أكبر من المتبقي على الفاتورة بعد خصم المرتجع');
      allocated = money.add(allocated, line.amount);
    }
    if (!money.isZero(money.sub(amount, allocated))) throw new Error('يجب توزيع كامل مبلغ التحصيل على فواتير محددة');

    const receiptNo = await documentSequenceModel.nextNumber(conn, 'REC');
    const [result] = await db(conn).query(
      `INSERT INTO customer_receipts
       (receipt_no,visit_id,rep_id,customer_id,treasury_id,amount,status,client_uuid,receipt_date,notes,created_by)
       VALUES (?,?,?,?,?,?,'draft',?,CURDATE(),?,?)`,
      [receiptNo, visitId, repId, customerId, repTreasury.treasury_id, amount, clientUuid || null, notes || null, userId]
    );
    for (const line of lines) {
      await db(conn).query(
        'INSERT INTO receipt_allocations (receipt_id,invoice_id,amount) VALUES (?,?,?)',
        [result.insertId, line.invoiceId, line.amount]
      );
    }
    if (!visitId) {
      await postDraftsForVisit(conn, { id: null, receiptId: result.insertId, rep_id: repId, customer_id: customerId }, userId);
    }
    await conn.commit();
    return { id: result.insertId, receiptNo, amount: money.round(amount, 4), status: visitId ? 'draft' : 'posted' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** ترحيل تحصيلات الزيارة بعد الفواتير؛ كل تخصيص يعاد فحصه تحت قفل الصف. */
async function postDraftsForVisit(conn, visit, userId) {
  const receiptFilter = visit.receiptId ? 'id=?' : 'visit_id=?';
  const receiptParam = visit.receiptId || visit.id;
  const [receipts] = await db(conn).query(
    `SELECT id,receipt_no,rep_id,customer_id,treasury_id,amount,receipt_date
     FROM customer_receipts WHERE ${receiptFilter} AND status='draft' ORDER BY id FOR UPDATE`, [receiptParam]
  );
  for (const receipt of receipts) {
    if (Number(receipt.rep_id) !== Number(visit.rep_id) || Number(receipt.customer_id) !== Number(visit.customer_id)) {
      throw new Error('التحصيل لا يطابق المندوب والعميل المسجلين في الزيارة');
    }
    const [allocations] = await db(conn).query(
      'SELECT invoice_id,amount FROM receipt_allocations WHERE receipt_id=? ORDER BY id', [receipt.id]
    );
    let allocated = '0.0000';
    for (const allocation of allocations) {
      const [[invoice]] = await db(conn).query(
        "SELECT id,customer_id,rep_id,visit_id,payment_type,remaining_amount,paid_amount FROM invoices WHERE id=? AND status='active' FOR UPDATE",
        [allocation.invoice_id]
      );
      if (!invoice || Number(invoice.customer_id) !== Number(receipt.customer_id)
        || Number(invoice.rep_id) !== Number(receipt.rep_id) || invoice.payment_type !== 'credit') {
        throw new Error('فاتورة مخصصة للتحصيل لم تعد صالحة');
      }
      if (money.gt(allocation.amount, invoice.remaining_amount)) {
        throw new Error(`المتبقي على الفاتورة ${invoice.id} تغير؛ عدّل توزيع التحصيل قبل إقفال الزيارة`);
      }
      const paid = money.add(invoice.paid_amount, allocation.amount);
      await db(conn).query(
        'UPDATE invoices SET paid_amount=? WHERE id=?',
        [paid, invoice.id]
      );
      if (invoice.visit_id) {
        await invoiceModel.recalculateVisitCreditInvoices(conn, {
          visitId: Number(invoice.visit_id), customerId: invoice.customer_id, repId: invoice.rep_id,
        });
      } else {
        await invoiceModel.recalculateInvoiceBalance(conn, invoice.id);
      }
      allocated = money.add(allocated, allocation.amount);
    }
    if (!money.isZero(money.sub(receipt.amount, allocated))) throw new Error('إجمالي تخصيص التحصيل لا يساوي مبلغ السند');

        const [[treasury]] = await db(conn).query('SELECT id,type,rep_id FROM treasuries WHERE id=?', [receipt.treasury_id]);
    await treasuryModel.applyTransaction(conn, {
      toTreasuryId: receipt.treasury_id, amount: receipt.amount, type: 'collection',
      refTable: 'customer_receipts', refId: receipt.id,
      description: `تحصيل ${receipt.receipt_no}`, createdBy: userId,
    });
    await customerModel.subtractBalance(receipt.customer_id, receipt.amount, conn);
    const cashLine = (treasury && treasury.type === 'main')
      ? { accountCode: '1101', debit: receipt.amount }
      : { accountCode: '1109', debit: receipt.amount, partyType: 'rep_treasury', partyId: receipt.treasury_id };
    await accountingModel.postEntry(conn, {
      entryDate: receipt.receipt_date, description: `تحصيل ${receipt.receipt_no}`,
      sourceType: 'customer_receipt', sourceId: receipt.id, eventType: 'collection', createdBy: userId,
      lines: [
        cashLine,
        { accountCode: '1103', credit: receipt.amount, partyType: 'customer', partyId: receipt.customer_id },
      ],
    });
    await db(conn).query("UPDATE customer_receipts SET status='posted' WHERE id=? AND status='draft'", [receipt.id]);
  }
  return receipts;
}

/**
 * تحصيل مكتبي لمديونية مندوب سابق على خط سير (1.12.9).
 *
 * - الفاتورة تفضل منسوبة للمندوب القديم (`invoices.rep_id` ما يتغيّرش).
 * - النقدية تدخل الخزنة الرئيسية، لا خزنة المندوب الجديد.
 * - المخزن والعميل والخزنة والقيد بيتحركوا في transaction واحد.
 * - إعادة إرسال نفس الطلب بنفس client_uuid ما بتنشئش سندًا تاني.
 */
async function collectOfficeDebt({ routeId, userId, items, notes, clientUuid, allowedRepIds }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التحصيل غير صالح');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (clientUuid) {
      const [existing] = await db(conn).query(
        'SELECT id, receipt_no, amount FROM customer_receipts WHERE client_uuid=?',
        [clientUuid]
      );
      if (existing.length) {
        await conn.commit();
        return { replayed: true, receipts: existing.map((r) => ({ id: Number(r.id), receiptNo: r.receipt_no, amount: String(r.amount) })), total: null };
      }
    }

    const [[route]] = await db(conn).query('SELECT id, code, rep_id FROM routes WHERE id=? FOR UPDATE', [routeId]);
    if (!route) throw new Error('خط السير غير موجود');
    const currentRepId = route.rep_id ? Number(route.rep_id) : null;
    if (Array.isArray(allowedRepIds) && (!currentRepId || !allowedRepIds.includes(currentRepId))) {
      throw new Error('لا تملك صلاحية على هذا الخط');
    }

    const [history] = await db(conn).query('SELECT rep_id FROM route_assignments WHERE route_id=?', [routeId]);
    const routeRepIds = new Set(history.map((row) => Number(row.rep_id)));
    if (currentRepId) routeRepIds.add(currentRepId);

    const amounts = new Map();
    for (const item of (Array.isArray(items) ? items : [])) {
      const invoiceId = Number(item && item.invoiceId);
      if (!Number.isInteger(invoiceId) || invoiceId <= 0) throw new Error('فاتورة غير صالحة في طلب التحصيل');
      if (!money.gt(item.amount, 0)) throw new Error('مبلغ التحصيل يجب أن يكون أكبر من صفر');
      amounts.set(invoiceId, money.add(amounts.get(invoiceId) || '0.0000', item.amount));
    }
    if (!amounts.size) throw new Error('اختر فاتورة واحدة على الأقل للتحصيل');

    const mainTreasury = await treasuryModel.findMain(conn);
    if (!mainTreasury) throw new Error('الخزنة الرئيسية غير موجودة');

    const [[{ today }]] = await db(conn).query('SELECT CURDATE() AS today');

    const receipts = [];
    let total = '0.0000';
    let firstReceipt = true;

    for (const [invoiceId, amount] of amounts.entries()) {
      const [[invoice]] = await db(conn).query(
        `SELECT id, invoice_no, visit_id, rep_id, customer_id, payment_type, status, paid_amount, remaining_amount
         FROM invoices WHERE id=? FOR UPDATE`,
        [invoiceId]
      );
      if (!invoice) throw new Error(`الفاتورة ${invoiceId} غير موجودة`);
      if (invoice.status !== 'active') throw new Error(`الفاتورة ${invoice.invoice_no} غير مرحلة`);
      if (invoice.payment_type !== 'credit') throw new Error(`الفاتورة ${invoice.invoice_no} كاش ولا يوجد عليها مستحق`);
      const invoiceRepId = Number(invoice.rep_id);
      if (currentRepId && invoiceRepId === currentRepId) {
        throw new Error(`الفاتورة ${invoice.invoice_no} تخص المندوب الحالي؛ تُحصَّل من صفحة الزيارة`);
      }
      if (!routeRepIds.has(invoiceRepId)) {
        throw new Error(`الفاتورة ${invoice.invoice_no} لا تخص مندوبًا مرتبطًا بهذا الخط`);
      }
      if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(invoiceRepId)) {
        throw new Error(`الفاتورة ${invoice.invoice_no} خارج نطاق صلاحيتك`);
      }
      if (!money.gt(invoice.remaining_amount, 0)) throw new Error(`الفاتورة ${invoice.invoice_no} مسددة بالكامل`);
      if (money.gt(amount, invoice.remaining_amount)) {
        throw new Error(`المبلغ أكبر من المتبقي على الفاتورة ${invoice.invoice_no} بعد خصم المرتجع`);
      }

      const receiptNo = await documentSequenceModel.nextNumber(conn, 'REC');
      const [result] = await db(conn).query(
        `INSERT INTO customer_receipts
           (receipt_no, visit_id, rep_id, customer_id, treasury_id, amount, status, client_uuid,
            receipt_date, notes, created_by)
         VALUES (?,NULL,?,?,?,?,'posted',?,?,?,?)`,
        [
          receiptNo, invoiceRepId, invoice.customer_id, mainTreasury.id, money.round(amount, 4),
          firstReceipt && clientUuid ? clientUuid : null, today, notes || null, userId,
        ]
      );
      firstReceipt = false;
      const receiptId = result.insertId;

      await db(conn).query(
        'INSERT INTO receipt_allocations (receipt_id, invoice_id, amount) VALUES (?,?,?)',
        [receiptId, invoiceId, money.round(amount, 4)]
      );

      const paid = money.add(invoice.paid_amount, amount);
      await db(conn).query(
        'UPDATE invoices SET paid_amount=? WHERE id=?',
        [paid, invoiceId]
      );
      if (invoice.visit_id) {
        await invoiceModel.recalculateVisitCreditInvoices(conn, {
          visitId: Number(invoice.visit_id),
          customerId: Number(invoice.customer_id),
          repId: Number(invoice.rep_id),
        });
      } else {
        await invoiceModel.recalculateInvoiceBalance(conn, invoiceId);
      }

      await treasuryModel.applyTransaction(conn, {
        toTreasuryId: mainTreasury.id,
        amount,
        type: 'collection',
        refTable: 'customer_receipts',
        refId: receiptId,
        date: today,
        description: `تحصيل مكتبي ${receiptNo} — فاتورة ${invoice.invoice_no}`,
        createdBy: userId,
      });

      await customerModel.subtractBalance(invoice.customer_id, amount, conn);

      await accountingModel.postEntry(conn, {
        entryDate: today,
        description: `تحصيل مكتبي ${receiptNo} — فاتورة ${invoice.invoice_no}`,
        sourceType: 'customer_receipt',
        sourceId: receiptId,
        eventType: 'collection',
        createdBy: userId,
        lines: [
          { accountCode: '1101', debit: amount },
          { accountCode: '1103', credit: amount, partyType: 'customer', partyId: invoice.customer_id },
        ],
      });

      total = money.add(total, amount);
      receipts.push({ id: receiptId, receiptNo, invoiceNo: invoice.invoice_no, amount: money.round(amount, 4) });
    }

    await conn.commit();
    return { replayed: false, receipts, total: money.round(total, 4) };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** تعديل تحصيل مسودة أو مرحَّل داخل زيارة مفتوحة؛ المرحَّل يُعكس ثم يُعاد تسجيله في نفس المعاملة. */
async function updateInVisit({ visitId, collectionId, repId, userId, amount, allocations, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[rec]] = await db(conn).query(
      `SELECT id, receipt_no, visit_id, rep_id, customer_id, treasury_id, amount, status, notes, receipt_date
       FROM customer_receipts WHERE id = ? AND visit_id = ? FOR UPDATE`,
      [collectionId, visitId]
    );
    if (!rec) throw new Error('التحصيل غير موجود في هذه الزيارة');
    if (repId !== undefined && Number(rec.rep_id) !== Number(repId)) throw new Error('هذا التحصيل ليس لك');
    if (rec.status === 'cancelled') throw new Error('لا يمكن تعديل تحصيل ملغى');
    await dayCloseModel.assertDayOpen({ repId: rec.rep_id, date: rec.receipt_date, conn });

    const [[visit]] = await db(conn).query(
      'SELECT id, status FROM visits WHERE id = ? FOR UPDATE',
      [visitId]
    );
    if (!visit || visit.status !== 'open') {
      throw new Error('الزيارة مقفلة ولا يمكن تعديل التحصيل');
    }

    if (!money.gt(amount, 0)) throw new Error('قيمة التحصيل يجب أن تكون أكبر من صفر');

    const wasPosted = rec.status === 'posted';
    if (wasPosted) {
      const [oldAllocs] = await db(conn).query(
        'SELECT invoice_id, amount FROM receipt_allocations WHERE receipt_id = ?',
        [collectionId]
      );
      const recalcVisits = new Map();
      const recalcInvoices = [];
      for (const oldAlloc of oldAllocs) {
        const [[inv]] = await db(conn).query(
          'SELECT id, visit_id, customer_id, rep_id, grand_total, paid_amount, returned_amount FROM invoices WHERE id = ? FOR UPDATE',
          [oldAlloc.invoice_id]
        );
        if (inv) {
          const paid = money.sub(inv.paid_amount || '0.0000', oldAlloc.amount);
          const safePaid = money.lt(paid, 0) ? '0.0000' : paid;
          await db(conn).query(
            'UPDATE invoices SET paid_amount=? WHERE id=?',
            [safePaid, inv.id]
          );
          if (inv.visit_id) {
            recalcVisits.set(Number(inv.visit_id), {
              visitId: Number(inv.visit_id), customerId: inv.customer_id, repId: inv.rep_id,
            });
          } else {
            recalcInvoices.push(Number(inv.id));
          }
        }
      }
      for (const params of recalcVisits.values()) {
        await invoiceModel.recalculateVisitCreditInvoices(conn, params);
      }
      for (const id of recalcInvoices) {
        await invoiceModel.recalculateInvoiceBalance(conn, id);
      }
      if (money.gt(rec.amount, 0)) {
        await customerModel.addBalance(rec.customer_id, rec.amount, conn);
        await treasuryModel.applyTransaction(conn, {
          fromTreasuryId: rec.treasury_id,
          amount: rec.amount,
          type: 'receipt_cancel',
          refTable: 'customer_receipts',
          refId: Number(collectionId),
          description: `عكس تعديل تحصيل ${rec.receipt_no}`,
          createdBy: userId,
        });
      }
      const [entries] = await db(conn).query(
        `SELECT id FROM journal_entries
         WHERE source_type='receipt' AND source_id=? AND status='posted'
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [collectionId]
      );
      if (entries.length) {
        await accountingModel.reverseEntry(conn, entries[0].id, { createdBy: userId, reason: 'تعديل تحصيل داخل زيارة مفتوحة' });
      }
    }

    const allocationMap = new Map();
    for (const line of (Array.isArray(allocations) ? allocations : [])) {
      if (!line.invoiceId || !money.gt(line.amount, 0)) throw new Error('توزيع التحصيل غير صالح');
      const key = String(line.invoiceId);
      allocationMap.set(key, money.add(allocationMap.get(key) || '0.0000', line.amount));
    }
    const lines = [...allocationMap.entries()].map(([invoiceId, lineAmount]) => ({ invoiceId: Number(invoiceId), amount: lineAmount }));
    let allocated = '0.0000';
    for (const line of lines) {
      const [[invoice]] = await db(conn).query(
        `SELECT id, customer_id, rep_id, remaining_amount, payment_type, status, visit_id
         FROM invoices WHERE id = ? AND (status = 'active' OR (status = 'draft' AND visit_id = ?)) FOR UPDATE`,
        [line.invoiceId, visitId]
      );
      if (!invoice || Number(invoice.customer_id) !== Number(rec.customer_id) || Number(invoice.rep_id) !== Number(rec.rep_id)) {
        throw new Error('فاتورة التحصيل غير متاحة');
      }
      if (invoice.payment_type !== 'credit') throw new Error('لا يمكن توزيع تحصيل على فاتورة كاش');
      const [[pending]] = await db(conn).query(
        `SELECT COALESCE(SUM(ra.amount), 0) AS amount
         FROM receipt_allocations ra JOIN customer_receipts cr ON cr.id = ra.receipt_id
         WHERE ra.invoice_id = ? AND cr.status = 'draft' AND cr.id <> ?`,
        [line.invoiceId, collectionId]
      );
      const available = money.sub(invoice.remaining_amount, pending.amount);
      if (!money.gt(line.amount, 0) || money.gt(line.amount, available)) throw new Error('المبلغ أكبر من المتبقي على الفاتورة بعد خصم المرتجع');
      allocated = money.add(allocated, line.amount);
    }
    if (!money.isZero(money.sub(amount, allocated))) throw new Error('يجب توزيع كامل مبلغ التحصيل على فواتير محددة');

    await db(conn).query(
      `UPDATE customer_receipts SET amount = ?, notes = ?, status = 'draft' WHERE id = ?`,
      [amount, notes || null, collectionId]
    );
    await db(conn).query('DELETE FROM receipt_allocations WHERE receipt_id = ?', [collectionId]);
    for (const line of lines) {
      await db(conn).query(
        'INSERT INTO receipt_allocations (receipt_id, invoice_id, amount) VALUES (?, ?, ?)',
        [collectionId, line.invoiceId, line.amount]
      );
    }

    if (wasPosted) {
      await postDraftsForVisit(conn, {
        id: Number(visitId), receiptId: Number(collectionId),
        rep_id: rec.rep_id, customer_id: rec.customer_id,
      }, userId);
    }

    try {
      const auditModel = require('./auditModel');
      await auditModel.record(conn, {
        actorUserId: userId,
        action: 'collection_updated',
        entityType: 'customer_receipt',
        entityId: Number(collectionId),
        before: { amount: String(rec.amount), notes: rec.notes || null },
        after: { amount: money.round(amount, 4), notes: notes || null, visitId: Number(visitId) },
      });
    } catch (_e) { /* لا يؤثر على المسار */ }

    await conn.commit();
    return { id: Number(collectionId), receiptNo: rec.receipt_no, amount: money.round(amount, 4), status: wasPosted ? 'posted' : 'draft' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { openInvoices, findByClientUuid, create, postDraftsForVisit, collectOfficeDebt, updateInVisit };
