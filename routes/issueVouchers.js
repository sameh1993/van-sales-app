const express = require('express');
const router = express.Router();
const issueVouchers = require('../controllers/issueVouchersController');
const { requireLogin, requireRole } = require('../middleware/auth');

const VIEW_ROLES = ['admin', 'warehouse_manager', 'warehouse_keeper'];

router.get('/issue-vouchers', requireLogin, requireRole(...VIEW_ROLES), issueVouchers.index);
router.get('/issue-vouchers/:id', requireLogin, requireRole(...VIEW_ROLES), issueVouchers.view);
router.post(
  '/issue-vouchers/:id/issue',
  requireLogin,
  requireRole('admin', 'warehouse_keeper'),
  issueVouchers.issue
);

module.exports = router;
