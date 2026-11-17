const express = require('express');
const router = express.Router();
const cashRemittanceModel = require('../models/cashRemittanceModel');
const cashRemittanceService = require('../services/cashRemittanceService');
const { requireLogin, requireRole } = require('../middleware/auth');

router.get(
  '/cash-remittances',
  requireLogin,
  requireRole('admin', 'accountant', 'rep', 'sales_manager', 'warehouse_manager'),
  async (req, res) => {
    const user = req.session.user;
    const rows = await cashRemittanceModel.list({
      repId: user.role === 'rep' ? user.repId : null,
    });

    res.render('cash_remittances/list', {
      pageTitle: 'التوريدات النقدية',
      active: 'cash_remittances',
      rows,
      role: user.role,
    });
  }
);

router.get('/cash-remittances/new', requireLogin, requireRole('rep'), async (req, res) => {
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

router.post('/cash-remittances', requireLogin, requireRole('rep'), async (req, res) => {
  try {
    const voucherNo = await cashRemittanceService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      amount: req.body.amount,
      notes: req.body.notes,
    });

    req.flash('success', `تم تسجيل التوريد ${voucherNo} في انتظار تأكيد المحاسب`);
    res.redirect('/cash-remittances');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/cash-remittances/new');
  }
});

// المحاسب يؤكد استلام النقدية
router.post(
  '/cash-remittances/:id/confirm',
  requireLogin,
  requireRole('admin', 'accountant'),
  async (req, res) => {
    try {
      await cashRemittanceService.confirm({
        id: req.params.id,
        userId: req.session.user.id,
      });
      req.flash('success', 'تم تأكيد استلام النقدية');
    } catch (err) {
      req.flash('error', 'خطأ: ' + err.message);
    }

    res.redirect('/cash-remittances');
  }
);

module.exports = router;
