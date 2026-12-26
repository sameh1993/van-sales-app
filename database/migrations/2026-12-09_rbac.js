require('dotenv').config();
const pool = require('../../config/db');

const permissions = [
  ['settings.manage','settings','إدارة إعدادات النظام'],['users.manage','users','إدارة المستخدمين وإسناد الأدوار'],['roles.manage','users','إدارة الأدوار والصلاحيات'],['price.manage','pricing','إدارة شرائح الأسعار'],['promotion.manage','pricing','إدارة العروض'],['offline.toggle','settings','تفعيل أو إيقاف العمل دون اتصال'],['audit.view','audit','عرض سجل التدقيق'],
  ['target.set','sales','تحديد مستهدفات المناديب'],['forecast.propose','sales','إنشاء أو تعديل فوركاست المندوب'],['forecast.approve','sales','اعتماد أو رفض الفوركاست'],['forecast.view','sales','عرض الفوركاست'],['visit.create','sales','إنشاء وإقفال الزيارة'],['invoice.create','sales','إنشاء فاتورة بيع'],['invoice.view','sales','عرض فواتير البيع'],['invoice_return.create','sales','إنشاء مرتجع عميل'],['invoice_return.view','sales','عرض مرتجعات العملاء'],['sales_stats.view','sales','عرض إحصائيات المبيعات'],['lost_sales.view','sales','عرض تقرير فاقد البيع'],['rep_daily_followup.view','sales','متابعة المناديب اليومية'],
  ['warehouse.view','warehouse','عرض المخازن والأرصدة'],['warehouse.manage','warehouse','إدارة المخازن والأصناف'],['issue_voucher.view','warehouse','عرض أذون الصرف'],['issue_voucher.approve','warehouse','اعتماد أذون الصرف'],['issue_voucher.edit','warehouse','تعديل إذن الصرف'],['issue_voucher.accept','warehouse','قبول إذن الصرف واستلام البضاعة'],['issue_voucher.reject','warehouse','رفض إذن الصرف وإرجاع البضاعة'],['receipt_voucher.view','warehouse','عرض أذون الإضافة'],['receipt_voucher.create','warehouse','إنشاء أذون الإضافة'],['return_voucher.view','warehouse','عرض أذون المرتجع'],['return_voucher.create','warehouse','إنشاء أذون المرتجع'],['transfer.view','warehouse','عرض التحويلات'],['transfer.create','warehouse','إنشاء التحويلات'],['rep_stocktake.submit','warehouse','إنشاء تسوية جرد مخزن المندوب'],['rep_stocktake.review','warehouse','مراجعة جرد مخزن المندوب'],['car_balance.view','warehouse','عرض رصيد سيارة المندوب'],['warehouse_ledger.view','warehouse','عرض حركة المخزون'],
  ['cash_transfer.request','finance','طلب توريد نقدية'],['cash_transfer.confirm','finance','تأكيد استلام التوريد النقدي'],['collection.review','finance','مراجعة توزيع التحصيل'],['supplier_payment.request','finance','طلب سداد مورد'],['supplier_payment.approve','finance','اعتماد سداد مورد'],['supplier_payment.execute','finance','تنفيذ سداد مورد'],['expense.create','finance','تسجيل مصروف'],['treasury.view','finance','عرض الخزائن وحركاتها'],['customer_statement.view','finance','عرض كشف حساب العميل'],['customer_debt.view','finance','عرض مديونية العملاء'],['aging.view','finance','عرض أعمار الديون'],['supplier_statement.view','finance','عرض كشف حساب المورد'],['rep_statement.view','finance','عرض كشف حساب المندوب'],
  ['customer.manage','customers','إدارة العملاء'],['supplier.manage','suppliers','إدارة الموردين'],['report.view','reports','عرض التقارير'],['invoice_return.review','sales','مراجعة مرتجعات العملاء'],
];

const roles = {
  admin: { name: 'أدمن', scope: 'all', all: true },
  sales_manager: { name: 'مدير مبيعات', scope: 'all', codes: ['target.set','forecast.view','sales_stats.view','lost_sales.view','rep_daily_followup.view','invoice.view','report.view'] },
  supervisor: { name: 'مشرف', scope: 'team', codes: ['forecast.approve','forecast.view','rep_daily_followup.view','customer_statement.view','rep_statement.view','sales_stats.view','invoice.view','lost_sales.view','visit.schedule','urgent_visit.assign'] },
  warehouse_manager: { name: 'مدير مخزن', scope: 'all', codes: ['forecast.view','forecast.approve','lost_sales.view','warehouse_ledger.view','car_balance.view','warehouse.view','issue_voucher.view','issue_voucher.create','issue_voucher.edit','issue_voucher.approve','receipt_voucher.view','return_voucher.view','transfer.view','report.view'] },
  warehouse_keeper: { name: 'أمين مخزن', scope: 'all', codes: ['forecast.view','forecast.approve','issue_voucher.view','issue_voucher.create','issue_voucher.edit','issue_voucher.approve','receipt_voucher.view','receipt_voucher.create','return_voucher.view','return_voucher.create','transfer.view','transfer.create','rep_stocktake.review','warehouse.view','warehouse.manage','car_balance.view'] },
  treasury_accountant: { name: 'محاسب الخزينة', scope: 'all', codes: ['cash_transfer.confirm','supplier_payment.execute','expense.create','treasury.view','supplier_payment.approve','report.view'] },
  customer_accountant: { name: 'محاسب العملاء', scope: 'all', codes: ['customer_statement.view','customer_debt.view','aging.view','collection.review','invoice.view','rep_statement.view','invoice_return.review','report.view'] },
  supplier_accountant: { name: 'محاسب الموردين', scope: 'all', codes: ['supplier_statement.view','supplier_payment.request','supplier.manage','receipt_voucher.view','report.view'] },
  finance_manager: { name: 'مدير مالي', scope: 'all', codes: ['price.manage','report.view'] },
  rep: { name: 'مندوب', scope: 'own', codes: ['visit.create','forecast.propose','forecast.view','cash_transfer.request','treasury.view','rep_stocktake.submit','car_balance.view','customer_debt.view','sales_stats.view','invoice.view','invoice.create','invoice_return.view','invoice_return.create','issue_voucher.accept','issue_voucher.reject'] },
  auditor: { name: 'مراجع', scope: 'all', readOnly: true },
};

