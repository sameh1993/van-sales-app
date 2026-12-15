const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const controller = asyncHandler.wrapController(require('../controllers/supervisorController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('rep_daily_followup.view'), controller.page);
module.exports = router;
