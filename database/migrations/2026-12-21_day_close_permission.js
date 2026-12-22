/**
 * 1.13.9 / 1.14: إقفال يوم المندوب (ملخص وتثبيت فقط).
 * يضيف صلاحية day_close.create للمندوب ويلغي rep_stocktake.submit،
 * بحيث تبقى التسوية (جرد البضاعة وتوريد النقدية) لأمين المخزن والمحاسب.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  await pool.query(
    `INSERT IGNORE INTO permissions (code, module, description, is_active)
     VALUES ('day_close.create', 'sales', 'إقفال يوم المندوب (ملخص وتثبيت فقط)', 1)`
  );

  // أي دور كان يملك صلاحية تسوية المندوب يحصل على إقفال اليوم بدلًا منها.
  await pool.query(
    `INSERT IGNORE INTO role_permissions (role_id, permission_id)
     SELECT DISTINCT rp.role_id, p.id
       FROM role_permissions rp
       JOIN permissions old ON old.id = rp.permission_id AND old.code = 'rep_stocktake.submit'
       JOIN permissions p ON p.code = 'day_close.create'`
  );

  await pool.query(
    `INSERT IGNORE INTO role_permissions (role_id, permission_id)
     SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'day_close.create'
     WHERE r.name = 'مندوب'`
  );

  // التسوية الآن لأمين المخزن (rep_stocktake.review) والمحاسب (cash_transfer.confirm).
  await pool.query(
    `DELETE rp FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
      WHERE p.code = 'rep_stocktake.submit'`
  );

  console.log(`تم تحديث صلاحيات إقفال اليوم في ${database}.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
