const fs = require('fs');
const p = 'D:/task/van-sales-app/controllers/visitsApiController.js';
let s = fs.readFileSync(p, 'utf8');

// modifyInvoiceLine: أضف repId
s = s.replace(
  `    const result = await invoiceModel.modifyInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      qty: req.body.qty,
      discount: req.body.discount,
      userId: req.session.user.id,
    });`,
  `    const result = await invoiceModel.modifyInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      qty: req.body.qty,
      discount: req.body.discount,
      repId: req.session.user.repId,
      userId: req.session.user.id,
    });`
);

// cancelInvoiceLine: أضف repId
s = s.replace(
  `    const result = await invoiceModel.cancelInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      userId: req.session.user.id,
      reason: req.body.reason,
    });`,
  `    const result = await invoiceModel.cancelInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      repId: req.session.user.repId,
      userId: req.session.user.id,
      reason: req.body.reason,
    });`
);

fs.writeFileSync(p, s);
console.log('fixed controller repId');
