const mysql = require('mysql2/promise');

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  await conn.query(`DROP DATABASE IF EXISTS \`van_sales_test\``);
  await conn.query(`CREATE DATABASE \`van_sales_test\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  console.log('Created van_sales_test database');
  await conn.end();
}

main().catch(e => { console.error(e); process.exit(1); });
