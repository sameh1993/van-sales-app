/**
 * إقفال يوم المندوب داخل /app — ملخص وتثبيت فقط (لا تسوية ولا تعديل أرصدة).
 * HTTP فقط — كل SQL في models/dayCloseModel.js.
 */
const express = require('express');
const router = express.Router();
const { can, canAny } = require('../../middleware/auth');
const controller = require('../../controllers/dayClosesController');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get(
  '/rep/:repId',
  canAny('day_close.create', 'rep_stocktake.review', 'cash_transfer.confirm'),
  wrap(controller.get),
);
router.post(
  '/rep/:repId/close',
  can('day_close.create'),
  wrap(controller.close),
);

module.exports = router;
