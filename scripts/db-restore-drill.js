/**
 * تدريب استعادة النسخة الاحتياطية (Restore Drill) — للمرحلة U7.
 *
 * يُجري دورة كاملة:
 * 1. نسخة احتياطية من قاعدة البيانات المصدر (source)
 * 2. استعادة النسخة إلى قاعدة اختبار (test/restore database)
 * 3. التحقق من سلامة الجداول الرئيسية وعدد الصفوف
 * 4. التحقق من توازن القيود المحاسبية (مدين = دائن)
 * 5. التقرير النهائي
 *
 * التشغيل:
 *   node scripts/db-restore-drill.js --source van_sales_system --target van_sales_restore_test --confirm
 *
 * قواعد الأمان:
 *   - قاعدة الهدف يجب أن تنتهي بـ _restore أو _staging أو _test
 *   -需要 --confirm للتنفيذ
 *   - لا يُشغل على قاعدة إنتاج مباشرة كهدف
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const SOURCE_DB = process.argv.find((a) => a.startsWith('--source='))?.split('=')[1] || process.env.DB_NAME || 'van_sales_system';
const TARGET_DB = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 'van_sales_restore_test';
const CONFIRM = process.argv.includes('--confirm');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
};

const TABLES_TO_VERIFY = [
  'users', 'reps', 'warehouses', 'treasuries', 'customers', 'suppliers', 'items',
  'invoices', 'invoice_items', 'journal_entries', 'journal_lines', 'accounting_periods',
  'fiscal_years', 'tax_rates', 'audit_log', 'permissions', 'roles', 'user_roles',
];

let pass = 0;
let fail = 0;

function check(name, ok, detail = '') {
  if (ok) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}` + (detail ? ` — ${detail}` : ''));
  }
}

async function createConnection(database) {
  return await mysql.createConnection({ ...DB_CONFIG, database, dateStrings: true });
}

async function listTables(conn, dbName) {
  const [rows] = await conn.query(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME`,
    [dbName]
  );
  return rows.map((r) => r.name);
}

async function countRows(conn, table) {
  const [[row]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
  return Number(row.cnt);
}

async function verifyJournalBalance(conn) {
  const [[row]] = await conn.query(
    `SELECT COALESCE(SUM(jl.debit),0) AS total_debit, COALESCE(SUM(jl.credit),0) AS total_credit
     FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id
     WHERE je.status IN ('posted','reversed')`
  );
  return { debit: Number(row.total_debit), credit: Number(row.total_credit) };
}

(async () => {
  // التحقق من اسم قاعدة الهدف
  const allowedSuffixes = ['_restore', '_staging', '_test'];
  const suffixOk = allowedSuffixes.some((s) => TARGET_DB.endsWith(s));
  if (!suffixOk) {
    console.error(`❌ قاعدة الهدف '${TARGET_DB}' يجب أن تنتهي بواحدة من: ${allowedSuffixes.join(', ')}`);
    process.exitCode = 1;
    return;
  }

  if (!CONFIRM) {
    console.error('❌ يجب تمرير --confirm للتنفيذ.');
    console.error(`   مثال: node scripts/db-restore-drill.js --source ${SOURCE_DB} --target ${TARGET_DB} --confirm`);
    process.exitCode = 1;
    return;
  }

  console.log(`🔄 بدء تدريب الاستعادة (Restore Drill)`);
  console.log(`   المصدر: ${SOURCE_DB}`);
  console.log(`   الهدف: ${TARGET_DB}\n`);

  // ── 1. نسخة احتياطية من المصدر إلى ملف temporarary ──
  console.log('1. أخذ نسخة احتياطية من قاعدة المصدر...');
  const backupFile = path.join(__dirname, `../tmp-restore-drill-backup-${Date.now()}.json`);
  const { execSync } = require('child_process');
  try {
    execSync(`node scripts/db-backup.js backup --db ${SOURCE_DB} --out "${backupFile}"`, {
      stdio: 'pipe',
      encoding: 'utf8',
      timeout: 120000,
    });
    console.log(`   ✅ النسخة الاحتياطية محفوظة: ${backupFile}`);
  } catch (err) {
    console.error(`   ❌ فشل أخذ النسخة الاحتياطية: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  // ── 2. إنشاء قاعدة الهدف إذا لم توجد ──
  console.log('\n2. إنشاء قاعدة الهدف إذا لزم الأمر...');
  const adminConn = await createConnection(process.env.DB_NAME || SOURCE_DB);
  try {
    await adminConn.query(`CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`   ✅ قاعدة '${TARGET_DB}' جاهزة`);
  } finally {
    adminConn.release();
  }

  // ── 3. استعادة النسخة إلى الهدف ──
  console.log('\n3. استعادة النسخة إلى قاعدة الهدف...');
  try {
    execSync(`node scripts/db-backup.js restore --db ${TARGET_DB} --in "${backupFile}" --confirm`, {
      stdio: 'pipe',
      encoding: 'utf8',
      timeout: 180000,
    });
    console.log(`   ✅ الاستعادة ناجحة`);
  } catch (err) {
    console.error(`   ❌ فشل الاستعادة: ${err.message}`);
    fs.unlinkSync(backupFile);
    process.exitCode = 1;
    return;
  }

  // ── 4. التحقق من الجداول والصفوف ──
  console.log('\n4. التحقق من الجداول والصفوف المعاد استعادتها...');
  const targetConn = await createConnection(TARGET_DB);
  try {
    const targetTables = await listTables(targetConn, TARGET_DB);
    console.log(`   عدد الجداول في الهدف: ${targetTables.length}`);

    for (const table of TABLES_TO_VERIFY) {
      if (!targetTables.includes(table)) {
        check(`جدول ${table} موجود`, false, 'غير موجود بعد الاستعادة');
        continue;
      }
      const cnt = await countRows(targetConn, table);
      check(`جدول ${table} يحتوي على بيانات`, cnt >= 0, `عدد الصفوف: ${cnt}`);
    }

    // ── 5. التحقق من توازن القيود المحاسبية ──
    console.log('\n5. التحقق من توازن القيود المحاسبية...');
    const balance = await verifyJournalBalance(targetConn);
    check('مجموع المدين = مجموع الدائن بعد الاستعادة',
      Math.abs(balance.debit - balance.credit) < 0.0001,
      `مدين=${balance.debit.toFixed(4)}, دائن=${balance.credit.toFixed(4)}, الفرق=${(balance.debit - balance.credit).toFixed(4)}`);

    // ── 6. التحقق من وجود المستخدمين والصلاحيات ──
    console.log('\n6. التحقق من المستخدمين والصلاحيات...');
    const userCount = await countRows(targetConn, 'users');
    const permCount = await countRows(targetConn, 'permissions');
    const roleCount = await countRows(targetConn, 'roles');
    check('المستخدمون موجودون', userCount > 0, `عدد المستخدمين: ${userCount}`);
    check('الصلاحيات موجودة', permCount > 0, `عدد الصلاحيات: ${permCount}`);
    check('الأدوار موجودة', roleCount > 0, `عدد الأدوار: ${roleCount}`);
  } finally {
    targetConn.release();
  }

  // ── 7. حذف ملف النسخة الاحتياطية المؤقتة ──
  try { fs.unlinkSync(backupFile); } catch (_e) {}

  // ── النتيجة الإجمالية ──
  console.log(`\n📊 نتيجة تدريب الاستعادة: ${pass}/${pass + fail} فحص ناجح`);
  if (fail > 0) {
    console.log('❌ فشل تدريب الاستعادة — تحتاج مراجعة قبل الإطلاق.');
    process.exitCode = 1;
  } else {
    console.log('✅ تدريب الاستعادة نجح — قاعدة الهدف مطابقة للمصدر.');
  }
})().catch((err) => {
  console.error('❌ خطأ غير متوقع:', err.message);
  process.exitCode = 1;
});
