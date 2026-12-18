const { body } = require('express-validator');

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = String(value).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

exports.createCashReceipt = [
  body('kind').isIn(['customer_collection', 'customer_advance', 'other_income']).withMessage('نوع السند غير صالح'),
  body('receipt_date').trim().notEmpty().withMessage('تاريخ السند مطلوب').bail().custom(isValidDate).withMessage('تاريخ السند غير صالح'),
  body('treasury_id').isInt({ min: 1 }).withMessage('الخزنة مطلوبة').toInt(),
  body('customer_id').optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage('العميل غير صالح').toInt(),
  body('amount').trim().notEmpty().withMessage('المبلغ مطلوب').bail().isDecimal({ decimal_digits: '0,4' }).withMessage('المبلغ غير صالح').bail()
    .custom((v) => Number(v) > 0).withMessage('المبلغ يجب أن يكون أكبر من صفر'),
  body('reference_no').optional({ checkFalsy: true }).isString().trim().isLength({ max: 60 }).withMessage('رقم المرجع طويل جدًا'),
  body('notes').optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage('الملاحظات طويلة جدًا'),
  body('client_uuid').optional({ checkFalsy: true }).isUUID().withMessage('معرف الطلب غير صالح'),
];

exports.cancelCashReceipt = [
  body('reason').optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage('سبب الإلغاء طويل جدًا'),
];
