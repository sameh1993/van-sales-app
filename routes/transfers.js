const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const transfers = asyncHandler.wrapController(require('../controllers/transfersController'));
const { requireLogin, can } = require('../middleware/auth');

router.get('/', requireLogin, can('transfer.view'), transfers.index);
router.get('/new', requireLogin, can('transfer.create'), transfers.newForm);
router.post('/', requireLogin, can('transfer.create'), transfers.create);

module.exports = router;
