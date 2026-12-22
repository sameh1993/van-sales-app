const { db } = require('./base');

const Notification = {
  // Create new notification (supports both object payload and positional args)
  async create(userIdOrPayload, title, message, type, relatedId, conn = null) {
    const payload = (userIdOrPayload && typeof userIdOrPayload === 'object')
      ? userIdOrPayload
      : { userId: userIdOrPayload, title, body: message, type, entityType: 'issue_voucher', entityId: relatedId };
    const userId = payload.userId ? Number(payload.userId) : null;
    if (!userId) return { id: null };
    const [result] = await db(conn)
      .query(
        'INSERT INTO notifications (user_id, type, entity_type, entity_id, title, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, NOW())',
        [
          userId,
          String(payload.type || 'general').slice(0, 40),
          String(payload.entityType || 'general').slice(0, 60),
          Number(payload.entityId || 0),
          String(payload.title || '').slice(0, 255),
          payload.body || null,
        ]
      );
    return { id: result.insertId };
  },

  // Get unread notifications for a user
  async getUnread(userId) {
    const [rows] = await db().query(
      'SELECT * FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY created_at DESC',
      [userId]
    );
    return rows;
  },

  // Get all notifications for a user with pagination
  async getAll(userId, page = 1, limit = 20) {
    const offset = (page - 1) * limit;

    const [rows] = await db().query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [userId, limit, offset]
    );

    const [count] = await db().query(
      'SELECT COUNT(*) as total FROM notifications WHERE user_id = ?',
      [userId]
    );

    return { rows, total: count[0].total };
  },

  // Get notifications for a specific rep
  async getByRep(repId) {
    const [rows] = await db().query(
      'SELECT * FROM notifications WHERE recipient_id = ? AND recipient_type = ? ORDER BY created_at DESC',
      [repId, 'rep']
    );

    return rows;
  },

  // Mark notification as read
  async markAsRead(notificationId) {
    const [result] = await db()
      .query(
        'UPDATE notifications SET is_read = 1 WHERE id = ?',
        [notificationId]
      );
    return result.affectedRows > 0;
  },

  // Mark all notifications as read for a user
  async markAllAsRead(userId) {
    const [result] = await db()
      .query(
        'UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0',
        [userId]
      );
    return result.affectedRows > 0;
  },

  // Get unread count for a user
  async getUnreadCount(userId) {
    const [rows] = await db().query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0',
      [userId]
    );
    return rows[0].count;
  }
};

module.exports = Notification;