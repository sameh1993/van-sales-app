const { body } = require('express-validator');

exports.setTaxRateValidator = [
  body('tax_code').trim().notEmpty().withMessage('رمز الضريبة مطلوب'),
  body('rate').isDecimal({ min: 0, max: 100 }).withMessage('معدل الضريبة يجب أن يكون بين 0 و100'),
  body('effective_from').isISO8601().withMessage('تاريخ السريان مطلوب وصيغته YYYY-MM-DD'),
];
