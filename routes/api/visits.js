const express = require('express');
const router = express.Router();
const controller = require('../../controllers/visitsApiController');
const { can, canAny } = require('../../middleware/auth');
const { handleValidation } = require('../../middleware/validation');
const {
  listVisits, createUnscheduledVisit, scheduleVisit, rescheduleVisit, visitId, startVisit,
  createCollection, createReturn,
} = require('../../scripts/validators/visitValidator');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/', canAny('visit.create', 'visit.schedule'), listVisits, handleValidation(), wrap(controller.list));
router.get('/options', canAny('visit.create', 'visit.schedule'), wrap(controller.options));
router.post('/', can('visit.create'), createUnscheduledVisit, handleValidation(), wrap(controller.createUnscheduled));
router.post('/schedule', can('visit.schedule'), scheduleVisit, handleValidation(), wrap(controller.schedule));
router.put('/:id/schedule', can('visit.schedule'), rescheduleVisit, handleValidation(), wrap(controller.reschedule));
router.get('/:id', canAny('visit.create', 'visit.schedule'), visitId, handleValidation(), wrap(controller.detail));
router.post('/:id/start', can('visit.create'), startVisit, handleValidation(), wrap(controller.start));
router.post('/:id/close', can('visit.create'), visitId, handleValidation(), wrap(controller.close));
router.post('/:id/cancel', canAny('visit.create', 'visit.schedule'), visitId, handleValidation(), wrap(controller.cancel));
router.post('/:id/collections', can('visit.create'), createCollection, handleValidation(), wrap(controller.createCollection));
router.post('/:id/returns', can('visit.create'), createReturn, handleValidation(), wrap(controller.createReturn));

module.exports = router;
