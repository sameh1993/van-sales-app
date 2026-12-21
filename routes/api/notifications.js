const express = require('express');
const router = express.Router();
const notificationModel = require('../../models/notificationModel');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    const { userId, title, message, type, relatedId } = req.body;

    // Input validation
    if (!userId || !title || !message || !type) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: userId, title, message, and type are required'
      });
    }

    // Create notification
    const result = await notificationModel.create(userId, title, message, type, relatedId);

    res.status(201).json({
      success: true,
      notificationId: result.id,
      title: title,
      message: message,
      type: type,
      relatedId: relatedId || null,
      isRead: false,
      createdAt: new Date(),
      message: 'Notification created successfully.'
    });
  } catch (error) {
    console.error('Error creating notification:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create notification'
    });
  }
});

router.get('/', authService.hasPermission, async (req, res) => {
  try {
    const userId = req.query.userId || 1; // In full implementation, get from auth context

    const { rows, total } = await notificationModel.getAll(userId);

    res.status(200).json({
      success: true,
      notifications: rows,
      count: rows.length,
      total: total,
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch notifications'
    });
  }
});

router.get('/unread/count', authService.hasPermission, async (req, res) => {
  try {
    const userId = req.query.userId || 1; // In full implementation, get from auth context

    const count = await notificationModel.getUnreadCount(userId);

    res.status(200).json({
      success: true,
      unreadCount: count,
    });
  } catch (error) {
    console.error('Error fetching unread count:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch unread count'
    });
  }
});

router.get('/rep/:rep_id', authService.hasPermission, async (req, res) => {
  try {
    const repId = req.params.rep_id;

    // Fetch notifications for this rep
    const { rows, total } = await notificationModel.getByRep(repId);

    res.status(200).json({
      success: true,
      notifications: rows,
      count: rows.length,
      total: total,
    });
  } catch (error) {
    console.error('Error fetching notifications for rep:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch notifications for rep'
    });
  }
});

module.exports = router;