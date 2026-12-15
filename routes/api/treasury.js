/**
 * API خزنة المندوب لتطبيق /app.
 * HTTP فقط — كل الاستعلامات في models/treasuryModel.js.
 */
const express = require('express');
const router = express.Router();
const treasuriesController = require('../../controllers/treasuriesController');
const { can } = require('../../middleware/auth');

router.get('/', can('treasury.view'), treasuriesController.apiView);

module.exports = router;
