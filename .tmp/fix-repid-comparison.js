const fs = require('fs');
const p = 'D:/task/van-sales-app/models/invoiceModel.js';
let s = fs.readFileSync(p, 'utf8');

// modifyInvoiceLine: أضف repId كمعامل وفصل عن userId
s = s.replace(
  `async function modifyInvoiceLine({ invoiceId, lineId, qty, discount, userId }, conn) {`,
  `async function modifyInvoiceLine({ invoiceId, lineId, qty, discount, repId, userId }, conn) {`
);

// cancelInvoiceLine: أضف repId كمعامل
s = s.replace(
  `async function cancelInvoiceLine({ invoiceId, lineId, userId, reason }, conn) {`,
  `async function cancelInvoiceLine({ invoiceId, lineId, repId, userId, reason }, conn) {`
);

// modifyInvoiceLine: استخدم repId للمقارنة مع inv.rep_id
s = s.replace(
  `    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (Number(inv.rep_id) !== Number(userId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }`,
  `    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }`
);

// cancelInvoiceLine: استخدم repId للمقارنة مع inv.rep_id
s = s.replace(
  `    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (Number(inv.rep_id) !== Number(userId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }`,
  `    // التحقق من أن الفاتورة تابعة للمندوب الحالي
    if (repId !== undefined && Number(inv.rep_id) !== Number(repId)) {
      throw new Error('هذه الفاتورة ليست لك');
    }`
);

// في سجل التدقيق في cancelInvoiceLine، المستخدم هو userId (صحيح)
s = s.replace(
  `        actorUserId: userId,
        action: 'invoice_line_cancelled',`,
  `        actorUserId: userId,
        action: 'invoice_line_cancelled',`
);

fs.writeFileSync(p, s);
console.log('fixed repId comparison');
