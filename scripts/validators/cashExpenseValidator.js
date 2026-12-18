const { body } = require('express-validator');

function isValidDate(value) {
  if (!/^d{4}-d{2}-d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = String(value).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

exports.createCashExpense = [
  body('expense_date').trim().notEmpty().withMessage('تاريخ السند مطلوب').bail().custom(isValidDate).withMessage('تاريخ السند غير صالح'),
  body('treasury_id').isInt({ min: 1 }).withMessage('الخزنة مطلوبة').toInt(),
  body('expense_category').trim().notEmpty().withMessage('تصنيف المصروف مطلوب').isLength({ max: 100 }).withMessage('تصنيف المصروف طويل جدًا'),
  body('beneficiary').optional({ checkFalsy: true }).isString().trim().isLength({ max: 150 }).withMessage('اسم المستفيد طويل جدًا'),
  body('amount').trim().notEmpty().withMessage('المبلغ مطلوب').bail().isDecimal({ decimal_digits: '0,4' }).withMessage('المبلغ غير صالح').bail()
    .custom((v) => Number(v) > 0).withMessage('المبلغ يجب أن يكون أكبر من صفر'),
  body('vat_amount').optional({ checkFalsy: true }).isDecimal({ decimal_digits: '0,4' }).withMessage('ضريبة المدخلات غير صالحة')
    .bail().custom((v) => Number(v) >= 0).withMessage('ضريبة المدخلات لا يمكن أن تكون سالبة'),
  body('notes').optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage('الملاحظات طويلة جدًا'),
  body('client_uuid').optional({ checkFalsy: true }).isUUID().withMessage('معرف الطلب غير صالح'),
];

exports.cancelCashExpense = [
  body('reason').optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage('سبب الإلغاء طويل جدًا'),
];
