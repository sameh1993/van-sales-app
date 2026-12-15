/**
 * مقارنة بنية قاعدتين — قراءة فقط.
 *
 * المرجع عادةً قاعدة الاختبار المبنية من database/schema.sql، والهدف قاعدة
 * الإنتاج/التطوير. يسجل الجداول والأعمدة والمفاتيح والفهارس المختلفة حتى
 * يُعرف بالضبط ما ينقص قبل أي ترحيل.
 *
 * التشغيل:
 *   REFERENCE_DB=van_sales_refactor TARGET_DB=van_sales_system node scripts/schema-drift.js
 *   node scripts/schema-drift.js --out docs/schema-drift-production.json
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const REFERENCE_DB = process.env.REFERENCE_DB || 'van_sales_refactor';
const TARGET_DB = process.env.TARGET_DB || process.env.DB_NAME || 'van_sales_system';
const outIndex = process.argv.indexOf('--out');
const OUT_FILE = outIndex > -1 ? process.argv[outIndex + 1] : null;

function key(table, column) {
  return `${table}.${column}`;
}

async function loadSchema(conn, schema) {
  const [tables] = await conn.query(
    'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [schema]
  );
  const [columns] = await conn.query(
    `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name, COLUMN_TYPE AS column_type,
            IS_NULLABLE AS is_nullable, COLUMN_DEFAULT AS column_default, EXTRA AS extra,
            ORDINAL_POSITION AS position
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?`,
    [schema]
  );
  const [fks] = await conn.query(
    `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name,
            REFERENCED_TABLE_NAME AS ref_table, REFERENCED_COLUMN_NAME AS ref_column
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
    [schema]
  );
  const [indexes] = await conn.query(
    `SELECT TABLE_NAME AS table_name, INDEX_NAME AS index_name, NON_UNIQUE AS non_unique,
            SEQ_IN_INDEX AS seq, COLUMN_NAME AS column_name
     FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ?
     ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
    [schema]
  );

  const tableSet = new Set(tables.map((table) => table.name));
  const columnMap = new Map();
  for (const column of columns) {
    columnMap.set(key(column.table_name, column.column_name), {
      table: column.table_name,
      column: column.column_name,
      type: column.column_type,
      nullable: column.is_nullable,
      default: column.column_default,
      extra: column.extra,
      position: Number(column.position),
    });
  }
  const fkMap = new Map();
  for (const fk of fks) {
    fkMap.set(key(fk.table_name, fk.column_name), `${fk.ref_table}.${fk.ref_column}`);
  }
  const indexMap = new Map();
  for (const index of indexes) {
    const indexKey = `${index.table_name}.${index.index_name}`;
    if (!indexMap.has(indexKey)) {
      indexMap.set(indexKey, {
        table: index.table_name,
        name: index.index_name,
        unique: Number(index.non_unique) === 0,
        columns: [],
      });
    }
    indexMap.get(indexKey).columns.push(index.column_name);
  }

  return { tableSet, columnMap, fkMap, indexMap };
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  try {
    const ref = await loadSchema(conn, REFERENCE_DB);
    const target = await loadSchema(conn, TARGET_DB);

    const result = {
      generated_at: new Date().toISOString(),
      reference: REFERENCE_DB,
      target: TARGET_DB,
      summary: {
        missing_tables: 0,
        extra_tables: 0,
        missing_columns: 0,
        extra_columns: 0,
        changed_columns: 0,
        missing_foreign_keys: 0,
        different_foreign_keys: 0,
        missing_indexes: 0,
        different_indexes: 0,
      },
      missing_tables: [],
      extra_tables: [],
      tables: {},
    };

    result.missing_tables = [...ref.tableSet].filter((table) => !target.tableSet.has(table)).sort();
    result.extra_tables = [...target.tableSet].filter((table) => !ref.tableSet.has(table)).sort();

    for (const table of [...ref.tableSet].sort()) {
      if (!target.tableSet.has(table)) continue;

      const tableDiff = { missing_columns: [], extra_columns: [], changed_columns: [] };
      const refColumns = [...ref.columnMap.values()].filter((column) => column.table === table);
      const targetColumns = [...target.columnMap.values()].filter((column) => column.table === table);

      for (const column of refColumns) {
        const other = target.columnMap.get(key(table, column.column));
        if (!other) {
          tableDiff.missing_columns.push({
            column: column.column,
            type: column.type,
            nullable: column.nullable,
            default: column.default,
            position: column.position,
          });
          continue;
        }
        if (
          column.type !== other.type ||
          column.nullable !== other.nullable ||
          String(column.default) !== String(other.default) ||
          column.extra !== other.extra
        ) {
          tableDiff.changed_columns.push({
            column: column.column,
            reference: {
              type: column.type,
              nullable: column.nullable,
              default: column.default,
              extra: column.extra,
            },
            target: {
              type: other.type,
              nullable: other.nullable,
              default: other.default,
              extra: other.extra,
            },
          });
        }
      }

      for (const column of targetColumns) {
        if (!ref.columnMap.has(key(table, column.column))) {
          tableDiff.extra_columns.push({ column: column.column, type: column.type });
        }
      }

      tableDiff.missing_foreign_keys = [];
      tableDiff.different_foreign_keys = [];
      for (const fk of ref.fkMap.entries()) {
        const [columnKey, refTarget] = fk;
        if (!columnKey.startsWith(`${table}.`)) continue;
        const targetValue = target.fkMap.get(columnKey);
        if (!targetValue) {
          tableDiff.missing_foreign_keys.push({ column: columnKey.split('.').slice(1).join('.'), references: refTarget });
        } else if (targetValue !== refTarget) {
          tableDiff.different_foreign_keys.push({
            column: columnKey.split('.').slice(1).join('.'),
            reference: refTarget,
            target: targetValue,
          });
        }
      }

      tableDiff.missing_indexes = [];
      tableDiff.different_indexes = [];
      for (const index of ref.indexMap.values()) {
        if (index.table !== table) continue;
        const targetIndex = target.indexMap.get(`${table}.${index.name}`);
        if (!targetIndex) {
          tableDiff.missing_indexes.push({ name: index.name, unique: index.unique, columns: index.columns });
        } else if (
          targetIndex.unique !== index.unique ||
          targetIndex.columns.join(',') !== index.columns.join(',')
        ) {
          tableDiff.different_indexes.push({
            name: index.name,
            reference: { unique: index.unique, columns: index.columns },
            target: { unique: targetIndex.unique, columns: targetIndex.columns },
          });
        }
      }

      result.summary.missing_columns += tableDiff.missing_columns.length;
      result.summary.extra_columns += tableDiff.extra_columns.length;
      result.summary.changed_columns += tableDiff.changed_columns.length;
      result.summary.missing_foreign_keys += tableDiff.missing_foreign_keys.length;
      result.summary.different_foreign_keys += tableDiff.different_foreign_keys.length;
      result.summary.missing_indexes += tableDiff.missing_indexes.length;
      result.summary.different_indexes += tableDiff.different_indexes.length;

      if (
        tableDiff.missing_columns.length ||
        tableDiff.extra_columns.length ||
        tableDiff.changed_columns.length ||
        tableDiff.missing_foreign_keys.length ||
        tableDiff.different_foreign_keys.length ||
        tableDiff.missing_indexes.length ||
        tableDiff.different_indexes.length
      ) {
        result.tables[table] = tableDiff;
      }
    }

    result.summary.missing_tables = result.missing_tables.length;
    result.summary.extra_tables = result.extra_tables.length;

    console.log(`المرجع: ${REFERENCE_DB}  |  الهدف: ${TARGET_DB}`);
    console.log(
      `الجداول: ${result.summary.missing_tables} ناقص، ${result.summary.extra_tables} زائد | ` +
        `الأعمدة: ${result.summary.missing_columns} ناقص، ${result.summary.extra_columns} زائد، ` +
        `${result.summary.changed_columns} مختلف`
    );
    console.log(
      `المفاتيح: ${result.summary.missing_foreign_keys} ناقص، ` +
        `${result.summary.different_foreign_keys} مختلف | ` +
        `الفهارس: ${result.summary.missing_indexes} ناقص، ${result.summary.different_indexes} مختلف`
    );
    if (result.missing_tables.length) console.log(`  جداول ناقصة: ${result.missing_tables.join(', ')}`);
    for (const [table, diff] of Object.entries(result.tables)) {
      const parts = [];
      if (diff.missing_columns.length) parts.push(`${diff.missing_columns.length} عمود ناقص`);
      if (diff.extra_columns.length) parts.push(`${diff.extra_columns.length} عمود زائد`);
      if (diff.changed_columns.length) parts.push(`${diff.changed_columns.length} عمود مختلف`);
      if (diff.missing_indexes.length) parts.push(`${diff.missing_indexes.length} فهرس ناقص`);
      if (diff.missing_foreign_keys.length) parts.push(`${diff.missing_foreign_keys.length} مفتاح ناقص`);
      console.log(`  ${table}: ${parts.join('، ')}`);
    }

    if (OUT_FILE) {
      const full = path.isAbsolute(OUT_FILE) ? OUT_FILE : path.join(process.cwd(), OUT_FILE);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, JSON.stringify(result, null, 2) + '\n', 'utf8');
      console.log(`\nتم حفظ التقرير: ${full}`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('فشل مقارنة البنية:', err.message);
  process.exit(1);
});
