const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const repTransfers = asyncHandler.wrapController(require('../controllers/repTransfersController'));
const { requireLogin, can } = require('../middleware/auth');

// إدارة التحويلات بين مندوبين (U5)
router.get('/', requireLogin, can('rep_transfer.view'), repTransfers.index);
router.get('/new', requireLogin, can('rep_transfer.create'), repTransfers.newForm);
router.get('/reps/:repId/stock', requireLogin, can('rep_transfer.create'), repTransfers.repStock);
router.post('/', requireLogin, can('rep_transfer.create'), repTransfers.create);
router.get('/:id', requireLogin, can('rep_transfer.view'), repTransfers.view);
router.post('/:id/confirm', requireLogin, can('rep_transfer.confirm'), repTransfers.confirm);
router.post('/:id/cancel', requireLogin, can('rep_transfer.cancel'), repTransfers.cancel);

module.exports = router;
