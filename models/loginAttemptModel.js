const crypto = require('crypto');
const pool = require('../config/db');

function keyFor(ip, username) {
  return crypto.createHash('sha256').update(`${ip}\0${username}`).digest('hex');
}

async function record(ip, username, windowMs) {
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const key = keyFor(ip, username);
  await pool.query(
    `INSERT INTO login_attempts (attempt_key, window_started_at, attempt_count, expires_at)
     VALUES (?, NOW(), 1, DATE_ADD(NOW(), INTERVAL ? SECOND))
     ON DUPLICATE KEY UPDATE
       attempt_count = IF(expires_at <= NOW(), 1, attempt_count + 1),
       window_started_at = IF(expires_at <= NOW(), NOW(), window_started_at),
       expires_at = IF(expires_at <= NOW(), DATE_ADD(NOW(), INTERVAL ? SECOND), expires_at)`,
    [key, windowSeconds, windowSeconds],
  );
  const [[attempt]] = await pool.query(
    `SELECT attempt_count, GREATEST(1, TIMESTAMPDIFF(SECOND, NOW(), expires_at)) AS retry_after
       FROM login_attempts WHERE attempt_key = ?`,
    [key],
  );
  if (Math.random() < 0.02) {
    await pool.query('DELETE FROM login_attempts WHERE expires_at <= NOW() LIMIT 500');
  }
  return { count: Number(attempt.attempt_count), retryAfter: Number(attempt.retry_after) };
}

module.exports = { record };
