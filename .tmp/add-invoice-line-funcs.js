const fs = require('fs');
const p = 'D:/task/van-sales-app/models/invoiceModel.js';
let s = fs.readFileSync(p, 'utf8');

const append = `
/** 1.12.3/2.2: تعديل سطر فاتورة مسودة داخل زيارة مفتوحة.
 * يُحدّث الكمية والخصم وإعادة حساب إجمالي السطر والفاتورة.
 * لا يُطبّق على الفواتير المرحلة (active) - يجب إلغاء الفاتورة بالكامل أولاً.
 */
async function modifyInvoiceLine({ invoiceId, lineId, qty, discount, userId }, conn) {
  if (!qty && discount === undefined && discount === null) {
    throw new Error('يجب تحديد كمية أو خصم على الأقل للتعديل');
  }

  const connOwner = conn || await pool.getConnection();
  const ownConn = !conn;
  try {
    if (!ownConn) await connOwner.beginTransaction();

    // التحقق من أن الفاتورة مسودة ومرتبطة بزيارة مفتوحة
    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );
    if (!invoices.length) {
      throw new Error('الفاتورة غير موجودة أو ليست في حالة مسودة أو لا ترتبط بزيارة مفتوحة');
    }
    const inv = invoices[0];
    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن تعديل سطر فاتورة لزيارة غير مفتوحة');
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
    const [allLines] = await connOwner.query(
      'SELECT subtotal, discount_total, tax_total FROM invoice_items WHERE invoice_id = ?',
      [invoiceId]
    );
    // 注意: invoice_items لا يحتوي على subtotal/tax_total لكل سطر، لذا نحسب من الأعمدة الموجودة
    const [items] = await connOwner.query(
      'SELECT line_total, tax_total, discount FROM invoice_items WHERE invoice_id = ?',
      [invoiceId]
    );
    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      newSubtotal = money.add(newSubtotal, money.sub(it.line_total, it.discount || '0'));
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);

    await connOwner.query(
      \`UPDATE invoices SET subtotal = ?, discount_total = ?, tax_total = ?, grand_total = ?
       WHERE id = ?\`,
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
async function cancelInvoiceLine({ invoiceId, lineId, userId, reason }, conn) {
  if (!reason || !String(reason).trim()) {
    throw new Error('سبب الإلغاء مطلوب');
  }

  const connOwner = conn || await pool.getConnection();
  const ownConn = !conn;
  try {
    if (!ownConn) await connOwner.beginTransaction();

    // التحقق من أن الفاتورة مسودة ومرتبطة بزيارة مفتوحة
    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );
    if (!invoices.length) {
      throw new Error('الفاتورة غير موجودة أو ليست في حالة مسودة أو لا ترتبط بزيارة مفتوحة');
    }
    const inv = invoices[0];
    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن إلغاء سطر فاتورة لزيارة غير مفتوحة');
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
      newSubtotal = money.add(newSubtotal, money.sub(it.line_total, it.discount || '0'));
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);

    await connOwner.query(
      \`UPDATE invoices SET subtotal = ?, discount_total = ?, tax_total = ?, grand_total = ?
       WHERE id = ?\`,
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

`;
const marker = 'module.exports = {';
const idx = s.indexOf(marker);
if (idx < 0) throw new Error('module.exports not found');
s = s.slice(0, idx) + append + s.slice(idx);
fs.writeFileSync(p, s);
console.log('added invoice line functions');
