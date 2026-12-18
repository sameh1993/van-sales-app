const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const openingBalances = asyncHandler.wrapController(require('../controllers/openingBalancesController'));
const { requireLogin, can } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validation');
const { createOpeningBalance } = require('../scripts/validators/openingBalanceValidator');

router.get('/', requireLogin, can('opening_balance.manage'), openingBalances.index);
router.get('/new', requireLogin, can('opening_balance.manage'), openingBalances.newForm);
router.post('/', requireLogin, can('opening_balance.manage'), createOpeningBalance, handleValidation({ redirectTo: '/opening-balances/new' }), openingBalances.create);
router.get('/:id', requireLogin, can('opening_balance.manage'), openingBalances.show);
router.post('/:id/post', requireLogin, can('opening_balance.manage'), openingBalances.post);

module.exports = router;
