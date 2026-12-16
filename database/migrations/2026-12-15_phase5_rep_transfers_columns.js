/**
 * Phase 5 (U5): إضافة أعمدة ناقصة إلى جدول rep_transfers.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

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

  const table = 'rep_transfers';
  const cols = [
    { name: 'secret_code_plain', ddl: `ALTER TABLE ${table} ADD COLUMN secret_code_plain VARCHAR(6) NULL AFTER code_hash` },
    { name: 'expires_at', ddl: `ALTER TABLE ${table} ADD COLUMN expires_at DATETIME NOT NULL DEFAULT (DATE_ADD(NOW(), INTERVAL 24 HOUR)) AFTER created_at` },
    { name: 'rejection_reason', ddl: `ALTER TABLE ${table} ADD COLUMN rejection_reason VARCHAR(255) NULL AFTER cancelled_at` },
  ];

  for (const c of cols) {
    if (!(await hasColumn(table, c.name))) {
      await pool.query(c.ddl);
      console.log('أضيف العمود:', c.name);
    } else {
      console.log('العمود موجود:', c.name);
    }
  }

  console.log(`Phase 5 (U5) rep_transfers columns migration applied on ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
