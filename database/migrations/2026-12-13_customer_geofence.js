require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

const COLUMNS = [
  ['customers', 'latitude', "DECIMAL(10,7) NULL COMMENT 'خط عرض موقع العميل' AFTER address"],
  ['customers', 'longitude', "DECIMAL(10,7) NULL COMMENT 'خط طول موقع العميل' AFTER latitude"],
  ['visits', 'checkin_latitude', "DECIMAL(10,7) NULL COMMENT 'خط عرض المندوب لحظة فتح الزيارة' AFTER is_urgent"],
  ['visits', 'checkin_longitude', "DECIMAL(10,7) NULL COMMENT 'خط طول المندوب لحظة فتح الزيارة' AFTER checkin_latitude"],
  ['visits', 'checkin_accuracy_m', "DECIMAL(10,2) NULL COMMENT 'دقة قراءة الموقع بالمتر' AFTER checkin_longitude"],
  ['visits', 'checkin_distance_m', "DECIMAL(10,2) NULL COMMENT 'المسافة عن موقع العميل بالمتر' AFTER checkin_accuracy_m"],
];

/** إعدادات افتراضية: الميزة متوقفة حتى يفعّلها الأدمن، والنطاق 30 متر */
const SETTINGS = [
  ['visit_geofence_enabled', '0'],
  ['visit_geofence_radius_m', '30'],
];

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]
  );
  return Number(row.n) > 0;
}

async function hasSetting(key) {
  const [[row]] = await pool.query(
    'SELECT COUNT(*) AS n FROM settings WHERE setting_key=?', [key]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }

  for (const [table, column, definition] of COLUMNS) {
    if (await hasColumn(table, column)) continue;
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }

  for (const [key, value] of SETTINGS) {
    if (await hasSetting(key)) continue;
    await pool.query(
      "INSERT INTO settings (setting_key, setting_value, effective_from) VALUES (?,?, '2026-01-01')",
      [key, value]
    );
  }

  console.log(`تم ترحيل نطاق موقع العميل على ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
