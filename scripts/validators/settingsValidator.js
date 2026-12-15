const { body } = require('express-validator');

const effectiveFrom = () => body('effective_from')
  .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('تاريخ السريان غير صحيح').bail().custom((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error('تاريخ السريان غير صحيح');
    return true;
  });

exports.updateVisitSettings = [
  body('visit_modes').isIn(['both', 'scheduled_only', 'unscheduled_only', 'disabled']).withMessage('اختر وضع الزيارات من الخيارات المتاحة'),
  effectiveFrom(),
];

exports.updateGeofenceSettings = [
  body('visit_geofence_enabled').optional({ checkFalsy: true }).isIn(['0', '1']).withMessage('قيمة تفعيل النطاق غير صحيحة'),
  body('visit_geofence_radius_m').isInt({ min: 10, max: 5000 }).withMessage('نطاق الزيارة يجب أن يكون بين 10 و5000 متر').toInt(),
  effectiveFrom(),
];
