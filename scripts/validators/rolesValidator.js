const { body, param } = require('express-validator');

exports.roleId = [param('id').isInt({ min: 1 }).withMessage('الدور غير صحيح').toInt()];
exports.saveRole = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('اسم الدور مطلوب (2 إلى 100 حرف)'),
  body('permission_codes').optional().custom((value) => {
    const values = Array.isArray(value) ? value : [value];
    return values.length <= 100 && values.every((item) => typeof item === 'string' && item.length <= 100);
  }).withMessage('قائمة الصلاحيات غير صالحة'),
];
exports.copyRole = [
  ...exports.roleId,
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('اسم النسخة مطلوب (2 إلى 100 حرف)'),
];
