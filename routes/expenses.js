const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const expenses = asyncHandler.wrapController(require('../controllers/cashExpensesController'));
const { requireLogin, can } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validation');
const { createCashExpense, cancelCashExpense } = require('../scripts/validators/cashExpenseValidator');

router.get('/', requireLogin, can('cash_expense.view'), expenses.list);
router.get('/new', requireLogin, can('cash_expense.create'), expenses.newForm);
router.post('/', requireLogin, can('cash_expense.create'), createCashExpense, handleValidation({ redirectTo: '/expenses/new' }), expenses.create);
router.get('/:id', requireLogin, can('cash_expense.view'), expenses.show);
router.post('/:id/cancel', requireLogin, can('cash_expense.create'), cancelCashExpense, handleValidation({ redirectTo: (req) => `/expenses/${req.params.id}` }), expenses.cancel);

module.exports = router;
