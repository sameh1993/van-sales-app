const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const issueVouchers = asyncHandler.wrapController(require('../controllers/issueVouchersController'));
const { requireLogin, can } = require('../middleware/auth');

// إدارة الأذون (أمين المخزن / محاسب)
router.get('/', requireLogin, can('issue_voucher.view'), issueVouchers.index);
// لازم قبل /:id عشان ما يتفسّرش كمعرّف إذن
router.get(
  '/in-transit',
  requireLogin,
  can('issue_voucher.view'),
  issueVouchers.inTransit
);
router.get('/:id', requireLogin, can('issue_voucher.view'), issueVouchers.view);
router.post(
  '/:id/issue',
  requireLogin,
  can('issue_voucher.approve'),
  issueVouchers.issue
);

// قبول/رفض إذن الصرف المعلق بين المخزن والمندوب (للمندوب فقط)
router.post(
  '/:id/accept',
  requireLogin,
  can('issue_voucher.accept'),
  issueVouchers.accept
);
router.post(
  '/:id/reject',
  requireLogin,
  can('issue_voucher.reject'),
  issueVouchers.reject
);

module.exports = router;
