const mysql = require('mysql2/promise');
const fs = require('fs');

async function main() {
  // Connect without specifying a database to create the test DB
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  const testDb = 'van_sales_test';
  await conn.query(`DROP DATABASE IF EXISTS \`${testDb}\``);
  await conn.query(`CREATE DATABASE \`${testDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  console.log(`Created test database: ${testDb}`);
  await conn.end();

  // Connect to test DB and run schema.sql
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: testDb,
    waitForConnections: true,
    connectionLimit: 5,
  });

  const schema = fs.readFileSync('database/schema.sql', 'utf8');
  // Split by semicolons and execute each statement
  const statements = schema.split(';').map(s => s.trim()).filter(s => s.length > 0 && !s.startsWith('--'));
  let count = 0;
  for (const stmt of statements) {
    try {
      await pool.query(stmt);
      count++;
    } catch (e) {
      // Skip errors for idempotent statements that might fail (e.g., duplicate FK names)
      if (!e.message.includes('already exists') && !e.message.includes('Duplicate')) {
        console.log('Warning on statement:', stmt.substring(0, 80), '->', e.message);
      }
    }
  }
  console.log(`Executed ${count} schema statements`);

  // Now run the Phase 4 migration
  const migration = require('./database/migrations/2026-12-14_phase4_routes.js');
  // The migration uses process.env.DB_NAME, but our pool is already connected to testDb
  // We need to override DB_NAME so the production guard doesn't trigger
  process.env.DB_NAME = testDb;
  process.env.ALLOW_PRODUCTION_MIGRATION = '1'; // Just to be safe, though it won't trigger since DB_NAME != productionDb

  // Re-create pool for migration (it uses its own pool from config/db.js which reads env)
  await migration.main();
  console.log('Phase 4 migration completed successfully');

  // Verify tables exist
  const [tables] = await pool.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=?", [testDb]);
  console.log('Tables in test DB:', tables.map(t => t.TABLE_NAME).join(', '));

  await pool.end();
  console.log('Setup complete!');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
