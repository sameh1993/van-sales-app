const { db } = require('./base');

async function record(conn, { actorUserId = null, action, entityType, entityId = null, before = null, after = null }) {
  if (!action || !entityType) throw new Error('بيانات سجل التدقيق ناقصة');
  await db(conn).query(
    `INSERT INTO audit_log (actor_user_id, action, entity_type, entity_id, before_data, after_data)
     VALUES (?,?,?,?,?,?)`,
    [actorUserId, action, entityType, entityId, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]
  );
}

module.exports = { record };
