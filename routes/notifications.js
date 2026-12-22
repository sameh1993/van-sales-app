const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const notificationModel = require('../models/notificationModel');
const { requireLogin } = require('../middleware/auth');

router.get('/', requireLogin, asyncHandler(async (req, res) => {
  const userId = req.session.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = 20;
  const { rows, total } = await notificationModel.getAll(userId, page, limit);
  res.render('notifications/list', {
    pageTitle: 'الإشعارات',
    active: 'notifications',
    rows,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  });
}));

router.post('/:id/read', requireLogin, asyncHandler(async (req, res) => {
  const notificationId = Number(req.params.id);
  await notificationModel.markAsRead(notificationId);
  res.redirect('/notifications');
}));

router.post('/read-all', requireLogin, asyncHandler(async (req, res) => {
  await notificationModel.markAllAsRead(req.session.user.id);
  res.redirect('/notifications');
}));

module.exports = router;
