const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const roles = asyncHandler.wrapController(require('../controllers/rolesController'));
const { requireLogin, can } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validation');
const { roleId, saveRole, copyRole } = require('../scripts/validators/rolesValidator');

const manage = [requireLogin, can('roles.manage')];
router.get('/', ...manage, roles.index);
router.get('/new', ...manage, roles.newForm);
router.post('/', ...manage, saveRole, handleValidation({ redirectTo: '/roles/new' }), roles.save);
router.get('/:id/edit', ...manage, roleId, handleValidation({ redirectTo: '/roles' }), roles.editForm);
router.put('/:id', ...manage, roleId, saveRole, handleValidation({ redirectTo: '/roles' }), roles.save);
router.post('/:id/copy', ...manage, copyRole, handleValidation({ redirectTo: '/roles' }), roles.copy);

module.exports = router;
