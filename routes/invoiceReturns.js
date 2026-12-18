const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const invoiceReturns = asyncHandler.wrapController(require('../controllers/invoiceReturnsController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('invoice_return.view'), invoiceReturns.index);
router.get('/new', requireLogin, can('invoice_return.create'), invoiceReturns.newForm);
router.post('/', requireLogin, can('invoice_return.create'), invoiceReturns.create);
router.get('/:id/edit', requireLogin, can('invoice_return.update'), invoiceReturns.editForm);
router.put('/:id', requireLogin, can('invoice_return.update'), invoiceReturns.update);
router.post('/:id/cancel', requireLogin, can('invoice_return.create'), invoiceReturns.cancel);
router.get('/:id', requireLogin, can('invoice_return.view'), invoiceReturns.view);

module.exports = router;
