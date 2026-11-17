/**
 * إعادة بناء داتابيز الاختبار من schema.sql + seed.sql
 * من غير أي تأثير على داتابيز التطوير/الإنتاج.
 *
 * التشغيل:
 *   node scripts/reset-test-db.js
 *   TEST_DB_NAME=other_db node scripts/reset-test-db.js
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

const SOURCE_DB = 'van_sales_system';
const TEST_DB = process.env.TEST_DB_NAME || 'van_sales_refactor';

function readSql(file) {
  const full = path.join(__dirname, '..', 'database', file);
  const text = fs.readFileSync(full, 'utf8').replace(/\uFEFF/g, '');
  return text.split(SOURCE_DB).join(TEST_DB);
}

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true
  });

  try {
    await conn.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``);
    await conn.query(`CREATE DATABASE \`${TEST_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(readSql('schema.sql'));
    await conn.query(readSql('seed.sql'));

    const [[{ tables }]] = await conn.query(
      'SELECT COUNT(*) AS tables FROM information_schema.tables WHERE table_schema = ?',
      [TEST_DB]
    );
    const [[{ users }]] = await conn.query(`SELECT COUNT(*) AS users FROM \`${TEST_DB}\`.users`);
    console.log(`✓ ${TEST_DB}: ${tables} جدول، ${users} مستخدم`);
  } finally {
    await conn.end();
  }
})().catch((err) => {
  console.error('✗ فشل إعادة بناء داتابيز الاختبار:', err.message);
  process.exit(1);
});
