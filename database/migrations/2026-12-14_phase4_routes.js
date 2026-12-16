/**
 * Phase 4: routes / weekly distribution routes / rep-attributed debt linkage.
 * Idempotent. Guards production DB unless ALLOW_PRODUCTION_MIGRATION=1.
 */
require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasTable(table) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?`,
    [table]
  );
  return Number(row.n) > 0;
}
async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(row.n) > 0;
}
async function hasIndex(table, index) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`,
    [table, index]
  );
  return Number(row.n) > 0;
}
async function ensureIndex(table, index, ddl) {
  if (!(await hasIndex(table, index))) await pool.query(ddl);
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('Refusing production migration without ALLOW_PRODUCTION_MIGRATION=1 and a verified backup.');
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS routes (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    rep_id INT UNSIGNED NULL UNIQUE COMMENT 'مندوب واحد لكل خط سير (1:1)',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_routes_rep FOREIGN KEY (rep_id) REFERENCES reps(id)
  ) ENGINE=InnoDB`);

  await pool.query(`CREATE TABLE IF NOT EXISTS route_assignments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    route_id INT UNSIGNED NOT NULL,
    rep_id INT UNSIGNED NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NULL,
    created_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_route_assignments_route (route_id, from_date),
    INDEX idx_route_assignments_rep (rep_id, from_date),
    CONSTRAINT fk_route_assignments_route FOREIGN KEY (route_id) REFERENCES routes(id),
    CONSTRAINT fk_route_assignments_rep FOREIGN KEY (rep_id) REFERENCES reps(id),
    CONSTRAINT fk_route_assignments_user FOREIGN KEY (created_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);

  await pool.query(`CREATE TABLE IF NOT EXISTS distribution_routes (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    route_id INT UNSIGNED NOT NULL,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    weekday TINYINT UNSIGNED NOT NULL COMMENT '0=Sunday..6=Saturday',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_distribution_route_code (route_id, code),
    INDEX idx_distribution_route_day (route_id, weekday, is_active),
    CONSTRAINT fk_distribution_routes_route FOREIGN KEY (route_id) REFERENCES routes(id)
  ) ENGINE=InnoDB`);

  await pool.query(`CREATE TABLE IF NOT EXISTS distribution_route_customers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    distribution_route_id INT UNSIGNED NOT NULL,
    customer_id INT UNSIGNED NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_distribution_route_customer (distribution_route_id, customer_id),
    INDEX idx_distribution_route_customer (customer_id),
    CONSTRAINT fk_drc_distribution_route FOREIGN KEY (distribution_route_id) REFERENCES distribution_routes(id) ON DELETE CASCADE,
    CONSTRAINT fk_drc_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
  ) ENGINE=InnoDB`);

  if (!(await hasColumn('customers', 'route_id'))) {
    await pool.query('ALTER TABLE customers ADD COLUMN route_id INT UNSIGNED NULL COMMENT \'خط السير (1.12.9)\' AFTER default_rep_id');
  }
  await ensureIndex('customers', 'idx_customers_route', 'ALTER TABLE customers ADD INDEX idx_customers_route (route_id)');
  // FK added only when missing (MySQL has no IF NOT EXISTS for FK; check information_schema)
  const [[fk]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='customers' AND CONSTRAINT_NAME='fk_customers_route'`
  );
  if (!Number(fk.n)) {
    await pool.query('ALTER TABLE customers ADD CONSTRAINT fk_customers_route FOREIGN KEY (route_id) REFERENCES routes(id)');
  }

  // --- Backfill existing reps/customers ---
  const [reps] = await pool.query(
    `SELECT r.id AS rep_id, r.warehouse_id, w.code AS warehouse_code, t.id AS treasury_id, t.code AS treasury_code, u.name AS rep_name
     FROM reps r
     JOIN users u ON u.id=r.user_id
     LEFT JOIN warehouses w ON w.id=r.warehouse_id
     LEFT JOIN treasuries t ON t.rep_id=r.id
     ORDER BY r.id`
  );

  for (const rep of reps) {
    // Prefer existing warehouse code as the unified route code when present.
    let code = rep.warehouse_code || rep.treasury_code || `RT-${String(rep.rep_id).padStart(6, '0')}`;
    code = String(code).trim().slice(0, 20);

    // Ensure route exists for this rep.
    const [[existingByRep]] = await pool.query('SELECT id, code FROM routes WHERE rep_id=? LIMIT 1', [rep.rep_id]);
    let routeId;
    if (existingByRep) {
      routeId = existingByRep.id;
      code = existingByRep.code;
    } else {
      const [[existingByCode]] = await pool.query('SELECT id, rep_id FROM routes WHERE code=? LIMIT 1', [code]);
      if (existingByCode) {
        if (existingByCode.rep_id === null) {
          await pool.query('UPDATE routes SET rep_id=? WHERE id=?', [rep.rep_id, existingByCode.id]);
          routeId = existingByCode.id;
        } else if (Number(existingByCode.rep_id) === Number(rep.rep_id)) {
          routeId = existingByCode.id;
        } else {
          code = `RT-${String(rep.rep_id).padStart(6, '0')}`;
          const [ins] = await pool.query('INSERT INTO routes (code,name,rep_id,is_active) VALUES (?,?,?,1)', [code, `خط سير ${rep.rep_name || rep.rep_id}`, rep.rep_id]);
          routeId = ins.insertId;
        }
      } else {
        const [ins] = await pool.query('INSERT INTO routes (code,name,rep_id,is_active) VALUES (?,?,?,1)', [code, `خط سير ${rep.rep_name || rep.rep_id}`, rep.rep_id]);
        routeId = ins.insertId;
      }
    }

    // Align warehouse/treasury codes to route code when safe (no movement / or same already).
    await alignAssetCode('warehouses', rep.warehouse_id, code, 'warehouse_id');
    await alignAssetCode('treasuries', rep.treasury_id, code, 'treasury_id');

    // Ensure current assignment row exists.
    const [[assignment]] = await pool.query(
      'SELECT id FROM route_assignments WHERE route_id=? AND rep_id=? AND to_date IS NULL LIMIT 1',
      [routeId, rep.rep_id]
    );
    if (!assignment) {
      await pool.query(
        'INSERT INTO route_assignments (route_id,rep_id,from_date,to_date,created_by) VALUES (?,?,CURDATE(),NULL,NULL)',
        [routeId, rep.rep_id]
      );
    }

    // Link existing customers assigned to this rep.
    await pool.query(
      'UPDATE customers SET route_id=? WHERE default_rep_id=? AND (route_id IS NULL OR route_id=0)',
      [routeId, rep.rep_id]
    );
  }

  // Backfill any remaining customer with default_rep_id but route missing because rep had no route row.
  await pool.query(
    `UPDATE customers c
     JOIN routes r ON r.rep_id=c.default_rep_id
     SET c.route_id=r.id
     WHERE c.route_id IS NULL AND c.default_rep_id IS NOT NULL`
  );

  console.log(`Phase 4 routes migration applied on ${database}.`);
}

async function alignAssetCode(table, id, code, movementColumn) {
  if (!id) return;
  const [[row]] = await pool.query(`SELECT id, code FROM \`${table}\` WHERE id=? LIMIT 1`, [id]);
  if (!row) return;
  if (String(row.code) === String(code)) return;

  // Check for movements; if moved, keep immutable.
  const movementSql = table === 'warehouses'
    ? 'SELECT COUNT(*) AS n FROM warehouse_transactions WHERE warehouse_id=?'
    : 'SELECT COUNT(*) AS n FROM treasury_transactions WHERE from_treasury_id=? OR to_treasury_id=?';
  const params = table === 'warehouses' ? [id] : [id, id];
  const [[mv]] = await pool.query(movementSql, params);
  if (Number(mv.n) > 0) return;

  // Avoid unique conflict.
  const [[conflict]] = await pool.query(`SELECT id FROM \`${table}\` WHERE code=? AND id<>? LIMIT 1`, [code, id]);
  if (conflict) return;
  await pool.query(`UPDATE \`${table}\` SET code=? WHERE id=?`, [code, id]);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
