/**
 * JSON API للتسوية (جرد بضاعة المندوب + مطابقة خزنته).
 * 1.13.9: التسوية ليست من المندوب — أمين المخزن (rep_stocktake.review)
 * والمحاسب (cash_transfer.confirm) فقط. إقفال المندوب ملخص في /api/day-close.
 * HTTP فقط — كل SQL في models/، والتحقق من الصلاحية والنطاق في controller/.
 */
const express = require('express');
const router = express.Router();
const { canAny } = require('../../middleware/auth');
const settlementController = require('../../controllers/settlementsController');

const SETTLEMENT_PERMISSIONS = ['rep_stocktake.review', 'cash_transfer.confirm'];

router.get('/reps', canAny(...SETTLEMENT_PERMISSIONS), settlementController.apiReps);
router.get('/meta', canAny(...SETTLEMENT_PERMISSIONS), settlementController.apiMeta);
router.get('/', canAny(...SETTLEMENT_PERMISSIONS), settlementController.apiList);
router.get('/:id', canAny(...SETTLEMENT_PERMISSIONS), settlementController.apiDetail);
router.post('/', canAny(...SETTLEMENT_PERMISSIONS), settlementController.apiCreate);

module.exports = router;
