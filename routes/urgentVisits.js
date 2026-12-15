const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const controller = asyncHandler.wrapController(require('../controllers/urgentVisitsController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('urgent_visit.assign'), controller.index);
router.post('/', requireLogin, can('urgent_visit.assign'), controller.create);

module.exports = router;
