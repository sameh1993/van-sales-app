const { body, param, query } = require('express-validator');

const date = (field) => query(field).optional({ checkFalsy: true })
  .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('التاريخ يجب أن يكون بصيغة YYYY-MM-DD');
const visitId = param('id').isInt({ min: 1 }).withMessage('رقم الزيارة غير صحيح').toInt();

/** إحداثيات الموقع اختيارية في الطلب، والسيرفر يفرض وجودها عند تفعيل النطاق */
const locationFields = [
  body('latitude').optional({ checkFalsy: true })
    .isFloat({ min: -90, max: 90 }).withMessage('خط العرض غير صحيح').toFloat(),
  body('longitude').optional({ checkFalsy: true })
    .isFloat({ min: -180, max: 180 }).withMessage('خط الطول غير صحيح').toFloat(),
  body('accuracy').optional({ checkFalsy: true })
    .isFloat({ min: 0, max: 100000 }).withMessage('دقة الموقع غير صحيحة').toFloat(),
];

exports.listVisits = [
  date('from'), date('to'),
  query('status').optional({ checkFalsy: true }).isIn(['scheduled','open','completed','cancelled']).withMessage('حالة الزيارة غير صحيحة'),
  query('type').optional({ checkFalsy: true }).isIn(['scheduled','unscheduled']).withMessage('نوع الزيارة غير صحيح'),
];

exports.createUnscheduledVisit = [
  body('customer_id').isInt({ min: 1 }).withMessage('اختر عميلًا صحيحًا').toInt(),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
  body('client_uuid').isUUID().withMessage('معرّف الطلب مطلوب وغير صحيح'),
  ...locationFields,
];

exports.scheduleVisit = [
  body('rep_id').isInt({ min: 1 }).withMessage('اختر مندوبًا صحيحًا').toInt(),
  body('customer_id').isInt({ min: 1 }).withMessage('اختر عميلًا صحيحًا').toInt(),
  body('scheduled_for').isISO8601({ strict: true, strictSeparator: true }).withMessage('حدد موعدًا صحيحًا'),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
  body('client_uuid').isUUID().withMessage('معرّف الطلب مطلوب وغير صحيح'),
];

exports.rescheduleVisit = [visitId, body('scheduled_for').isISO8601({ strict: true, strictSeparator: true }).withMessage('حدد موعدًا صحيحًا')];
exports.visitId = [visitId];
exports.startVisit = [visitId, ...locationFields];
exports.createCollection = [
  visitId,
  body('customer_id').isInt({ min: 1 }).withMessage('العميل غير صحيح').toInt(),
  body('amount').isDecimal({ decimal_digits: '0,4' }).withMessage('مبلغ التحصيل غير صحيح'),
  body('allocations').isArray({ min: 1, max: 50 }).withMessage('وزع التحصيل على فاتورة واحدة على الأقل'),
  body('allocations.*.invoice_id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح'),
  body('allocations.*.amount').isDecimal({ decimal_digits: '0,4' }).withMessage('مبلغ التخصيص غير صحيح'),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
  body('client_uuid').isUUID().withMessage('معرّف الطلب مطلوب وغير صحيح'),
];
exports.createReturn = [
  visitId,
  body('invoice_id').isInt({ min: 1 }).withMessage('اختر الفاتورة الأصلية').toInt(),
  body('items').isArray({ min: 1, max: 50 }).withMessage('أضف صنفًا مرتجعًا واحدًا على الأقل'),
  body('items.*.invoice_item_id').isInt({ min: 1 }).withMessage('سطر الفاتورة غير صحيح'),
  body('items.*.qty').isFloat({ gt: 0 }).withMessage('كمية المرتجع يجب أن تكون أكبر من صفر'),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
  body('client_uuid').isUUID().withMessage('معرّف الطلب مطلوب وغير صحيح'),
];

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

exports.updateCollection = [
  visitId,
  param('collectionId').isInt({ min: 1 }).withMessage('رقم التحصيل غير صحيح').toInt(),
  body('amount').isDecimal({ decimal_digits: '0,4' }).withMessage('مبلغ التحصيل غير صحيح'),
  body('allocations').isArray({ min: 1, max: 50 }).withMessage('وزع التحصيل على فاتورة واحدة على الأقل'),
  body('allocations.*.invoice_id').isInt({ min: 1 }).withMessage('رقم الفاتورة غير صحيح'),
  body('allocations.*.amount').isDecimal({ decimal_digits: '0,4' }).withMessage('مبلغ التخصيص غير صحيح'),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
];

exports.updateReturn = [
  visitId,
  param('returnId').isInt({ min: 1 }).withMessage('رقم المرتجع غير صحيح').toInt(),
  body('items').isArray({ min: 1, max: 50 }).withMessage('أضف صنفًا مرتجعًا واحدًا على الأقل'),
  body('items.*.invoice_item_id').isInt({ min: 1 }).withMessage('سطر الفاتورة غير صحيح'),
  body('items.*.qty').isFloat({ gt: 0 }).withMessage('كمية المرتجع يجب أن تكون أكبر من صفر'),
  body('notes').optional({ checkFalsy: true }).isString().isLength({ max: 255 }).withMessage('الملاحظات لا تتجاوز 255 حرفًا').trim(),
];
