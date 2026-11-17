const express = require('express');
const router = express.Router();
const settlements = require('../controllers/settlementsController');
const { requireLogin, requireRole } = require('../middleware/auth');

router.get('/settlements', requireLogin, settlements.index);
router.get('/settlements/new', requireLogin, requireRole('rep'), settlements.newForm);
router.post('/settlements', requireLogin, requireRole('rep'), settlements.create);
router.get('/settlements/:id', requireLogin, settlements.view);

module.exports = router;
