const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const returnVouchers = asyncHandler.wrapController(require('../controllers/returnVouchersController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('return_voucher.view'), returnVouchers.index);
router.get('/new', requireLogin, can('return_voucher.create'), returnVouchers.newForm);
router.post('/', requireLogin, can('return_voucher.create'), returnVouchers.create);

module.exports = router;
