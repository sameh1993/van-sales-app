const express = require('express');
const router = express.Router();
const forecastModel = require('../models/forecastModel');
const itemModel = require('../models/itemModel');
const forecastService = require('../services/forecastService');
const { requireLogin, requireRole } = require('../middleware/auth');

// قائمة الفوركاست
router.get('/forecasts', requireLogin, async (req, res) => {
  const user = req.session.user;
  const rows = await forecastModel.list({
    repId: user.role === 'rep' ? user.repId : null,
  });

  res.render('forecasts/list', {
    pageTitle: 'الفوركاست',
    active: 'forecasts',
    rows,
    role: user.role,
  });
});

// فورم اقتراح فوركاست جديد (مندوب)
router.get('/forecasts/new', requireLogin, requireRole('rep'), async (req, res) => {
  const repId = req.session.user.repId;
  const [items, carried] = await Promise.all([
    itemModel.findActive(),
    forecastService.carriedMap(null, repId),
  ]);

  res.render('forecasts/new', { pageTitle: 'فوركاست جديد', active: 'forecasts', items, carried });
});

router.post('/forecasts', requireLogin, requireRole('rep'), async (req, res) => {
  try {
    await forecastService.create({
      repId: req.session.user.repId,
      forecastDate: req.body.forecast_date,
      itemIds: req.body.item_id,
      proposedQtys: req.body.proposed_qty,
    });

    req.flash('success', 'تم إرسال الفوركاست للمراجعة');
    res.redirect('/forecasts');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/forecasts/new');
  }
});

// عرض تفاصيل فوركاست + اعتماد (مدير)
router.get('/forecasts/:id', requireLogin, async (req, res) => {
  const user = req.session.user;

  if (user.role === 'rep') {
    const own = await forecastModel.findOwnRep(req.params.id);
    if (!own || own.rep_id !== user.repId) {
      req.flash('error', 'ليس لديك صلاحية لعرض هذا الفوركاست');
      return res.redirect('/forecasts');
    }
  }

  const forecast = await forecastModel.findDetail(req.params.id);
  if (!forecast) return res.redirect('/forecasts');

  const items = await forecastModel.items(req.params.id);
  res.render('forecasts/view', {
    pageTitle: 'فوركاست #' + forecast.id,
    active: 'forecasts',
    forecast,
    items,
    role: user.role,
  });
});

// اعتماد الفوركاست -> تحويله لإذن صرف Draft من الرئيسي لمخزن المندوب
router.post(
  '/forecasts/:id/approve',
  requireLogin,
  requireRole('admin', 'warehouse_manager'),
  async (req, res) => {
    try {
      const { voucherNo, issueVoucherId } = await forecastService.approve({
        forecastId: req.params.id,
        userId: req.session.user.id,
        itemIds: req.body.item_id,
        approvedQtys: req.body.approved_qty,
      });

      req.flash('success', `تم اعتماد الفوركاست وتحويله لإذن صرف ${voucherNo}`);
      res.redirect('/issue-vouchers/' + issueVoucherId);
    } catch (err) {
      console.error(err);
      req.flash('error', 'خطأ: ' + err.message);
      res.redirect('/forecasts/' + req.params.id);
    }
  }
);

router.post(
  '/forecasts/:id/reject',
  requireLogin,
  requireRole('admin', 'warehouse_manager'),
  async (req, res) => {
    await forecastService.reject({ forecastId: req.params.id, userId: req.session.user.id });
    req.flash('success', 'تم رفض الفوركاست');
    res.redirect('/forecasts');
  }
);

module.exports = router;
