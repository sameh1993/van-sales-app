require('dotenv').config();
const pool = require('../../config/db');

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column],
  );
  return Number(row.n) > 0;
}

async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`, [table, index],
  );
  return Number(row.n) > 0;
}

async function hasForeignKey(name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='visits'
       AND CONSTRAINT_NAME=? AND CONSTRAINT_TYPE='FOREIGN KEY'`, [name],
  );
  return Number(row.n) > 0;
}

async function main() {
  if (!(await hasColumn('visits', 'is_urgent'))) {
    await pool.query("ALTER TABLE visits ADD COLUMN is_urgent TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'زيارة عاجلة مكلف بها المندوب' AFTER status");
  }
  if (!(await hasColumn('visits', 'completed_by'))) {
    await pool.query('ALTER TABLE visits ADD COLUMN completed_by INT UNSIGNED NULL AFTER closed_at');
  }
  if (!(await hasForeignKey('fk_visits_completed_by'))) {
    await pool.query('ALTER TABLE visits ADD CONSTRAINT fk_visits_completed_by FOREIGN KEY (completed_by) REFERENCES users(id)');
  }
  if (!(await hasIndex('visits', 'idx_visit_urgent_rep_status'))) {
    await pool.query('ALTER TABLE visits ADD INDEX idx_visit_urgent_rep_status (is_urgent, rep_id, status, visit_date)');
  }

  await pool.query(
    `INSERT INTO permissions (code, module, description)
     VALUES ('urgent_visit.assign','sales','إنشاء وتكليف زيارة عاجلة')
     ON DUPLICATE KEY UPDATE module=VALUES(module),description=VALUES(description),is_active=1`,
  );
  await pool.query(
    `INSERT IGNORE INTO role_permissions (role_id, permission_id)
     SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='urgent_visit.assign'
     WHERE r.name IN ('مدير مبيعات','مشرف')`,
  );

  console.log('تم تطبيق ترحيل الزيارات العاجلة.');
}

main().catch((error) => {
  console.error('فشل ترحيل الزيارات العاجلة:', error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
