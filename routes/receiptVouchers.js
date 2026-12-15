const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const receiptVouchers = asyncHandler.wrapController(require('../controllers/receiptVouchersController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('receipt_voucher.view'), receiptVouchers.index);
router.get('/new', requireLogin, can('receipt_voucher.create'), receiptVouchers.newForm);
router.post('/', requireLogin, can('receipt_voucher.create'), receiptVouchers.create);

module.exports = router;
