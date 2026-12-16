/**
 * JSON API لتطبيق /app (Vue + Quasar).
 * HTTP فقط — كل البيانات من models/ وservices/، وصفر SQL هنا.
 */
const express = require('express');
const router = express.Router();
const { requireApiLogin, can } = require('../../middleware/auth');
const dashboardController = require('../../controllers/dashboardController');
const { handleValidation } = require('../../middleware/validation');
const { listApiCustomerDebts } = require('../../scripts/validators/invoiceValidator');
const authorizationModel = require('../../models/authorizationModel');
const settingsModel = require('../../models/settingsModel');

router.get('/csrf', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ csrfToken: req.session.csrfToken });
});

router.get('/offline/config', async (req, res, next) => {
  try { res.json({ enabled: (await settingsModel.getSetting(null, 'offline_mode_enabled') || '0') === '1' }); }
  catch (err) { next(err); }
});

router.use(requireApiLogin);

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid', { path: '/' });
    return res.status(204).end();
  });
});

// بيانات المستخدم الحالي + صلاحيته — نبض التطبيق بعد كل تحميل
router.get('/me', async (req, res, next) => {
  try {
  const user = req.session.user;
  const authorization = await authorizationModel.getUserAuthorization(user.id);
  res.json({
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      permissions: user.permissions || [],
      repId: user.repId || null,
      warehouseId: user.warehouseId || null,
      treasuryId: user.treasuryId || null,
      visitScheduleScopes: (authorization.grants['visit.schedule'] || []).map((grant) => grant.scope),
    },
  });
  } catch (error) { next(error); }
});

router.get(
  '/home',
  can('car_balance.view'),
  can('treasury.view'),
  can('invoice.view'),
  dashboardController.fieldHome,
);
router.get(
  '/customer-debts',
  can('customer_debt.view'),
  listApiCustomerDebts,
  handleValidation(),
  dashboardController.fieldCustomerDebts,
);

router.use('/forecasts', require('./forecasts'));
router.use('/visits', require('./visits'));
router.use('/treasury', require('./treasury'));
router.use('/invoices', require('./invoices'));
router.use('/urgent-visits', require('./urgentVisits'));
router.use('/settlements', require('./settlements'));
router.use('/cash-remittances', require('./cashRemittances'));
router.use('/supervisor', require('./supervisor'));
router.use('/batches', require('./batches'));

// مخزون مندوب لنموذج تحويل بين مندوبين (U5)
router.get('/reps/:repId/stock', async (req, res, next) => {
  try {
    const repTransferModel = require('../../models/repTransferModel');
    const stock = await repTransferModel.getRepStock(req.params.repId);
    res.json(stock);
  } catch (err) { next(err); }
});

module.exports = router;
