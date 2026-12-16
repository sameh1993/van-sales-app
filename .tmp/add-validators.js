const fs = require('fs');
const p = 'D:/task/van-sales-app/scripts/validators/visitValidator.js';
let s = fs.readFileSync(p, 'utf8');
const append = `

// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة
exports.modifyInvoiceLine = [
  visitId,
  param('lineId').isInt({ min: 1 }).withMessage('رقم سطر الفاتورة غير صحيح').toInt(),
  body('qty').optional({ checkFalsy: true }).isFloat({ gt: 0 }).withMessage('الكمية يجب أن تكون أكبر من صفر'),
  body('discount').optional({ checkFalsy: true }).isDecimal({ decimal_digits: '0,4' }).withMessage('الخصم غير صحيح'),
];

// 1.12.3/2.2: إلغاء سطر فاتورة داخل زيارة مفتوحة
exports.cancelInvoiceLine = [
  visitId,
  param('lineId').isInt({ min: 1 }).withMessage('رقم سطر الفاتورة غير صحيح').toInt(),
  body('reason').isString().isLength({ min: 1, max: 255 }).withMessage('سبب الإلغاء مطلوب ولا يتجاوز 255 حرفًا').trim(),
];
`;
fs.writeFileSync(p, s + append);
console.log('appended');