async function exists(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]);
  return Number(row.n) > 0;
}

async function createTable(name, ddl) {
  const [[row]] = await pool.query(
    'SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [name]);
  if (!Number(row.n)) await pool.query(ddl);
}

async function main() {
  await createTable('permissions', `CREATE TABLE permissions (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(50) NOT NULL, description VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_permissions_module (module, code)) ENGINE=InnoDB`);
  await createTable('roles', `CREATE TABLE roles (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL UNIQUE,
    is_preset TINYINT(1) NOT NULL DEFAULT 0, is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_by INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)) ENGINE=InnoDB`);
  await createTable('role_permissions', `CREATE TABLE role_permissions (
    role_id INT UNSIGNED NOT NULL, permission_id INT UNSIGNED NOT NULL, approval_limit DECIMAL(18,4) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id), FOREIGN KEY (permission_id) REFERENCES permissions(id)) ENGINE=InnoDB`);
  await createTable('user_roles', `CREATE TABLE user_roles (
    user_id INT UNSIGNED NOT NULL, role_id INT UNSIGNED NOT NULL,
    scope ENUM('all','team','own') NOT NULL, assigned_by INT UNSIGNED NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, role_id),
    INDEX idx_user_roles_role (role_id,user_id), FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (role_id) REFERENCES roles(id), FOREIGN KEY (assigned_by) REFERENCES users(id)) ENGINE=InnoDB`);
  await createTable('audit_log', `CREATE TABLE audit_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor_user_id INT UNSIGNED NULL,
    action VARCHAR(60) NOT NULL, entity_type VARCHAR(60) NOT NULL, entity_id BIGINT UNSIGNED NULL,
    before_data JSON NULL, after_data JSON NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_actor_date (actor_user_id,created_at), INDEX idx_audit_entity (entity_type,entity_id),
    FOREIGN KEY (actor_user_id) REFERENCES users(id)) ENGINE=InnoDB`);
  if (!(await exists('reps','supervisor_id'))) {
    await pool.query('ALTER TABLE reps ADD COLUMN supervisor_id INT UNSIGNED NULL COMMENT \'معرّف مستخدم المشرف المسؤول\'');
    await pool.query('ALTER TABLE reps ADD INDEX idx_reps_supervisor (supervisor_id)');
    await pool.query('ALTER TABLE reps ADD CONSTRAINT fk_reps_supervisor_user FOREIGN KEY (supervisor_id) REFERENCES users(id)');
  }
  await createTable('user_warehouses', `CREATE TABLE user_warehouses (
    user_id INT UNSIGNED NOT NULL, warehouse_id INT UNSIGNED NOT NULL, assigned_by INT UNSIGNED NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id,warehouse_id),
    FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (assigned_by) REFERENCES users(id)) ENGINE=InnoDB`);

  for (const [code,module,description] of permissions) {
    await pool.query(
      `INSERT INTO permissions (code,module,description) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE module=VALUES(module), description=VALUES(description), is_active=1`,
      [code,module,description]);
  }
  for (const [key, preset] of Object.entries(roles)) {
    await pool.query(
      `INSERT INTO roles (name,is_preset,is_active) VALUES (?,1,1)
       ON DUPLICATE KEY UPDATE is_preset=1,is_active=1`, [preset.name]);
    const [[role]] = await pool.query('SELECT id FROM roles WHERE name=?', [preset.name]);
    const codes = preset.all ? permissions.map((p) => p[0]) : preset.readOnly
      ? permissions.filter((p) => p[0].endsWith('.view') || p[0] === 'audit.view').map((p) => p[0])
      : preset.codes;
    if (!codes.length) continue;
    await pool.query(
      `INSERT IGNORE INTO role_permissions (role_id,permission_id)
       SELECT ?,id FROM permissions WHERE code IN (?)`, [role.id,codes]);
  }
  const legacy = {
    admin: 'أدمن', sales_manager: 'مدير مبيعات', warehouse_manager: 'مدير مخزن',
    warehouse_keeper: 'أمين مخزن', accountant: 'محاسب الخزينة',
    finance_manager: 'مدير مالي', rep: 'مندوب',
  };
  for (const [legacyRole, presetName] of Object.entries(legacy)) {
    const scope = legacyRole === 'rep' ? 'own' : 'all';
    await pool.query(
      `INSERT IGNORE INTO user_roles (user_id,role_id,scope)
       SELECT u.id,r.id,? FROM users u JOIN roles r ON r.name=? WHERE u.role=?`,
      [scope,presetName,legacyRole]);
  }
  console.log('تم إنشاء بنية RBAC وترحيل الأدوار الحالية بأمان.');
}

main().catch((err) => { console.error('فشل ترحيل RBAC:',err.message); process.exitCode=1; })
  .finally(() => pool.end());
