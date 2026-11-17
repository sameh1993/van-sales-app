const express = require('express');
const router = express.Router();
const invoices = require('../controllers/invoicesController');
const { requireLogin, requireRole } = require('../middleware/auth');

const repOnly = [requireLogin, requireRole('rep')];

router.get('/invoices', ...repOnly, invoices.index);
router.get('/invoices/new', ...repOnly, invoices.newForm);
router.post('/invoices', ...repOnly, invoices.create);

module.exports = router;
