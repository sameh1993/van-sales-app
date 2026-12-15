const express = require('express');
const router = express.Router();
const cashRemittanceModel = require('../models/cashRemittanceModel');
const cashRemittanceService = require('../services/cashRemittanceService');
const authorizationModel = require('../models/authorizationModel');
const { requireLogin, can, canAny } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const { safeMessage } = asyncHandler;

router.get(
  '/',
  requireLogin,
  canAny('cash_transfer.request', 'cash_transfer.confirm'),
  async (req, res) => {
    const user = req.session.user;
    const canConfirm = authorizationModel.hasPermission(req.authorization, 'cash_transfer.confirm');
    const canRequest = authorizationModel.hasPermission(req.authorization, 'cash_transfer.request');
    let rows = [];
    if (canConfirm) {
      const scope = authorizationModel.allowedRepIds(req.authorization, 'cash_transfer.confirm');
      rows = await cashRemittanceModel.list(scope === null ? {} : { repIds: scope });
    } else if (canRequest && user.repId) {
      rows = await cashRemittanceModel.list({ repId: user.repId });
    }

    res.render('cash_remittances/list', {
      pageTitle: 'التوريدات النقدية',
      active: 'cash_remittances',
      rows,
      canRequest,
      canConfirm,
    });
  }
);

router.get('/new', requireLogin, can('cash_transfer.request'), async (req, res) => {
  const treasury = await cashRemittanceService.formData(req.session.user.repId);
  if (!treasury) {
    req.flash('error', 'خزنة المندوب غير موجودة');
    return res.redirect('/cash-remittances');
  }

  res.render('cash_remittances/new', {
    pageTitle: 'توريد نقدية',
    active: 'cash_remittances',
    treasury,
  });
});

router.post('/', requireLogin, can('cash_transfer.request'), async (req, res) => {
  try {
    const { voucherNo } = await cashRemittanceService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      amount: req.body.amount,
      notes: req.body.notes,
    });

    req.flash('success', `تم تسجيل التوريد ${voucherNo} في انتظار تأكيد المحاسب`);
    res.redirect('/cash-remittances');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/cash-remittances/new');
  }
});

// المحاسب يؤكد استلام النقدية
router.post(
  '/:id/confirm',
  requireLogin,
  can('cash_transfer.confirm'),
  async (req, res) => {
    try {
      await cashRemittanceService.confirm({
        id: req.params.id,
        userId: req.session.user.id,
        receivedAmount: req.body.received_amount,
      });
      req.flash('success', 'تم تأكيد استلام النقدية');
    } catch (err) {
      req.flash('error', safeMessage(err));
    }

    res.redirect('/cash-remittances');
  }
);

module.exports = asyncHandler.wrapRouter(router);
