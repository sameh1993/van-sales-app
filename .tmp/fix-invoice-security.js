const fs = require('fs');
const p = 'D:/task/van-sales-app/models/invoiceModel.js';
let s = fs.readFileSync(p, 'utf8');

// أضف rep_id للتحقق في modifyInvoiceLine
s = s.replace(
  `    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );`,
  `    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, inv.rep_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );`
);

// أضف التحقق من rep_id بعد جلب الفاتورة في modifyInvoiceLine
s = s.replace(
  `    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن تعديل سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من وجود السطر`,
  `    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن تعديل سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (Number(inv.rep_id) !== Number(userId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }

    // التحقق من وجود السطر`
);

// نفس الشيء لـ cancelInvoiceLine
s = s.replace(
  `    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );`,
  `    const [invoices] = await connOwner.query(
      \`SELECT inv.id, inv.status, inv.visit_id, inv.rep_id, v.status AS visit_status
       FROM invoices inv
       JOIN visits v ON v.id = inv.visit_id
       WHERE inv.id = ? AND inv.status = 'draft' FOR UPDATE\`,
      [invoiceId]
    );`
);

s = s.replace(
  `    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن إلغاء سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من وجود السطر`,
  `    if (inv.visit_status !== 'open') {
      throw new Error('لا يمكن إلغاء سطر فاتورة لزيارة غير مفتوحة');
    }

    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (Number(inv.rep_id) !== Number(userId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }

    // التحقق من وجود السطر`
);

// Entferne das unbenutzte allLines Query in modifyInvoiceLine
s = s.replace(
  `    // إعادة حساب إجماليات الفاتورة
    const [allLines] = await connOwner.query(
      'SELECT subtotal, discount_total, tax_total FROM invoice_items WHERE invoice_id = ?',
      [invoiceId]
    );
    // 注意: invoice_items لا يحتوي على subtotal/tax_total لكل سطر، لذا نحسب من الأعمدة الموجودة
    const [items] = await connOwner.query(`,
  `    // إعادة حساب إجماليات الفاتورة
    const [items] = await connOwner.query(`);

fs.writeFileSync(p, s);
console.log('fixed security and removed unused query');
