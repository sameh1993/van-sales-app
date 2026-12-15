/**
 * إنشاء قاعدة staging منسوخة من قاعدة الإنتاج مع إخفاء الهوية — كتابة على قاعدة staging فقط.
 *
 * الخطوات:
 *   1. إنشاء قاعدة الهدف من database/schema.sql (وليست نسخة من بنية الإنتاج القديمة).
 *   2. نسخ صفوف كل الجداول المشتركة كما هي.
 *   3. إخفاء بيانات المستخدمين والعملاء والموردين والملاحظات الحرة.
 *   4. طباعة أعداد الصفوف للمقارنة.
 *
 * التشغيل (مثال):
 *   $env:CONFIRM_STAGING='1'; node scripts/create-staging-db.js
 *
 * الهدف الافتراضي van_sales_staging ويجب أن ينتهي بـ _staging.
 * لا يلمس قاعدة المصدر إطلاقًا.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const SOURCE_DB = process.env.STAGING_SOURCE_DB || 'van_sales_system';
const TARGET_DB = process.env.STAGING_TARGET_DB || 'van_sales_staging';

const TABLES_TO_ANONYMIZE = {
  users: [
    "name = CONCAT('مستخدم ', id)",
    "username = CONCAT('user', id)",
    "phone = CONCAT('0100000', LPAD(id, 4, '0'))",
  ],
  customers: [
    "name = CONCAT('عميل ', id)",
    "phone = CONCAT('0100000', LPAD(id + 1000, 4, '0'))",
    "address = CONCAT('عنوان تجريبي ', id)",
  ],
  suppliers: [
    "name = CONCAT('مورد ', id)",
    "phone = CONCAT('0100000', LPAD(id + 2000, 4, '0'))",
    "address = CONCAT('عنوان تجريبي ', id)",
  ],
  reps: ["region = CONCAT('منطقة ', id)"],
};

const NOTES_TABLES = ['visits', 'settlements', 'cash_remittances', 'return_vouchers', 'forecasts'];

function fail(message) {
  throw new Error(message);
}

async function main() {
  if (process.env.CONFIRM_STAGING !== '1') {
    fail('التشغيل يحتاج CONFIRM_STAGING=1 لأنه ينشئ/يستبدل قاعدة staging.');
  }
  if (!/^[a-z0-9_]+_staging$/.test(TARGET_DB) || TARGET_DB === SOURCE_DB) {
    fail('اسم قاعدة staging غير آمن. لازم ينتهي بـ _staging ومختلف عن المصدر.');
  }

  const server = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
  });

  try {
    const [[sourceExists]] = await server.query(
      'SELECT COUNT(*) AS c FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
      [SOURCE_DB]
    );
    if (!Number(sourceExists.c)) fail(`قاعدة المصدر ${SOURCE_DB} غير موجودة`);

    console.log(`المصدر: ${SOURCE_DB}  →  الهدف: ${TARGET_DB}`);
    await server.query(`DROP DATABASE IF EXISTS \`${TARGET_DB}\``);
    await server.query(
      `CREATE DATABASE \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );

    const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
    const schema = fs
      .readFileSync(schemaPath, 'utf8')
      .replace(/\uFEFF/g, '')
      .split(SOURCE_DB)
      .join(TARGET_DB);
    await server.query(schema);
    console.log('تم إنشاء البنية من database/schema.sql');

    const [sourceTables] = await server.query(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
      [SOURCE_DB]
    );
    const [targetTables] = await server.query(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
      [TARGET_DB]
    );
    const targetSet = new Set(targetTables.map((row) => row.name));

    await server.query('SET FOREIGN_KEY_CHECKS = 0');
    let copied = 0;
    const counts = {};

    for (const { name: table } of sourceTables) {
      if (!targetSet.has(table)) {
        console.log(`  تخطي ${table}: غير موجود في البنية الحالية`);
        continue;
      }

      const [sourceColumns] = await server.query(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA NOT LIKE '%GENERATED%'`,
        [SOURCE_DB, table]
      );
      const [targetColumns] = await server.query(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA NOT LIKE '%GENERATED%'`,
        [TARGET_DB, table]
      );
      const targetColumnsSet = new Set(targetColumns.map((row) => row.name));
      const common = sourceColumns.map((row) => row.name).filter((name) => targetColumnsSet.has(name));
      if (!common.length) {
        console.log(`  تخطي ${table}: لا أعمدة مشتركة`);
        continue;
      }

      const columnList = common.map((name) => `\`${name}\``).join(', ');
      await server.query(
        `INSERT INTO \`${TARGET_DB}\`.\`${table}\` (${columnList})
         SELECT ${columnList} FROM \`${SOURCE_DB}\`.\`${table}\``
      );

      const [[count]] = await server.query(
        `SELECT COUNT(*) AS c FROM \`${TARGET_DB}\`.\`${table}\``
      );
      counts[table] = Number(count.c);
      copied += 1;
    }
    await server.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log(`تم نسخ ${copied} جدولًا.`);

    // ---------- إخفاء الهوية ----------
    const passwordHash = bcrypt.hashSync('123456', 10);
    await server.query(`USE \`${TARGET_DB}\``);
    await server.query('UPDATE users SET password_hash = ?', [passwordHash]);
    for (const [table, expressions] of Object.entries(TABLES_TO_ANONYMIZE)) {
      if (!targetSet.has(table)) continue;
      await server.query(`UPDATE \`${table}\` SET ${expressions.join(', ')}`);
    }
    await server.query('UPDATE audit_log SET before_data = NULL, after_data = NULL');
    for (const table of NOTES_TABLES) {
      if (!targetSet.has(table)) continue;
      const [columns] = await server.query(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'notes'`,
        [TARGET_DB, table]
      );
      if (columns.length) await server.query(`UPDATE \`${table}\` SET notes = NULL`);
    }
    console.log('تم إخفاء هوية المستخدمين والعملاء والموردين والملاحظات.');

    const summary = Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([table, count]) => `${table}=${count}`)
      .join(', ');
    console.log(`صفوف منسوخة: ${summary}`);
    console.log(`\nقاعدة staging جاهزة: ${TARGET_DB}`);
    console.log('بيانات الدخول التجريبية: أي مستخدم + كلمة المرور 123456');
  } finally {
    await server.end();
  }
}

main().catch((err) => {
  console.error('فشل إنشاء staging:', err.message);
  process.exit(1);
});
