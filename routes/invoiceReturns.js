const express = require('express');
const router = express.Router();
const invoiceReturns = require('../controllers/invoiceReturnsController');
const { requireLogin, requireRole } = require('../middleware/auth');

const VIEW_ROLES = ['admin', 'accountant', 'sales_manager', 'rep'];

router.get('/invoice-returns', requireLogin, requireRole(...VIEW_ROLES), invoiceReturns.index);
router.get('/invoice-returns/new', requireLogin, requireRole('rep'), invoiceReturns.newForm);
router.post('/invoice-returns', requireLogin, requireRole('rep'), invoiceReturns.create);
router.get('/invoice-returns/:id', requireLogin, requireRole(...VIEW_ROLES), invoiceReturns.view);

module.exports = router;
