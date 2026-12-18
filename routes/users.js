const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const users = asyncHandler.wrapController(require('../controllers/usersController'));
const { requireLogin, can } = require('../middleware/auth');

const adminOnly = [requireLogin, can('users.manage')];

router.get('/', ...adminOnly, users.index);
router.get('/new', ...adminOnly, users.newForm);
router.post('/', ...adminOnly, users.create);
router.get('/:id/edit', ...adminOnly, users.editForm);
router.put('/:id', ...adminOnly, users.update);
router.post('/:id/password', ...adminOnly, users.setPasswordByAdmin);
router.delete('/:id', ...adminOnly, users.deactivate);

// تغيير كلمة المرور للمستخدم نفسه (أي مستخدمLogged in)
router.get('/change-password', requireLogin, users.selfChangePasswordForm);
router.post('/change-password', requireLogin, users.selfChangePassword);

module.exports = router;
