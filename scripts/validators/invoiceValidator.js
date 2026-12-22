/**
 * قواعد التحقق لفواتير البيع (API + SSR).
 * لا تتحقق من السعر أو الخصم أو العرض — السيرفر يحسبها (FR-004).
 */
const { body, param, query } = require('express-validator');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

function isValidCalendarDate(value) {
  if (!DATE_RE.test(String(value))) return false;
  const [y, m, d] = String(value).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/** قواعد إنشاء/معاينة فاتورة عبر JSON API */
exports.createApiInvoice = [
  body('customer_id')
    .exists({ values: 'falsy' })
    .withMessage('اختر العميل')
    .bail()
    .isInt({ min: 1 })
    .withMessage('اختر عميلاً صحيحاً')
    .toInt(),

  body('payment_type')
    .exists({ values: 'falsy' })
    .withMessage('نوع الدفع مطلوب')
    .bail()
    .isIn(['cash', 'credit'])
    .withMessage('نوع الدفع غير صحيح'),

  body('visit_id')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage('رقم الزيارة غير صحيح')
    .toInt(),

  body('client_uuid')
    .optional({ nullable: true, checkFalsy: true })
    .isUUID()
    .withMessage('معرّف الطلب غير صالح'),

  body('items')
    .isArray({ min: 1, max: 50 })
    .withMessage('أضف كمية لصنف واحد على الأقل (حد أقصى 50 سطراً)'),

  body('items.*.item_id')
    .exists({ values: 'falsy' })
    .withMessage('معرّف الصنف مطلوب')
    .bail()
    .isInt({ min: 1 })
    .withMessage('معرّف الصنف غير صحيح')
    .toInt(),

  body('items.*.qty')
    .exists({ values: 'null' })
    .withMessage('الكمية مطلوبة')
    .bail()
    .isFloat({ gt: 0 })
    .withMessage('الكمية لازم تكون أكبر من صفر')
    .toFloat(),

  body('items.*.category_id')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage('معرّف التصنيف غير صحيح')
    .toInt(),
];

/** قواعد إنشاء فاتورة عبر فورم EJS (حقول item_id[] وqty[]) */
exports.createSsrInvoice = [
  body('customer_id')
    .exists({ values: 'falsy' })
    .withMessage('العميل غير موجود')
    .bail()
    .isInt({ min: 1 })
    .withMessage('العميل غير موجود')
    .toInt(),

  body('payment_type')
    .exists({ values: 'falsy' })
    .withMessage('نوع الدفع غير صحيح')
    .bail()
    .isIn(['cash', 'credit'])
    .withMessage('نوع الدفع غير صحيح'),

  body('visit_id')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage('الزيارة غير موجودة')
    .toInt(),

  body('qty').custom((_value, { req }) => {
    const ids = toArray(req.body.item_id);
    const qtys = toArray(req.body.qty);
    let positiveCount = 0;

    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      const raw = qtys[i];
      if (raw === undefined || raw === null || raw === '') continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        throw new Error('الكمية غير صحيحة');
      }
      if (n > 0) positiveCount++;
    }

    if (positiveCount === 0) {
      throw new Error('أضف كمية لصنف واحد على الأقل');
    }
    if (positiveCount > 50) {
      throw new Error('الحد الأقصى 50 سطراً في الفاتورة');
    }
    return true;
  }),
];

/** قواعد فلترة قائمة فواتير اليوم عبر JSON API */
exports.listApiInvoices = [
  query('date')
    .optional({ checkFalsy: true })
    .matches(DATE_RE)
    .withMessage('صيغة التاريخ غير صحيحة (YYYY-MM-DD)')
    .bail()
    .custom((value) => {
      if (!isValidCalendarDate(value)) {
        throw new Error('تاريخ غير صالح');
      }
      return true;
    }),
  query('customer')
    .optional({ checkFalsy: true })
    .isString()
    .withMessage('اسم العميل غير صحيح')
    .bail()
    .trim()
    .isLength({ max: 100 })
    .withMessage('اسم العميل طويل جدًا'),
];

/** قواعد البحث وقائمة العملاء أصحاب المديونيات في تطبيق المندوب */
exports.listApiCustomerDebts = [
  query('page')
    .optional({ checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage('رقم الصفحة غير صحيح')
    .toInt(),
  query('pageSize')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 100 })
    .withMessage('عدد النتائج غير صحيح')
    .toInt(),
  query('search')
    .optional({ checkFalsy: true })
    .isString()
    .withMessage('اسم العميل غير صحيح')
    .bail()
    .trim()
    .isLength({ max: 100 })
    .withMessage('اسم العميل طويل جدًا'),
];

exports.invoiceIdParam = [
  param('id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح').toInt(),
];

/** قواعد تعديل سطر المرتجع داخل زيارة ouverte */
exports.modifyReturnLineValidator = [
  param('returnId').isInt({ min: 1 }).withMessage('معرف المرتجع غير صحيح').toInt(),
  param('lineId').isInt({ min: 1 }).withMessage('معرف السطر غير صحيح').toInt(),
  body('newQty')
    .exists({ values: 'falsy' })
    .withMessage('الكمية الجديدة مطلوبة')
    .bail()
    .isFloat({ gt: 0 })
    .withMessage('الكمية الجديدة يجب أن تكون أكبر من صفر')
    .toFloat(),
];

/** قواعد حذف سطر المرتجع داخل زيارةouverte */
exports.deleteReturnLineValidator = [
  param('returnId').isInt({ min: 1 }).withMessage('معرف المرتجع غير صحيح').toInt(),
  param('lineId').isInt({ min: 1 }).withMessage('معرف السطر غير صحيح').toInt(),
];

exports.cancelApiInvoice = [
  param('id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح').toInt(),
  body('reason')
    .optional({ checkFalsy: true })
    .isString()
    .withMessage('سبب الإلغاء غير صحيح')
    .trim()
    .isLength({ max: 255 })
    .withMessage('سبب الإلغاء لا يتجاوز 255 حرفًا'),
];
