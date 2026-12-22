const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const issueVouchers = asyncHandler.wrapController(require('../controllers/issueVouchersController'));
const { requireLogin, can } = require('../middleware/auth');

// إدارة الأذون (مدير المخزن / أمين المخزن)
router.get('/', requireLogin, can('issue_voucher.view'), issueVouchers.index);
router.get('/new', requireLogin, can('issue_voucher.create'), issueVouchers.newForm);
router.post('/', requireLogin, can('issue_voucher.create'), issueVouchers.create);
// لازم قبل /:id عشان ما يتفسّرش كمعرّف إذن
router.get('/:id/edit', requireLogin, can('issue_voucher.edit'), issueVouchers.editForm);
router.put('/:id', requireLogin, can('issue_voucher.edit'), issueVouchers.update);
router.get('/:id', requireLogin, can('issue_voucher.view'), issueVouchers.view);
router.post(
  '/:id/issue',
  requireLogin,
  can('issue_voucher.approve'),
  issueVouchers.issue
);

// تأكيد/إلغاء إذن الصرف المعلق (للمندوب المعني فقط)
router.post(
  '/:id/confirm',
  requireLogin,
  can('issue_voucher.confirm'),
  issueVouchers.confirm
);
router.post(
  '/:id/cancel',
  requireLogin,
  can('issue_voucher.cancel'),
  issueVouchers.cancel
);

module.exports = router;
