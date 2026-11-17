const express = require('express');
const router = express.Router();
const users = require('../controllers/usersController');
const { requireLogin, requireRole } = require('../middleware/auth');

const adminOnly = [requireLogin, requireRole('admin')];

router.get('/users', ...adminOnly, users.index);
router.get('/users/new', ...adminOnly, users.newForm);
router.post('/users', ...adminOnly, users.create);
router.get('/users/:id/edit', ...adminOnly, users.editForm);
router.put('/users/:id', ...adminOnly, users.update);
router.delete('/users/:id', ...adminOnly, users.deactivate);

module.exports = router;
