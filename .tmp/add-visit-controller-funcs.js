const fs = require('fs');
const p = 'D:/task/van-sales-app/controllers/visitsApiController.js';
let s = fs.readFileSync(p, 'utf8');

// أضف استيراد invoiceModel إذا لم يكن موجوداً
if (!s.includes("const invoiceModel = require('../models/invoiceModel');")) {
  s = s.replace(
    "const visitModel = require('../models/visitModel');",
    "const visitModel = require('../models/visitModel');\nconst invoiceModel = require('../models/invoiceModel');"
  );
}

// أضف الدوال قبل السطر الأخير (})
const append = `

// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)
exports.modifyInvoiceLine = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
    const result = await invoiceModel.modifyInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      qty: req.body.qty,
      discount: req.body.discount,
      userId: req.session.user.id,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    error(res, err);
  }
};

// 1.12.3/2.2: إلغاء سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)
exports.cancelInvoiceLine = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
    const result = await invoiceModel.cancelInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      userId: req.session.user.id,
      reason: req.body.reason,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    error(res, err);
  }
};
`;

const lastBrace = s.lastIndexOf('};\n');
if (lastBrace < 0) throw new Error('could not find end of module.exports');
s = s.slice(0, lastBrace) + append + s.slice(lastBrace);
fs.writeFileSync(p, s);
console.log('added controller functions');
