/**
 * حارس المعمارية (routes → services → models).
 *
 * القواعد اللي بيتأكد منها:
 * 1. routes/ مسؤول عن HTTP فقط: ممنوع SQL أو اتصال مباشر بالداتابيز.
 * 2. services/ مسؤول عن منطق الشغل والـ transactions: ممنوع SQL خام
 *    (كل الـ SQL لازم يكون في models/). الـ getConnection مسموح هنا.
 * 3. models/ هو المكان الوحيد اللي فيه SQL.
 *
 * التشغيل: node scripts/check-architecture.js
 * الخروج بكود 1 لو فيه أي مخالفة (مناسب لـ CI أو npm test).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const RULES = [
  {
    dir: 'routes',
    label: 'routes/ (HTTP فقط)',
    violations: [
      { pattern: /require\(\s*['"]\.\.\/config\/db['"]\s*\)/, message: 'بيستورد config/db مباشرة' },
      { pattern: /\.query\s*\(/, message: 'فيه استعلام SQL (.query)' },
      { pattern: /getConnection\s*\(/, message: 'بيفتح اتصال داتابيز مباشر' },
      { pattern: /\bSELECT\b[\s\S]{0,80}\bFROM\b/, message: 'فيه SQL خام (SELECT ... FROM)' },
      { pattern: /\bINSERT\s+INTO\b/i, message: 'فيه SQL خام (INSERT INTO)' },
      { pattern: /\bUPDATE\s+\w+\s+SET\b/i, message: 'فيه SQL خام (UPDATE ... SET)' },
      { pattern: /\bDELETE\s+FROM\b/i, message: 'فيه SQL خام (DELETE FROM)' },
    ],
  },
  {
    dir: 'services',
    label: 'services/ (منطق فقط، SQL في models)',
    violations: [
      { pattern: /\.query\s*\(/, message: 'فيه SQL خام — انقله لـ models/' },
      { pattern: /\bSELECT\b[\s\S]{0,80}\bFROM\b/, message: 'فيه SQL خام (SELECT ... FROM)' },
      { pattern: /\bINSERT\s+INTO\b/i, message: 'فيه SQL خام (INSERT INTO)' },
      { pattern: /\bUPDATE\s+\w+\s+SET\b/i, message: 'فيه SQL خام (UPDATE ... SET)' },
      { pattern: /\bDELETE\s+FROM\b/i, message: 'فيه SQL خام (DELETE FROM)' },
    ],
  },
];

/** يشيل التعليقات عشان ما نبلغش عن كلمة داخل تعليق */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function listJsFiles(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(full, entry.name));
}

function checkRule(rule) {
  const found = [];
  for (const file of listJsFiles(rule.dir)) {
    const raw = fs.readFileSync(file, 'utf8');
    const lines = stripComments(raw).split(/\r?\n/);

    for (const violation of rule.violations) {
      lines.forEach((line, index) => {
        if (violation.pattern.test(line)) {
          found.push({
            file: path.relative(ROOT, file).replace(/\\/g, '/'),
            line: index + 1,
            message: violation.message,
            snippet: line.trim().slice(0, 120),
          });
        }
      });
    }
  }
  return found;
}

function main() {
  let total = 0;

  for (const rule of RULES) {
    const found = checkRule(rule);
    total += found.length;

    if (found.length === 0) {
      console.log(`  PASS  ${rule.label}`);
      continue;
    }

    console.log(`  FAIL  ${rule.label} — ${found.length} مخالفة`);
    for (const item of found) {
      console.log(`        ${item.file}:${item.line} — ${item.message}`);
      console.log(`          ${item.snippet}`);
    }
  }

  console.log('');
  if (total === 0) {
    console.log('المعمارية سليمة: routes → services → models');
    process.exit(0);
  }

  console.log(`إجمالي المخالفات: ${total}`);
  process.exit(1);
}

main();
