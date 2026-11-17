const express = require('express');
const router = express.Router();
const returnVouchers = require('../controllers/returnVouchersController');
const { requireLogin, requireRole } = require('../middleware/auth');

const ROLES = ['admin', 'warehouse_keeper', 'warehouse_manager'];

router.get('/return-vouchers', requireLogin, requireRole(...ROLES), returnVouchers.index);
router.get('/return-vouchers/new', requireLogin, requireRole(...ROLES), returnVouchers.newForm);
router.post('/return-vouchers', requireLogin, requireRole(...ROLES), returnVouchers.create);

module.exports = router;
