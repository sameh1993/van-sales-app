const express = require('express');
const router = express.Router();
const transfers = require('../controllers/transfersController');
const { requireLogin, requireRole } = require('../middleware/auth');

const ROLES = ['admin', 'warehouse_manager', 'warehouse_keeper'];

router.get('/transfers', requireLogin, requireRole(...ROLES), transfers.index);
router.get('/transfers/new', requireLogin, requireRole(...ROLES), transfers.newForm);
router.post('/transfers', requireLogin, requireRole(...ROLES), transfers.create);

module.exports = router;
