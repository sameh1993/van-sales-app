/**
 * نسخ احتياطي/استعادة قاعدة بيانات بصيغة JSON — بدون أدوات MySQL خارجية.
 *
 * الاستخدام:
 *   node scripts/db-backup.js backup  --db van_sales_staging --out backup.json
 *   node scripts/db-backup.js restore --db van_sales_restore_test --in backup.json --confirm
 *
 * قواعد الأمان:
 *   - الاستعادة تحتاج --confirm.
 *   - اسم قاعدة الاستعادة يجب أن ينتهي بـ _restore أو _staging أو _test.
 *   - لا تستخدم هذا السكربت على قاعدة الإنتاج أثناء التشغيل.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function parseArgs(argv) {
  const result = { command: argv[2] };
  for (let i = 3; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--confirm') result.confirm = true;
    else if (arg.startsWith('--')) result[arg.slice(2)] = argv[++i];
  }
  return result;
}

function fail(message) {
  throw new Error(message);
}

async function listTables(conn, db) {
  const [rows] = await conn.query(
    'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
    [db]
  );
  return rows.map((row) => row.name);
}

async function listColumns(conn, db, table) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA NOT LIKE '%GENERATED%'
     ORDER BY ORDINAL_POSITION`,
    [db, table]
  );
  return rows.map((row) => row.name);
}

async function backup({ db, out }) {
  if (!db || !out) fail('backup يحتاج --db و--out');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: db,
    dateStrings: true,
  });

  try {
    const [[version]] = await conn.query('SELECT VERSION() AS v');
    const tables = await listTables(conn, db);
    const payload = {
      format: 'van-sales-json-backup',
      version: 1,
      generated_at: new Date().toISOString(),
      database: db,
      server_version: version.v,
      tables: {},
    };

    for (const table of tables) {
      const columns = await listColumns(conn, db, table);
      const [rows] = await conn.query(
        `SELECT ${columns.map((column) => `\`${column}\``).join(', ')} FROM \`${table}\``
      );
      payload.tables[table] = { columns, rows };
      console.log(`  ${table}: ${rows.length} صف`);
    }

    const full = path.isAbsolute(out) ? out : path.join(process.cwd(), out);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, JSON.stringify(payload) + '\n', 'utf8');
    console.log(`\nتم النسخ الاحتياطي: ${full}`);
  } finally {
    await conn.end();
  }
}

async function restore({ db, input, confirm }) {
  if (!db || !input) fail('restore يحتاج --db و--in');
  if (!confirm) fail('الاستعادة تحتاج --confirm');
  if (!/(_restore|_staging|_test)$/.test(db)) {
    fail('اسم قاعدة الاستعادة يجب أن ينتهي بـ _restore أو _staging أو _test');
  }

  const full = path.isAbsolute(input) ? input : path.join(process.cwd(), input);
  if (!fs.existsSync(full)) fail(`ملف النسخة غير موجود: ${full}`);
  const payload = JSON.parse(fs.readFileSync(full, 'utf8'));
  if (payload.format !== 'van-sales-json-backup') fail('ملف النسخة بصيغة غير معروفة');

  const server = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    dateStrings: true,
  });

  try {
    await server.query(`DROP DATABASE IF EXISTS \`${db}\``);
    await server.query(`CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

    const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
    const schema = fs
      .readFileSync(schemaPath, 'utf8')
      .replace(/\uFEFF/g, '')
      .split('van_sales_system')
      .join(db)
      .split(payload.database)
      .join(db);
    await server.query(schema);
    await server.query(`USE \`${db}\``);
    await server.query('SET FOREIGN_KEY_CHECKS = 0');

    let restoredRows = 0;
    for (const [table, data] of Object.entries(payload.tables)) {
      if (!data.rows.length) continue;
      const columns = data.columns.map((column) => `\`${column}\``).join(', ');
      const placeholders = `(${data.columns.map(() => '?').join(', ')})`;
      const chunkSize = 250;

      for (let start = 0; start < data.rows.length; start += chunkSize) {
        const chunk = data.rows.slice(start, start + chunkSize);
        const values = [];
        const rowPlaceholders = [];
        for (const row of chunk) {
          rowPlaceholders.push(placeholders);
          for (const column of data.columns) values.push(row[column]);
        }
        await server.query(
          `INSERT INTO \`${table}\` (${columns}) VALUES ${rowPlaceholders.join(', ')}`,
          values
        );
        restoredRows += chunk.length;
      }
      console.log(`  ${table}: ${data.rows.length} صف`);
    }

    await server.query('SET FOREIGN_KEY_CHECKS = 1');

    const mismatches = [];
    for (const [table, data] of Object.entries(payload.tables)) {
      const [[row]] = await server.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
      if (Number(row.c) !== data.rows.length) {
        mismatches.push(`${table}: ${row.c} != ${data.rows.length}`);
      }
    }

    console.log(`\nتم استعادة ${restoredRows} صف في ${db}.`);
    if (mismatches.length) {
      console.error(`فروق في الأعداد: ${mismatches.join(', ')}`);
      process.exitCode = 1;
    } else {
      console.log('مطابقة أعداد الصفوف: سليمة.');
    }
  } finally {
    await server.end();
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.command === 'backup') return backup({ db: args.db, out: args.out });
  if (args.command === 'restore') {
    return restore({ db: args.db, input: args.in, confirm: args.confirm });
  }
  fail('الأمر المطلوب: backup أو restore');
}

main().catch((err) => {
  console.error('فشل:', err.message);
  process.exit(1);
});
