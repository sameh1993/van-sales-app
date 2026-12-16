/**
 * Phase 4 (U4): إضافة أعمدة القبول/الرفض إلى إذن الصرف.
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

  const table = 'issue_vouchers';
  const cols = [
    { name: 'settled_by', ddl: `ALTER TABLE ${table} ADD COLUMN settled_by INT UNSIGNED NULL COMMENT 'المندوب الذي قبل البضاعة' AFTER issued_at` },
    { name: 'settled_at', ddl: `ALTER TABLE ${table} ADD COLUMN settled_at DATETIME NULL COMMENT 'تاريخ القبول' AFTER settled_by` },
    { name: 'rejected_by', ddl: `ALTER TABLE ${table} ADD COLUMN rejected_by INT UNSIGNED NULL COMMENT 'المندوب الذي رفض البضاعة' AFTER settled_at` },
    { name: 'rejected_at', ddl: `ALTER TABLE ${table} ADD COLUMN rejected_at DATETIME NULL COMMENT 'تاريخ الرفض' AFTER rejected_by` },
    { name: 'rejection_reason', ddl: `ALTER TABLE ${table} ADD COLUMN rejection_reason VARCHAR(255) NULL COMMENT 'سبب الرفض' AFTER rejected_at` },
  ];

  for (const c of cols) {
    if (!(await hasColumn(table, c.name))) {
      await pool.query(c.ddl);
      console.log('أضيف العمود:', c.name);
    } else {
      console.log('العمود موجود:', c.name);
    }
  }

  console.log(`Phase 4 (U4) settle columns migration applied on ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
