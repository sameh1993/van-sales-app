/**
 * API التوريد النقدي: المندوب يطلب، والمحاسب يؤكد الاستلام.
 * كل المنطق والترحيل في models/cashRemittanceModel.js — لا SQL هنا.
 */
const express = require('express');
const router = express.Router();
const cashRemittancesController = require('../../controllers/cashRemittancesController');
const { can, canAny } = require('../../middleware/auth');

const viewAccess = canAny('cash_transfer.request', 'cash_transfer.confirm');

router.get('/meta', can('cash_transfer.request'), cashRemittancesController.apiMeta);
router.get('/', viewAccess, cashRemittancesController.apiList);
router.post('/', can('cash_transfer.request'), cashRemittancesController.apiCreate);
router.get('/:id', viewAccess, cashRemittancesController.apiDetail);
router.post('/:id/confirm', can('cash_transfer.confirm'), cashRemittancesController.apiConfirm);

module.exports = router;
