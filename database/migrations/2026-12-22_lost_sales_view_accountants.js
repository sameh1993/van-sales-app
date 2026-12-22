/**
 * ترحيل Idempotent: إضافة صلاحية lost_sales.view لأدوار المحاسبة
 * حتى يتمكن المحاسبون من عرض تقرير فاقد البيع.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

const ACCOUNTANT_ROLES = ['محاسب الخزينة', 'محاسب العملاء', 'محاسب الموردين'];

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('يرفض التشغيل على قاعدة الإنتاج بدون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // تأكد من وجود الصلاحية
    await conn.query(
      `INSERT IGNORE INTO permissions (code, module, description, is_active, created_at)
       VALUES ('lost_sales.view', 'sales', 'عرض تقرير فاقد البيع', 1, NOW())`
    );

    for (const roleName of ACCOUNTANT_ROLES) {
      const [[role]] = await conn.query('SELECT id FROM roles WHERE name = ?', [roleName]);
      if (!role) {
        console.log(`الدور غير موجود: ${roleName}`);
        continue;
      }
      await conn.query(
        `INSERT IGNORE INTO role_permissions (role_id, permission_id)
         SELECT ?, id FROM permissions WHERE code = 'lost_sales.view'`,
        [role.id]
      );
      console.log(`تمت إضافة صلاحية lost_sales.view لدور: ${roleName}`);
    }

    await conn.commit();
    console.log('✓ تم إضافة صلاحية فاقد البيع لأدوار المحاسبة بنجاح.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل الترحيل:', err.message);
  process.exit(1);
});
