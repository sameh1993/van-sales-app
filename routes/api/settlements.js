/**
 * API التسوية اليومية للمندوب (جرد المخزن + مطابقة الخزنة).
 * كل المنطق والترحيل في models/settlementModel.js — لا SQL هنا.
 */
const express = require('express');
const router = express.Router();
const settlementsController = require('../../controllers/settlementsController');
const { can, canAny } = require('../../middleware/auth');

const viewAccess = canAny('rep_stocktake.submit', 'rep_stocktake.review');

router.get('/meta', viewAccess, settlementsController.apiMeta);
router.get('/', viewAccess, settlementsController.apiList);
router.post('/', can('rep_stocktake.submit'), settlementsController.apiCreate);
router.get('/:id', viewAccess, settlementsController.apiDetail);

module.exports = router;
