const express = require('express');
const router = express.Router();
const visitModel = require('../models/visitModel');
const visitService = require('../services/visitService');
const { requireLogin, requireRole } = require('../middleware/auth');

const ROLES = ['admin', 'sales_manager', 'rep'];

// قائمة الزيارات: المندوب يشوف زياراته بس
router.get('/visits', requireLogin, requireRole(...ROLES), async (req, res) => {
  const user = req.session.user;
  const rows = await visitModel.list({
    repId: user.role === 'rep' ? user.repId : null,
  });

  res.render('visits/list', {
    pageTitle: 'زيارات العملاء',
    active: 'visits',
    rows,
    role: user.role,
  });
});

// فتح زيارة جديدة (مندوب)
router.get('/visits/new', requireLogin, requireRole('rep'), async (req, res) => {
  const form = await visitService.formData(req.session.user.repId);
  res.render('visits/new', {
    pageTitle: 'زيارة جديدة',
    active: 'visits',
    ...form,
  });
});

router.post('/visits', requireLogin, requireRole('rep'), async (req, res) => {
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
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/visits/new');
  }
});

// تفاصيل زيارة + الفواتير والمرتجعات المرتبطة بيها
router.get('/visits/:id', requireLogin, requireRole(...ROLES), async (req, res) => {
  const user = req.session.user;
  const data = await visitService.detail(req.params.id);
  if (!data) return res.redirect('/visits');

  if (user.role === 'rep' && data.visit.rep_id !== user.repId) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذه الزيارة');
    return res.redirect('/visits');
  }

  res.render('visits/view', {
    pageTitle: 'زيارة ' + data.visit.visit_no,
    active: 'visits',
    visit: data.visit,
    invoices: data.invoices,
    returns: data.returns,
    role: user.role,
  });
});

// قفل الزيارة
router.post('/visits/:id/close', requireLogin, requireRole(...ROLES), async (req, res) => {
  try {
    await visitService.close({
      visitId: req.params.id,
      repId: req.session.user.repId,
      userRole: req.session.user.role,
    });
    req.flash('success', 'تم قفل الزيارة');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/visits/' + req.params.id);
});

// إلغاء الزيارة (لو مفيش فواتير أو مرتجعات)
router.post('/visits/:id/cancel', requireLogin, requireRole(...ROLES), async (req, res) => {
  try {
    await visitService.cancel({
      visitId: req.params.id,
      repId: req.session.user.repId,
      userRole: req.session.user.role,
    });
    req.flash('success', 'تم إلغاء الزيارة');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/visits/' + req.params.id);
});

module.exports = router;
