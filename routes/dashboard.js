const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const dashboard = asyncHandler.wrapController(require('../controllers/dashboardController'));
const { requireLogin } = require('../middleware/auth');

router.get('/dashboard', requireLogin, dashboard.index);
router.get('/', requireLogin, dashboard.redirectToDashboard);

module.exports = router;
