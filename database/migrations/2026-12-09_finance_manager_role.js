/**
 * إضافة دور "مدير مالي" إلى عمود users.role الانتقالي.
 *
 * التشغيل:
 *   node database/migrations/2026-12-09_finance_manager_role.js
 *
 * السكربت آمن للتشغيل أكثر من مرة (Idempotent).
 * ملاحظة: إنشاء المستخدم نفسه بيتم من شاشة /users أو من database/seed.sql.
 */
require('dotenv').config();
const pool = require('../../config/db');

const ROLE_ENUM =
  "ENUM('admin','warehouse_manager','warehouse_keeper','sales_manager','accountant','finance_manager','rep')";

async function main() {
  const [[row]] = await pool.query(
    `SELECT COLUMN_TYPE AS type
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
  );

  if (!row) {
    throw new Error('عمود users.role غير موجود');
  }

  if (row.type.includes('finance_manager')) {
    console.log('دور finance_manager موجود بالفعل — لا تغيير.');
    return;
  }

  await pool.query(`ALTER TABLE users MODIFY COLUMN role ${ROLE_ENUM} NOT NULL`);
  console.log('تمت إضافة دور finance_manager إلى users.role');
}

main()
  .catch((err) => {
    console.error('فشل الترحيل:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
