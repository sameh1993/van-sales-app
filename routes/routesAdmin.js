const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const { requireLogin, can, canAny } = require('../middleware/auth');
const controller = require('../controllers/routesController');

router.get('/routes', requireLogin, canAny('visit.schedule', 'collection.review'), asyncHandler(controller.index));
router.get('/routes/new', requireLogin, can('visit.schedule'), asyncHandler(controller.newForm));
router.post('/routes', requireLogin, can('visit.schedule'), asyncHandler(controller.create));
router.get('/routes/:id/edit', requireLogin, can('visit.schedule'), asyncHandler(controller.editForm));
router.put('/routes/:id', requireLogin, can('visit.schedule'), asyncHandler(controller.update));

router.get('/routes/:id/debt', requireLogin, can('collection.review'), asyncHandler(controller.debtIndex));
router.post('/routes/:id/debt', requireLogin, can('collection.review'), asyncHandler(controller.debtCollect));

router.get('/distribution-routes', requireLogin, can('visit.schedule'), asyncHandler(controller.distributionIndex));
router.get('/distribution-routes/new', requireLogin, can('visit.schedule'), asyncHandler(controller.distributionNewForm));
router.post('/distribution-routes', requireLogin, can('visit.schedule'), asyncHandler(controller.distributionCreate));
router.get('/distribution-routes/:id/edit', requireLogin, can('visit.schedule'), asyncHandler(controller.distributionEditForm));
router.put('/distribution-routes/:id', requireLogin, can('visit.schedule'), asyncHandler(controller.distributionUpdate));

module.exports = router;
