/**
 * JSON API لإقفال يوم المندوب داخل /app.
 * HTTP فقط — كل SQL في models/، والتحقق من الصلاحية والنطاق في controller/.
 */
const express = require('express');
const router = express.Router();
const { can, canAny } = require('../../middleware/auth');
const settlementController = require('../../controllers/settlementsController');

router.get('/meta', can('rep_stocktake.submit'), settlementController.apiMeta);
router.get('/', canAny('rep_stocktake.submit', 'rep_stocktake.review'), settlementController.apiList);
router.get('/:id', canAny('rep_stocktake.submit', 'rep_stocktake.review'), settlementController.apiDetail);
router.post('/', can('rep_stocktake.submit'), settlementController.apiCreate);

module.exports = router;
