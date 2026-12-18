const { body } = require('express-validator');

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = String(value).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

exports.createOpeningBalance = [
  body('opening_date')
    .trim()
    .notEmpty().withMessage('تاريخ الأرصدة الافتتاحية مطلوب')
    .bail()
    .custom((v) => isValidDate(v)).withMessage('تاريخ الأرصدة الافتتاحية غير صالح'),
  body('notes')
    .optional({ checkFalsy: true })
    .isString().withMessage('الملاحظات غير صالحة')
    .trim()
    .isLength({ max: 255 }).withMessage('الملاحظات طويلة جدًا'),
  body('account_id')
    .custom((value) => {
      const arr = Array.isArray(value) ? value : [value];
      const valid = arr.filter((v) => String(v || '').trim() !== '');
      if (valid.length === 0) throw new Error('يجب إدخال سطر واحد على الأقل');
      return true;
    }),
  body('account_id.*').optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage('الحساب غير صالح').toInt(),
  body('party_type.*').optional({ checkFalsy: true }).isIn(['customer', 'supplier', 'rep_treasury']).withMessage('نوع الطرف غير صالح'),
  body('party_id.*').optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage('الطرف غير صالح').toInt(),
  body('debit.*').optional({ checkFalsy: true }).isDecimal({ decimal_digits: '0,4' }).withMessage('قيمة المدين غير صالحة'),
  body('credit.*').optional({ checkFalsy: true }).isDecimal({ decimal_digits: '0,4' }).withMessage('قيمة الدائن غير صالحة'),
  body('line_note.*').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('ملاحظة السطر طويلة جدًا'),
];
