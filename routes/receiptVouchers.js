const express = require('express');
const router = express.Router();
const receiptVouchers = require('../controllers/receiptVouchersController');
const { requireLogin, requireRole } = require('../middleware/auth');

const ROLES = ['admin', 'warehouse_keeper', 'warehouse_manager'];

router.get('/receipt-vouchers', requireLogin, requireRole(...ROLES), receiptVouchers.index);
router.get('/receipt-vouchers/new', requireLogin, requireRole(...ROLES), receiptVouchers.newForm);
router.post('/receipt-vouchers', requireLogin, requireRole(...ROLES), receiptVouchers.create);

module.exports = router;
