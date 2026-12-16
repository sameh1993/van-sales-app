/**
 * Phase 4 (U4): إذن الصرف «المعلق بين المخزن والمندوب» (in_transit) + إشعارات القبول/الرفض.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 *
 * تعديلات:
 * 1. إضافة حالتين إلى issue_vouchers.status: 'in_transit' و 'rejected'.
 * 2. إنشاء جدول notifications للإشعارات للمندوبين (قبول/رفض البضاعة في إذن الصرف المعلق).
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?`,
    [table]
  );
  return Number(row.n) > 0;
}
async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  // 1. تعديل حالة issue_vouchers.status لإضافة in_transit و rejected (idempotent)
  // MySQL لا يدعم IF NOT EXISTS لـ ENUM modification مباشرة، لذا نتحقق من القيم الموجودة.
  const [[colInfo]] = await pool.query(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='issue_vouchers' AND COLUMN_NAME='status'`
  );
  if (colInfo) {
    const currentType = String(colInfo.COLUMN_TYPE);
    if (!currentType.includes('in_transit') || !currentType.includes('rejected')) {
      await pool.query(
        `ALTER TABLE issue_vouchers MODIFY COLUMN status ENUM('draft','issued','in_transit','settled','rejected') NOT NULL DEFAULT 'draft'`
      );
    }
  }

  // 2. إنشاء جدول notifications (idempotent)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      type VARCHAR(40) NOT NULL,
      entity_type VARCHAR(60) NOT NULL,
      entity_id BIGINT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      body TEXT NULL,
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      read_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_notif_user_read (user_id, is_read),
      INDEX idx_notif_entity (entity_type, entity_id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    ) ENGINE=InnoDB
  `);

  console.log(`Phase 4 (U4) in_transit migration applied on ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
