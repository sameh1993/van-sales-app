/**
 * ترحيل Idempotent لصلاحيات المخزن (مدير المخزن وأمين المخزن) والمندوب:
 * - مدير المخزن وأمين المخزن: تعديل/اعتماد الفوركاست قبل قبوله + إنشاء/تعديل/إرسال إذن الصرف.
 * - المندوب: عرض وقبول/رفض أذون الصرف الواردة له.
 */
require('dotenv').config();
const pool = require('../../config/db');

const PERMS = [
  ['forecast.approve', 'sales', 'اعتماد أو رفض الفوركاست'],
  ['forecast.view', 'sales', 'عرض الفوركاست'],
  ['issue_voucher.view', 'warehouse', 'عرض أذون الصرف'],
  ['issue_voucher.create', 'warehouse', 'إنشاء إذن صرف'],
  ['issue_voucher.edit', 'warehouse', 'تعديل إذن الصرف'],
  ['issue_voucher.approve', 'warehouse', 'اعتماد أذون الصرف'],
  ['issue_voucher.accept', 'warehouse', 'قبول إذن الصرف واستلام البضاعة'],
  ['issue_voucher.reject', 'warehouse', 'رفض إذن الصرف وإرجاع البضاعة'],
];

const GRANTS = [
  {
    roleName: 'مدير مخزن',
    codes: ['forecast.view', 'forecast.approve', 'issue_voucher.view', 'issue_voucher.create', 'issue_voucher.edit', 'issue_voucher.approve'],
  },
  {
    roleName: 'أمين مخزن',
    codes: ['forecast.view', 'forecast.approve', 'issue_voucher.view', 'issue_voucher.create', 'issue_voucher.edit', 'issue_voucher.approve'],
  },
  {
    roleName: 'مندوب',
    codes: ['issue_voucher.view', 'issue_voucher.accept', 'issue_voucher.reject'],
  },
];

async function main() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    for (const [code, mod, desc] of PERMS) {
      await conn.query(
        'INSERT IGNORE INTO permissions (code, module, description) VALUES (?, ?, ?)',
        [code, mod, desc]
      );
    }

    for (const grant of GRANTS) {
      await conn.query(
        `INSERT IGNORE INTO role_permissions (role_id, permission_id)
         SELECT r.id, p.id
         FROM roles r
         JOIN permissions p ON p.code IN (?)
         WHERE r.name = ?`,
        [grant.codes, grant.roleName]
      );
    }

    await conn.commit();
    console.log('✓ تم تحديث صلاحيات المخزن والمندوب بنجاح');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
