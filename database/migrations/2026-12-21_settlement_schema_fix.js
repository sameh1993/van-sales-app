/**
 * ضبط جداول التسوية بعد فصل إقفال المندوب عن التسوية (1.13.9):
 * - DECIMAL(18,4) لكميات الجرد وفرقها بدل DECIMAL(12,2).
 * - تسوية واحدة لكل مندوب/يوم، وصنف واحد لكل تسوية.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`,
    [table, index]
  );
  return Number(row.n) > 0;
}

async function hasDuplicates(sql) {
  const [rows] = await pool.query(sql);
  return rows.length > 0;
}

async function addUnique(table, index, columns, duplicateSql) {
  if (await hasIndex(table, index)) {
    console.log(`index exists: ${table}.${index}`);
    return;
  }
  if (await hasDuplicates(duplicateSql)) {
    console.warn(`index skipped (duplicate rows exist): ${table}.${index}`);
    return;
  }
  await pool.query(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${index}\` (${columns})`);
  console.log(`added index: ${table}.${index}`);
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  await pool.query(`
    ALTER TABLE settlement_items
      MODIFY expected_qty DECIMAL(18,4) NOT NULL,
      MODIFY actual_qty DECIMAL(18,4) NOT NULL,
      MODIFY variance_qty DECIMAL(18,4) GENERATED ALWAYS AS (actual_qty - expected_qty) STORED
  `);
  console.log('settlement_items decimals set to DECIMAL(18,4).');

  await addUnique(
    'settlements',
    'uq_settlements_rep_date',
    'rep_id, settlement_date',
    `SELECT rep_id, settlement_date, COUNT(*) AS c FROM settlements
      GROUP BY rep_id, settlement_date HAVING c > 1 LIMIT 1`
  );
  await addUnique(
    'settlement_items',
    'uq_settlement_items_settlement_item',
    'settlement_id, item_id',
    `SELECT settlement_id, item_id, COUNT(*) AS c FROM settlement_items
      GROUP BY settlement_id, item_id HAVING c > 1 LIMIT 1`
  );

  console.log(`تم ضبط جداول التسوية في ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
