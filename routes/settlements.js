const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const settlements = asyncHandler.wrapController(require('../controllers/settlementsController'));
const { requireLogin, canAny } = require('../middleware/auth');

// 1.13.9: التسوية لأمين المخزن والمحاسب فقط، ليست للمندوب.
const SETTLEMENT_PERMISSIONS = ['rep_stocktake.review', 'cash_transfer.confirm'];

router.get(
  '/',
  requireLogin,
  canAny(...SETTLEMENT_PERMISSIONS),
  settlements.index
);
router.get('/new', requireLogin, canAny(...SETTLEMENT_PERMISSIONS), settlements.newForm);
router.post('/', requireLogin, canAny(...SETTLEMENT_PERMISSIONS), settlements.create);
router.get(
  '/:id',
  requireLogin,
  canAny(...SETTLEMENT_PERMISSIONS),
  settlements.view
);

module.exports = router;
