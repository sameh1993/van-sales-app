const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const issueVouchers = asyncHandler.wrapController(require('../controllers/issueVouchersController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('issue_voucher.view'), issueVouchers.index);
router.get('/:id', requireLogin, can('issue_voucher.view'), issueVouchers.view);
router.post(
  '/:id/issue',
  requireLogin,
  can('issue_voucher.approve'),
  issueVouchers.issue
);

module.exports = router;
