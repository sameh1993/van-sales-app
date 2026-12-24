const express = require('express');
const router = express.Router();
const visitsController = require('../controllers/visitsController');
const { requireLogin, can } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');

/**
 * POST /visits/:id/collections
 * تسجيل تحصيل على فواتير المندوب الحالي فقط.
 * التقييد بـ rep_id داخل الموديل، فلا تظهر فواتير مندوب سابق.
 */
router.post('/:id/collections', requireLogin, can('visit.create'), asyncHandler(visitsController.createCollection));

module.exports = router;
