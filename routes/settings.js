const express = require('express');
const router = express.Router();
const { requireLogin, can } = require('../middleware/auth');
const controller = require('../controllers/settingsController');
const { handleValidation } = require('../middleware/validation');
const { updateVisitSettings, updateGeofenceSettings } = require('../scripts/validators/settingsValidator');
const { setTaxRateValidator } = require('../scripts/validators/taxValidator');

router.get('/', requireLogin, can('settings.manage'), controller.index);
router.post('/visits', requireLogin, can('settings.manage'), updateVisitSettings, handleValidation({ redirectTo: '/settings' }), controller.updateVisits);
router.post('/geofence', requireLogin, can('settings.manage'), updateGeofenceSettings, handleValidation({ redirectTo: '/settings' }), controller.updateGeofence);
router.post('/offline', requireLogin, can('offline.toggle'), controller.updateOffline);

// إدارة معدلات الضريبة (U6)
router.get('/tax-rates', requireLogin, can('settings.manage'), controller.taxRates);
router.post('/tax-rates', requireLogin, can('settings.manage'), setTaxRateValidator, handleValidation({ redirectTo: '/settings/tax-rates' }), controller.setTaxRate);

module.exports = router;
