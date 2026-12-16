const express = require('express');
const router = express.Router();
const visitModel = require('../models/visitModel');
const visitService = require('../services/visitService');
const { requireLogin, can, canAny } = require('../middleware/auth');
const authorizationModel = require('../models/authorizationModel');
const asyncHandler = require('../middleware/asyncHandler');
const { safeMessage } = asyncHandler;
const visitsController = require('../controllers/visitsController');
const visitValidation = require('../scripts/validators/visitValidator');
const { handleValidation } = require('../middleware/validation');

// إدارة الجدول للإدارة المصرح لها، وتنفيذ الزيارات للمندوب.
router.get('/', requireLogin, canAny('visit.create', 'visit.schedule'), asyncHandler(visitsController.list));

router.get('/schedule/new', requireLogin, can('visit.schedule'), asyncHandler(async (req, res, next) => {
  const modes = await require('../models/settingsModel').getSetting(null, 'visit_modes') || 'both';
  if (!['both', 'scheduled_only'].includes(modes)) { req.flash('error', 'الزيارات المجدولة موقوفة من إعدادات النظام'); return res.redirect('/visits'); }
  return visitsController.newSchedule(req, res, next);
}));
router.post('/schedule', requireLogin, can('visit.schedule'), visitValidation.scheduleVisit, handleValidation({ redirectTo: '/visits/schedule/new' }), asyncHandler(visitsController.createSchedule));
router.post('/:id/schedule', requireLogin, can('visit.schedule'), visitValidation.rescheduleVisit, handleValidation({ redirectTo: '/visits' }), asyncHandler(visitsController.reschedule));
router.post('/:id/start', requireLogin, can('visit.create'), visitValidation.visitId, handleValidation({ redirectTo: '/visits' }), asyncHandler(visitsController.start));

// فتح زيارة جديدة (مندوب)
router.get('/new', requireLogin, can('visit.create'), async (req, res) => {
  const form = await visitService.formData(req.session.user.repId);
  res.render('visits/new', {
    pageTitle: 'زيارة جديدة',
    active: 'visits',
    ...form,
  });
});

router.post('/', requireLogin, can('visit.create'), async (req, res) => {
  try {
    const { id, created } = await visitService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      customerId: req.body.customer_id,
      visitDate: req.body.visit_date,
      notes: req.body.notes,
    });

    req.flash(
      'success',
      created
        ? 'تم فتح زيارة جديدة، تقدر تسجل الفاتورة والمرتجع عليها'
        : 'فيه زيارة مفتوحة لنفس العميل النهاردة، فتحناها لك'
    );
    res.redirect('/visits/' + id);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/visits/new');
  }
});

// تفاصيل زيارة + الفواتير والمرتجعات المرتبطة بيها
router.get('/:id', requireLogin, canAny('visit.create', 'visit.schedule'), async (req, res) => {
  const user = req.session.user;
  const data = await visitService.detail(req.params.id);
  if (!data) return res.redirect('/visits');

  const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
  if (allowedRepIds !== null && !allowedRepIds.includes(Number(data.visit.rep_id))) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذه الزيارة');
    return res.redirect('/visits');
  }

  res.render('visits/view', {
    pageTitle: 'زيارة ' + data.visit.visit_no,
    active: 'visits',
    visit: data.visit,
    invoices: data.invoices,
    returns: data.returns,
    openInvoices: data.openInvoices,
    totalOutstanding: data.openInvoices?.reduce((sum, inv) => sum + Number(inv.remaining_amount || 0), 0) || 0,
    role: user.role,
    canSchedule: res.locals.can('visit.schedule'),
  });
});

// قفل الزيارة
router.post('/:id/close', requireLogin, can('visit.create'), async (req, res) => {
  try {
    await visitService.close({
      visitId: req.params.id,
      repId: req.session.user.repId,
      userId: req.session.user.id,
      allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'visit.create'),
    });
    req.flash('success', 'تم قفل الزيارة');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }

  res.redirect('/visits/' + req.params.id);
});

// إلغاء الزيارة (لو مفيش فواتير أو مرتجعات)
router.post('/:id/cancel', requireLogin, canAny('visit.create', 'visit.schedule'), async (req, res) => {
  try {
    await visitService.cancel({
      visitId: req.params.id,
      repId: req.session.user.repId,
      allowedRepIds: authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']),
    });
    req.flash('success', 'تم إلغاء الزيارة');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }

  res.redirect('/visits/' + req.params.id);
});

router.use(require('./collections'));

module.exports = asyncHandler.wrapRouter(router);
