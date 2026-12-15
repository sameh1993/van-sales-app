const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const invoices = asyncHandler.wrapController(require('../controllers/invoicesController'));
const { requireLogin, can } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validation');
const { createSsrInvoice } = require('../scripts/validators/invoiceValidator');

const repOnly = [requireLogin, can('invoice.view')];

router.get('/', ...repOnly, invoices.index);
router.get('/new', ...repOnly, invoices.newForm);
router.post('/', requireLogin, can('invoice.create'), createSsrInvoice, handleValidation({ redirectTo: '/invoices/new' }), invoices.create);
router.post('/:id/cancel', requireLogin, can('invoice.create'), invoices.cancel);

module.exports = router;
