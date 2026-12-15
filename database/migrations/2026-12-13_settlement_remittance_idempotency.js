require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;
const UUID_COLUMNS = [
  { table: 'settlements', index: 'uq_settlements_client_uuid' },
  { table: 'cash_remittances', index: 'uq_cash_remittances_client_uuid' },
];

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]
  );
  return Number(row.n) > 0;
}

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`, [table, index]
  );
  return Number(row.n) > 0;
}

/**
 * مفتاح idempotency للتسوية اليومية وطلب التوريد:
 * عمود اختياري + فهرس فريد، حتى لا تكرر إعادة المحاولة/النقر المزدوج مستندًا ماليًا.
 */
async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }

  for (const { table, index } of UUID_COLUMNS) {
    if (!(await hasColumn(table, 'client_uuid'))) {
      await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN client_uuid CHAR(36) NULL`);
    }
    if (!(await hasIndex(table, index))) {
      await pool.query(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${index}\` (client_uuid)`);
    }
  }

  console.log(`تم ترحيل مفاتيح idempotency للتسوية والتوريد على ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
