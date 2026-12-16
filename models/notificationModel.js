/**
 * نموذج الإشعارات (Notifications) — للمرحلة U4 (إذن الصرف المعلق بين المخزن والمندوب).
 * يُستخدم لإعلام المندوب عند وجود إذن صرف في طريق нему للقبول أو الرفض.
 */
const { db } = require('./base');

async function create({ userId, type, entityType, entityId, title, body }, conn) {
  const [result] = await db(conn).query(
    `INSERT INTO notifications (user_id, type, entity_type, entity_id, title, body, is_read, created_at)
     VALUES (?,?,?,?,?,?,0,NOW())`,
    [userId, type, entityType, entityId, title, body || null]
  );
  return result.insertId;
}

async function listForUser(userId, { limit = 50, unreadOnly = false } = {}) {
  let where = 'WHERE n.user_id = ?';
  const params = [userId];
  if (unreadOnly) {
    where += ' AND n.is_read = 0';
  }
  const [rows] = await db(null).query(
    `SELECT n.id, n.type, n.entity_type, n.entity_id, n.title, n.body,
            n.is_read, n.read_at, n.created_at
     FROM notifications n ${where}
     ORDER BY n.created_at DESC
     LIMIT ?`,
    params.concat([Math.min(Math.max(Number(limit) || 50, 1), 200)])
  );
  return rows;
}

async function markRead(notificationId, userId, conn) {
  const [result] = await db(conn).query(
    `UPDATE notifications SET is_read=1, read_at=NOW() WHERE id=? AND user_id=?`,
    [notificationId, userId]
  );
  return result.affectedRows;
}

async function unreadCount(userId, conn) {
  const [[row]] = await db(conn).query(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND is_read=0',
    [userId]
  );
  return Number(row.n);
}

module.exports = { create, listForUser, markRead, unreadCount };
