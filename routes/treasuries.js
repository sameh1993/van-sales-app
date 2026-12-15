const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const treasuries = asyncHandler.wrapController(require('../controllers/treasuriesController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('treasury.view'), treasuries.index);
router.get('/:id', requireLogin, can('treasury.view'), treasuries.view);
router.post(
  '/:id/close',
  requireLogin,
  can('treasury.view'),
  treasuries.closeDaily
);

module.exports = router;
