/**
 * الإعدادات بتاريخ سريان (settings).
 * القراءة = أحدث صف `effective_from <= date`، والتغيير يُسجَّل كصف جديد
 * بتاريخ سريان مستقبلي حتى لا يعيد حساب الماضي (FR-028).
 */
const { db } = require('./base');

const ALLOWED = {
  inventory_cost_method: ['moving_average', 'purchase_price'],
  visit_modes: ['both', 'scheduled_only', 'unscheduled_only', 'disabled'],
  offline_mode_enabled: ['0', '1'],
  visit_geofence_enabled: ['0', '1'],
};

/** يحوّل Date أو نص إلى 'YYYY-MM-DD' */
function toDateString(date) {
  if (!date) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  if (typeof date === 'string') return date.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function assertAllowed(key, value) {
  const allowed = ALLOWED[key];
  if (!allowed) return;
  if (!allowed.includes(value)) {
    throw new Error(
      `قيمة غير مسموحة للإعداد ${key}: ${value}. المسموح: ${allowed.join(' أو ')}`
    );
  }
}

/**
 * أحدث قيمة للإعداد بتاريخ سريان ≤ date (أو null).
 * @param {object} conn اتصال transaction (اختياري)
 * @param {string} key
 * @param {string|Date} date تاريخ السريان المرجعي
 */
async function getSetting(conn, key, date) {
  const effectiveDate = toDateString(date);
  const [rows] = await db(conn).query(
    `SELECT setting_value FROM settings
     WHERE setting_key = ? AND effective_from <= ?
     ORDER BY effective_from DESC, id DESC
     LIMIT 1`,
    [key, effectiveDate]
  );
  return rows[0] ? rows[0].setting_value : null;
}

/**
 * يسجّل قيمة إعداد بتاريخ سريان (صف جديد، أو تحديث نفس التاريخ).
 * @param {object} conn اتصال transaction (اختياري)
 * @param {object} setting { key, value, effectiveFrom, updatedBy }
 */
async function setSetting(conn, { key, value, effectiveFrom, updatedBy = null }) {
  if (!key) throw new Error('مفتاح الإعداد مطلوب');
  const stringValue = String(value);
  assertAllowed(key, stringValue);

  const effectiveDate = toDateString(effectiveFrom);
  await db(conn).query(
    `INSERT INTO settings (setting_key, setting_value, effective_from, updated_by)
     VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [key, stringValue, effectiveDate, updatedBy]
  );

  return { key, value: stringValue, effectiveFrom: effectiveDate };
}

module.exports = { getSetting, setSetting, toDateString, ALLOWED };
