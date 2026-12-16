const fs = require('fs');
const p = 'D:/task/van-sales-app/scripts/validators/visitValidator.js';
let s = fs.readFileSync(p, 'utf8');

if (s.includes("exports.modifyInvoiceLine")) {
  console.log('already exists');
  process.exit(0);
}

const extra = `

exports.modifyInvoiceLine = [
  visitId,
  param('lineId').isInt({ min: 1 }).withMessage('رقم سطر الفاتورة غير صحيح').toInt(),
  body('invoice_id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح').toInt(),
  body('qty').optional({ checkFalsy: true }).isFloat({ gt: 0 }).withMessage('الكمية يجب أن تكون أكبر من صفر').toFloat(),
  body('discount').optional({ checkFalsy: true }).isDecimal({ decimal_digits: '0,4' }).withMessage('الخصم غير صحيح'),
];

exports.cancelInvoiceLine = [
  visitId,
  param('lineId').isInt({ min: 1 }).withMessage('رقم سطر الفاتورة غير صحيح').toInt(),
  body('invoice_id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح').toInt(),
  body('reason').isString().trim().notEmpty().withMessage('سبب الإلغاء مطلوب').isLength({ max: 255 }).withMessage('سبب الإلغاء طويل'),
];
`;
fs.writeFileSync(p, s.trimEnd() + extra);
console.log('added');
