const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const settlements = asyncHandler.wrapController(require('../controllers/settlementsController'));
const { requireLogin, can, canAny } = require('../middleware/auth');

router.get(
  '/',
  requireLogin,
  canAny('rep_stocktake.submit', 'rep_stocktake.review'),
  settlements.index
);
router.get('/new', requireLogin, can('rep_stocktake.submit'), settlements.newForm);
router.post('/', requireLogin, can('rep_stocktake.submit'), settlements.create);
router.get(
  '/:id',
  requireLogin,
  canAny('rep_stocktake.submit', 'rep_stocktake.review'),
  settlements.view
);

module.exports = router;
