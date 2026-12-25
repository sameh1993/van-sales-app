const session = require('express-session');
var pool = require("./db.js")

/** مخزن جلسات MySQL يعتمد على pool المشروع الحالي. */
class MySQLSessionStore extends session.Store {
  constructor(pool) {
    super();
    this.pool = pool;
    this.cleanupTimer = setInterval(() => {
      this.pool.query('DELETE FROM sessions WHERE expires <= NOW() LIMIT 1000')
        .catch((err) => console.error('تعذر تنظيف الجلسات المنتهية:', err.message));
    }, 60 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  get(sid, callback) {
    this.pool.query('SELECT sess FROM sessions WHERE sid=? AND expires > NOW()', [sid])
      .then(([rows]) => {
        if (!rows[0]) return callback(null, null);
        const value = typeof rows[0].sess === 'string' ? JSON.parse(rows[0].sess) : rows[0].sess;
        return callback(null, value);
      }).catch(callback);
  }

  set(sid, sess, callback) {
    const expires = sess.cookie?.expires
      ? new Date(sess.cookie.expires)
      : new Date(Date.now() + (sess.cookie?.maxAge || 8 * 60 * 60 * 1000));
    this.pool.query(
      `INSERT INTO sessions (sid, sess, expires) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE sess=VALUES(sess), expires=VALUES(expires)`,
      [sid, JSON.stringify(sess), expires]
    ).then(() => callback && callback()).catch(callback);
  }

  destroy(sid, callback) {
    this.pool.query('DELETE FROM sessions WHERE sid=?', [sid])
      .then(() => callback && callback()).catch(callback);
  }

  touch(sid, sess, callback) {
    const expires = sess.cookie?.expires
      ? new Date(sess.cookie.expires)
      : new Date(Date.now() + (sess.cookie?.maxAge || 8 * 60 * 60 * 1000));
    this.pool.query('UPDATE sessions SET expires=? WHERE sid=?', [expires, sid])
      .then(() => callback && callback()).catch(callback);
  }
}

module.exports = MySQLSessionStore;
