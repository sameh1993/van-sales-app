/**
 * ترحيل أكواد الصلاحية لميزة 1.14.1: تأكيد/إلغاء вместо قبول/رفض.
 * يضيف أكواد الصلاحية الجديدة ويحدث الأدوار القائمة.
 * ترحيل Idempotent.
 */

require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('يرفض التشغيل على قاعدة الإنتاج بدون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // إضافة أكواد الصلاحية الجديدة إذا لم تكن موجودة
    const newPermissions = [
      ['issue_voucher.confirm', 'warehouse', 'تأكيد استلام إذن الصرف من قبل المندوب'],
      ['issue_voucher.cancel', 'warehouse', 'إلغاء إذن الصرف من قبل المندوب المرسل'],
      ['rep_transfer.confirm', 'sales', 'تأكيد استلام تحويل بين مندوبين'],
      ['rep_transfer.cancel', 'sales', 'إلغاء تحويل بين مندوبين من قبل المرسل'],
    ];

    for (const [code, module, description] of newPermissions) {
      await conn.query(
        `INSERT INTO permissions (code, module, description, is_active, created_at)
         VALUES (?, ?, ?, 1, NOW())
         ON DUPLICATE KEY UPDATE module=VALUES(module), description=VALUES(description), is_active=1`,
        [code, module, description]
      );
      console.log('تمت إضافة/تحديث الصلاحية:', code);
    }

    // تحديث دور المندوب: استبدال issue_voucher.accept/reject بـ confirm/cancel
    const [[repRole]] = await conn.query('SELECT id FROM roles WHERE name = ?', ['مندوب']);
    if (repRole) {
      // إزالة الصلاحيات القديمة إن كانت موجودة
      await conn.query(
        `DELETE FROM role_permissions WHERE role_id = ? AND permission_id IN
         (SELECT id FROM permissions WHERE code IN ('issue_voucher.accept','issue_voucher.reject'))`,
        [repRole.id]
      );
      // إضافة الصلاحيات الجديدة
      await conn.query(
        `INSERT IGNORE INTO role_permissions (role_id, permission_id)
         SELECT ?, id FROM permissions WHERE code IN ('issue_voucher.confirm','issue_voucher.cancel')`,
        [repRole.id]
      );
      console.log('تم تحديث دور المندوب بصلاحيات التأكيد والإلغاء.');
    }

    // تحديث دور أمين المخزن: التأكد من وجود issue_voucher.approve
    const [[keeperRole]] = await conn.query('SELECT id FROM roles WHERE name = ?', ['أمين مخزن']);
    if (keeperRole) {
      await conn.query(
        `INSERT IGNORE INTO role_permissions (role_id, permission_id)
         SELECT ?, id FROM permissions WHERE code = 'issue_voucher.approve'`,
        [keeperRole.id]
      );
      console.log('تم التأكد من صلاحية اعتماد إذن الصرف لأمين المخزن.');
    }

    await conn.commit();
    console.log('تم تطبيق ترحيل أكواد الصلاحية 1.14.1 بنجاح.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل ترحيل أكواد الصلاحية:', err.message);
  process.exit(1);
});
