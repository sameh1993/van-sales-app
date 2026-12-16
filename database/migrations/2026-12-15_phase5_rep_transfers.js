/**
 * Phase 5 (U5): تحويل بين مندوبين بكود سري.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 *
 * ينشئ جدول rep_transfers و rep_transfer_items لتحويل أصناف بين مندوبين
 * بكود سري 6 أرقام يُعرض مرة واحدة ويُخزّن مجزأً بـ bcrypt.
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

  // 1. جدول rep_transfers
  await pool.query(`
    CREATE TABLE IF NOT EXISTS rep_transfers (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      transfer_no VARCHAR(30) NOT NULL UNIQUE,
      from_rep_id INT UNSIGNED NOT NULL,
      to_rep_id INT UNSIGNED NOT NULL,
      secret_code_hash VARCHAR(255) NOT NULL,
      secret_code_plain VARCHAR(6) NULL,
      status ENUM('pending','confirmed','rejected','expired','locked') NOT NULL DEFAULT 'pending',
      failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
      locked_until DATETIME NULL,
      expires_at DATETIME NOT NULL,
      confirmed_by INT UNSIGNED NULL,
      confirmed_at DATETIME NULL,
      rejected_by INT UNSIGNED NULL,
      rejected_at DATETIME NULL,
      rejection_reason VARCHAR(255) NULL,
      notes VARCHAR(255),
      created_by INT UNSIGNED NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_rep_transfers_from (from_rep_id, status),
      INDEX idx_rep_transfers_to (to_rep_id, status),
      INDEX idx_rep_transfers_status (status),
      FOREIGN KEY (from_rep_id) REFERENCES reps(id),
      FOREIGN KEY (to_rep_id) REFERENCES reps(id),
      FOREIGN KEY (created_by) REFERENCES users(id),
      FOREIGN KEY (confirmed_by) REFERENCES users(id),
      FOREIGN KEY (rejected_by) REFERENCES users(id)
    ) ENGINE=InnoDB
  `);

  // 2. جدول rep_transfer_items
  await pool.query(`
    CREATE TABLE IF NOT EXISTS rep_transfer_items (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      rep_transfer_id BIGINT UNSIGNED NOT NULL,
      item_id INT UNSIGNED NOT NULL,
      qty DECIMAL(12,2) NOT NULL,
      FOREIGN KEY (rep_transfer_id) REFERENCES rep_transfers(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items(id),
      INDEX idx_rep_transfer_items_item (rep_transfer_id, item_id)
    ) ENGINE=InnoDB
  `);

  console.log(`Phase 5 (U5) rep_transfers migration applied on ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
