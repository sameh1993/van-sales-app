const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const cashReceipts = asyncHandler.wrapController(require('../controllers/cashReceiptsController'));
const { requireLogin, can } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validation');
const { createCashReceipt, cancelCashReceipt } = require('../scripts/validators/cashReceiptValidator');

router.get('/', requireLogin, can('cash_receipt.view'), cashReceipts.list);
router.get('/new', requireLogin, can('cash_receipt.create'), cashReceipts.newForm);
router.post('/', requireLogin, can('cash_receipt.create'), createCashReceipt, handleValidation({ redirectTo: '/cash-receipts/new' }), cashReceipts.create);
router.get('/:id', requireLogin, can('cash_receipt.view'), cashReceipts.show);
router.post('/:id/cancel', requireLogin, can('cash_receipt.create'), cancelCashReceipt, handleValidation({ redirectTo: (req) => `/cash-receipts/${req.params.id}` }), cashReceipts.cancel);

module.exports = router;
