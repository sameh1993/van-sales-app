const express = require('express');
const router = express.Router();
const treasuries = require('../controllers/treasuriesController');
const { requireLogin, requireRole } = require('../middleware/auth');

router.get('/treasuries', requireLogin, treasuries.index);
router.get('/treasuries/:id', requireLogin, treasuries.view);
router.post(
  '/treasuries/:id/close',
  requireLogin,
  requireRole('admin', 'accountant', 'rep'),
  treasuries.closeDaily
);

module.exports = router;
