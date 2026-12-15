const express = require('express');
const router = express.Router();
const asyncHandler = require('../../middleware/asyncHandler');
const controller = asyncHandler.wrapController(require('../../controllers/supervisorController'));
const { can } = require('../../middleware/auth');

router.get('/followup', can('rep_daily_followup.view'), controller.apiFollowup);
router.get('/stats', can('sales_stats.view'), controller.apiStats);
router.get('/reps/:repId/statement', can('rep_statement.view'), controller.apiRepStatement);
router.get('/customers/:customerId/statement', can('customer_statement.view'), controller.apiCustomerStatement);
module.exports = router;
