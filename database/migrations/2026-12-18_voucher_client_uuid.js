/**
 * إضافة عمود client_uuid وفهرس التفرد لجداول الأذون والتحويلات
 * لمطابقة database/schema.sql والموديلات ومنع تكرار الطلبات (idempotency).
 *
 * الاستخدام:
 *   ALLOW_PRODUCTION_MIGRATION=1 node database/migrations/2026-12-18_voucher_client_uuid.js
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

const TARGETS = [
  { table: 'issue_vouchers', index: 'uq_issue_vouchers_client_uuid', after: 'voucher_date', comment: 'مفتاح منع تكرار طلب الإذن' },
  { table: 'transfer_vouchers', index: 'uq_transfer_vouchers_client_uuid', after: 'voucher_date', comment: 'مفتاح منع تكرار طلب التحويل' },
  { table: 'receipt_vouchers', index: 'uq_receipt_vouchers_client_uuid', after: 'voucher_date', comment: 'مفتاح منع تكرار طلب الإذن' },
  { table: 'return_vouchers', index: 'uq_return_vouchers_client_uuid', after: 'voucher_date', comment: 'مفتاح منع تكرار طلب الإذن' },
  { table: 'rep_transfers', index: 'uq_rep_transfers_client_uuid', after: 'created_by', comment: 'مفتاح منع تكرار طلب التحويل' },
];

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(row.n) > 0;
}

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, index]
  );
  return Number(row.n) > 0;
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('رفض ترحيل قاعدة الإنتاج دون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة');
  }

  for (const { table, index, after, comment } of TARGETS) {
    if (!(await hasColumn(table, 'client_uuid'))) {
      const afterClause = (await hasColumn(table, after)) ? ` AFTER \`${after}\`` : '';
      await pool.query(
        `ALTER TABLE \`${table}\` ADD COLUMN client_uuid CHAR(36) NULL COMMENT ?${afterClause}`,
        [comment]
      );
      console.log(`added column: ${table}.client_uuid`);
    } else {
      console.log(`column exists: ${table}.client_uuid`);
    }

    if (!(await hasIndex(table, index))) {
      await pool.query(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${index}\` (client_uuid)`);
      console.log(`added index: ${table}.${index}`);
    } else {
      console.log(`index exists: ${table}.${index}`);
    }
  }

  console.log(`تم ترحيل أعمدة client_uuid لجداول الأذون والتحويلات على ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
