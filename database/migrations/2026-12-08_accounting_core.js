/**
 * ترحيل قاعدة بيانات موجودة لتأسيس المحاسبة ذات القيد المزدوج (002-sales-invoice):
 *
 * 1. الجداول الستة: accounts, fiscal_years, accounting_periods,
 *    journal_entries, journal_lines, settings.
 * 2. items.avg_cost + invoice_items.unit_cost (Snapshot التكلفة).
 * 3. دليل الحسابات (آباء غير قابلة للترحيل + الحسابات الورقية).
 * 4. السنة المالية الحالية + 12 فترة شهرية مفتوحة.
 * 5. الإعداد الافتراضي inventory_cost_method = moving_average.
 *
 * التشغيل:
 *   node database/migrations/2026-12-08_accounting_core.js
 *
 * السكربت آمن للتشغيل أكثر من مرة (Idempotent).
 */
require('dotenv').config();
const pool = require('../../config/db');

const FISCAL_YEAR = new Date().getFullYear();
const FISCAL_START = `${FISCAL_YEAR}-01-01`;
const FISCAL_END = `${FISCAL_YEAR}-12-31`;

/** دليل الحسابات: الآباء أولًا ثم الأبناء (parent = كود الأب) */
const CHART = [
  { code: '1', name: 'الأصول', nameEn: 'Assets', parent: null, type: 'asset', normal: 'debit', postable: 0 },
  { code: '11', name: 'الأصول المتداولة', nameEn: 'Current assets', parent: '1', type: 'asset', normal: 'debit', postable: 0 },
  { code: '12', name: 'الأصول غير المتداولة', nameEn: 'Non-current assets', parent: '1', type: 'asset', normal: 'debit', postable: 0 },
  { code: '2', name: 'الالتزامات', nameEn: 'Liabilities', parent: null, type: 'liability', normal: 'credit', postable: 0 },
  { code: '21', name: 'الالتزامات المتداولة', nameEn: 'Current liabilities', parent: '2', type: 'liability', normal: 'credit', postable: 0 },
  { code: '22', name: 'الالتزامات غير المتداولة', nameEn: 'Non-current liabilities', parent: '2', type: 'liability', normal: 'credit', postable: 0 },
  { code: '3', name: 'حقوق الملكية', nameEn: 'Equity', parent: null, type: 'equity', normal: 'credit', postable: 0 },
  { code: '4', name: 'الإيرادات', nameEn: 'Revenue', parent: null, type: 'revenue', normal: 'credit', postable: 0 },
  { code: '5', name: 'المصروفات', nameEn: 'Expenses', parent: null, type: 'expense', normal: 'debit', postable: 0 },

  { code: '1101', name: 'النقدية - الخزنة الرئيسية', nameEn: 'Cash on hand - main treasury', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1102', name: 'النقدية بالبنك', nameEn: 'Cash at bank', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1103', name: 'العملاء (مدينون)', nameEn: 'Accounts receivable - customers', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1104', name: 'المخزون - المخزن الرئيسي', nameEn: 'Inventory - main warehouse', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1105', name: 'المخزون - مخازن المناديب', nameEn: 'Inventory - rep warehouses', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1106', name: 'ضريبة القيمة المضافة - مدخلات', nameEn: 'VAT input (recoverable)', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1107', name: 'مصروفات مدفوعة مقدمًا', nameEn: 'Prepaid expenses', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1108', name: 'دفعات مقدمة للموردين', nameEn: 'Advances to suppliers', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1109', name: 'النقدية - خزائن المناديب', nameEn: 'Cash - rep treasuries', parent: '11', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1201', name: 'سيارات ووسائل نقل', nameEn: 'Vehicles', parent: '12', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1202', name: 'أجهزة ومعدات', nameEn: 'Equipment and furniture', parent: '12', type: 'asset', normal: 'debit', postable: 1 },
  { code: '1203', name: 'مجمع إهلاك السيارات', nameEn: 'Accumulated depreciation - vehicles', parent: '12', type: 'asset', normal: 'credit', postable: 1 },
  { code: '1204', name: 'مجمع إهلاك المعدات', nameEn: 'Accumulated depreciation - equipment', parent: '12', type: 'asset', normal: 'credit', postable: 1 },

  { code: '2101', name: 'الموردون (دائنون)', nameEn: 'Accounts payable - suppliers', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2102', name: 'ضريبة القيمة المضافة - مخرجات', nameEn: 'VAT output (payable)', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2103', name: 'مصروفات مستحقة', nameEn: 'Accrued expenses', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2104', name: 'دفعات مقدمة من العملاء', nameEn: 'Customer advances', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2105', name: 'مستحقات المناديب (عمولات/مصروفات)', nameEn: 'Due to reps (commissions/expenses)', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2106', name: 'رواتب مستحقة', nameEn: 'Salaries payable', parent: '21', type: 'liability', normal: 'credit', postable: 1 },
  { code: '2201', name: 'قروض طويلة الأجل', nameEn: 'Long-term loans', parent: '22', type: 'liability', normal: 'credit', postable: 1 },

  { code: '3101', name: 'رأس المال', nameEn: 'Capital', parent: '3', type: 'equity', normal: 'credit', postable: 1 },
  { code: '3102', name: 'الأرباح المحتجزة', nameEn: 'Retained earnings', parent: '3', type: 'equity', normal: 'credit', postable: 1 },
  { code: '3103', name: 'أرباح العام الحالي', nameEn: 'Current year profit', parent: '3', type: 'equity', normal: 'credit', postable: 1 },
  { code: '3104', name: 'مسحوبات المالك', nameEn: 'Owner drawings', parent: '3', type: 'equity', normal: 'debit', postable: 1 },

  { code: '4101', name: 'إيرادات المبيعات', nameEn: 'Sales revenue', parent: '4', type: 'revenue', normal: 'credit', postable: 1 },
  { code: '4102', name: 'مردودات المبيعات', nameEn: 'Sales returns', parent: '4', type: 'revenue', normal: 'debit', postable: 1 },
  { code: '4104', name: 'إيرادات أخرى', nameEn: 'Other income', parent: '4', type: 'revenue', normal: 'credit', postable: 1 },
  { code: '4110', name: 'خصومات المبيعات', nameEn: 'Sales discounts', parent: '4', type: 'revenue', normal: 'debit', postable: 1 },

  { code: '5101', name: 'تكلفة المبيعات', nameEn: 'Cost of goods sold', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5102', name: 'المشتريات', nameEn: 'Purchases (periodic only)', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5103', name: 'مردودات المشتريات', nameEn: 'Purchase returns', parent: '5', type: 'expense', normal: 'credit', postable: 1 },
  { code: '5104', name: 'خصومات المشتريات', nameEn: 'Purchase discounts', parent: '5', type: 'expense', normal: 'credit', postable: 1 },
  { code: '5105', name: 'الرواتب والأجور', nameEn: 'Salaries and wages', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5106', name: 'الإيجارات', nameEn: 'Rent', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5107', name: 'الكهرباء والمياه', nameEn: 'Utilities', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5108', name: 'النقل والتوزيع', nameEn: 'Transportation and distribution', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5109', name: 'الإهلاك', nameEn: 'Depreciation expense', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5110', name: 'فروق ونقص المخزون', nameEn: 'Inventory loss and damage', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5111', name: 'ديون معدومة', nameEn: 'Bad debt expense', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5112', name: 'مصاريف بنكية', nameEn: 'Bank charges', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5113', name: 'أتعاب مهنية', nameEn: 'Professional fees', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
  { code: '5114', name: 'مصروفات أخرى', nameEn: 'Other expenses', parent: '5', type: 'expense', normal: 'debit', postable: 1 },
];

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

async function tableExists(name) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`, [name]);
  return Number(row.c) > 0;
}

async function columnExists(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]);
  return Number(row.c) > 0;
}

async function ensureSupplierPartyType() {
  const [[row]] = await pool.query(`
    SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'journal_lines'
       AND COLUMN_NAME = 'party_type'`);
  if (!row || !String(row.COLUMN_TYPE).includes("'supplier'")) {
    await pool.query(
      "ALTER TABLE journal_lines MODIFY COLUMN party_type ENUM('customer','supplier','rep_treasury') NULL"
    );
    console.log('  + journal_lines.party_type = supplier');
  }
}

async function addColumn(table, column, definition) {
  if (await columnExists(table, column)) return false;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`  + ${table}.${column}`);
  return true;
}

async function createTable(name, sql) {
  if (await tableExists(name)) {
    console.log(`  = ${name} موجود بالفعل`);
    return;
  }
  await pool.query(sql);
  console.log(`  + جدول ${name}`);
}

async function step(title, fn) {
  process.stdout.write(`\n[${title}]\n`);
  await fn();
}

/** يضيف الحساب لو الكود مش موجود، ويرجّع id بتاعه */
async function ensureAccount(account) {
  const [[existing]] = await pool.query('SELECT id FROM accounts WHERE code = ?', [account.code]);
  if (existing) return existing.id;

  let parentId = null;
  if (account.parent) {
    const [[parent]] = await pool.query('SELECT id FROM accounts WHERE code = ?', [account.parent]);
    if (!parent) throw new Error(`حساب الأب ${account.parent} غير موجود قبل ${account.code}`);
    parentId = parent.id;
  }

  const [result] = await pool.query(
    `INSERT INTO accounts (code, name, name_en, parent_id, account_type, normal_balance, is_postable)
     VALUES (?,?,?,?,?,?,?)`,
    [account.code, account.name, account.nameEn, parentId, account.type, account.normal, account.postable]
  );
  console.log(`  + حساب ${account.code} - ${account.name}`);
  return result.insertId;
}

async function main() {
  console.log('ترحيل قاعدة البيانات: المحاسبة ذات القيد المزدوج ...');

  // ============================================================
  // 1. أعمدة التكلفة
  // ============================================================
  await step('أعمدة التكلفة', async () => {
    await addColumn('items', 'avg_cost',
      "DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'متوسط التكلفة المتحرك على مستوى الشركة (FR-026)'");
    await addColumn('invoice_items', 'unit_cost',
      "DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'Snapshot تكلفة الوحدة وقت البيع (COGS)'");
  });

  // ============================================================
  // 2. جداول المحاسبة
  // ============================================================
  await step('accounts', async () => {
    await createTable('accounts', `
      CREATE TABLE accounts (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        code            VARCHAR(10) NOT NULL UNIQUE,
        name            VARCHAR(150) NOT NULL,
        name_en         VARCHAR(150),
        parent_id       INT UNSIGNED NULL,
        account_type    ENUM('asset','liability','equity','revenue','expense') NOT NULL,
        normal_balance  ENUM('debit','credit') NOT NULL,
        is_postable     TINYINT(1) NOT NULL DEFAULT 0,
        is_active       TINYINT(1) NOT NULL DEFAULT 1,
        created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (parent_id) REFERENCES accounts(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('fiscal_years', async () => {
    await createTable('fiscal_years', `
      CREATE TABLE fiscal_years (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name            VARCHAR(50) NOT NULL UNIQUE,
        start_date      DATE NOT NULL,
        end_date        DATE NOT NULL,
        status          ENUM('open','closed') NOT NULL DEFAULT 'open',
        closed_at       DATETIME NULL,
        created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('accounting_periods', async () => {
    await createTable('accounting_periods', `
      CREATE TABLE accounting_periods (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        fiscal_year_id  INT UNSIGNED NOT NULL,
        name            VARCHAR(50) NOT NULL,
        start_date      DATE NOT NULL,
        end_date        DATE NOT NULL,
        status          ENUM('open','closed') NOT NULL DEFAULT 'open',
        closed_at       DATETIME NULL,
        UNIQUE KEY uq_period_year_start (fiscal_year_id, start_date),
        FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('journal_entries', async () => {
    await createTable('journal_entries', `
      CREATE TABLE journal_entries (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        entry_no        VARCHAR(30) NOT NULL UNIQUE,
        entry_date      DATE NOT NULL,
        fiscal_year_id  INT UNSIGNED NOT NULL,
        period_id       INT UNSIGNED NOT NULL,
        description     VARCHAR(255) NOT NULL,
        source_type     VARCHAR(50) NOT NULL,
        source_id       BIGINT UNSIGNED NOT NULL,
        event_type      VARCHAR(30) NOT NULL DEFAULT 'sale',
        status          ENUM('posted','reversed') NOT NULL DEFAULT 'posted',
        reversed_entry_id BIGINT UNSIGNED NULL,
        created_by      INT UNSIGNED NULL,
        created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_journal_source (source_type, source_id, event_type),
        INDEX idx_journal_entry_date (entry_date),
        INDEX idx_journal_period (period_id),
        FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id),
        FOREIGN KEY (period_id) REFERENCES accounting_periods(id),
        FOREIGN KEY (reversed_entry_id) REFERENCES journal_entries(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('journal_lines', async () => {
    await createTable('journal_lines', `
      CREATE TABLE journal_lines (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        journal_entry_id BIGINT UNSIGNED NOT NULL,
        line_no         SMALLINT UNSIGNED NOT NULL,
        account_id      INT UNSIGNED NOT NULL,
        debit           DECIMAL(18,4) NOT NULL DEFAULT 0,
        credit          DECIMAL(18,4) NOT NULL DEFAULT 0,
        party_type      ENUM('customer','rep_treasury') NULL,
        party_id        INT UNSIGNED NULL,
        description     VARCHAR(255) NULL,
        UNIQUE KEY uq_journal_line_no (journal_entry_id, line_no),
        INDEX idx_journal_account (account_id),
        INDEX idx_journal_party (party_type, party_id),
        FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id) ON DELETE RESTRICT,
        FOREIGN KEY (account_id) REFERENCES accounts(id),
        CONSTRAINT chk_journal_line_amount
          CHECK ((debit = 0 OR credit = 0) AND (debit + credit) > 0)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('settings', async () => {
    await createTable('settings', `
      CREATE TABLE settings (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        setting_key     VARCHAR(64) NOT NULL,
        setting_value   VARCHAR(255) NOT NULL,
        effective_from  DATE NOT NULL,
        updated_by      INT UNSIGNED NULL,
        updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_setting_key_date (setting_key, effective_from),
        FOREIGN KEY (updated_by) REFERENCES users(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  });

  await step('دفتر الأطراف', ensureSupplierPartyType);

  // ============================================================
  // 3. دليل الحسابات
  // ============================================================
  await step('دليل الحسابات', async () => {
    for (const account of CHART) await ensureAccount(account);
  });

  // ============================================================
  // 4. السنة المالية والفترات
  // ============================================================
  let fiscalYearId = null;
  await step(`السنة المالية ${FISCAL_YEAR}`, async () => {
    const name = `السنة المالية ${FISCAL_YEAR}`;
    const [[existing]] = await pool.query('SELECT id FROM fiscal_years WHERE name = ?', [name]);
    if (existing) {
      fiscalYearId = existing.id;
      console.log('  = موجودة بالفعل');
      return;
    }
    const [result] = await pool.query(
      'INSERT INTO fiscal_years (name, start_date, end_date, status) VALUES (?,?,?,?)',
      [name, FISCAL_START, FISCAL_END, 'open']
    );
    fiscalYearId = result.insertId;
    console.log(`  + ${name}`);
  });

  await step(`الفترات الشهرية ${FISCAL_YEAR}`, async () => {
    for (let month = 1; month <= 12; month++) {
      const start = `${FISCAL_YEAR}-${String(month).padStart(2, '0')}-01`;
      const lastDay = new Date(Date.UTC(FISCAL_YEAR, month, 0)).getUTCDate();
      const end = `${FISCAL_YEAR}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const name = `${MONTHS[month - 1]} ${FISCAL_YEAR}`;

      const [[existing]] = await pool.query(
        'SELECT id FROM accounting_periods WHERE fiscal_year_id = ? AND start_date = ?',
        [fiscalYearId, start]
      );
      if (existing) continue;

      await pool.query(
        'INSERT INTO accounting_periods (fiscal_year_id, name, start_date, end_date, status) VALUES (?,?,?,?,?)',
        [fiscalYearId, name, start, end, 'open']
      );
      console.log(`  + ${name}`);
    }
  });

  // ============================================================
  // 5. الإعداد الافتراضي
  // ============================================================
  await step('inventory_cost_method', async () => {
    const [[existing]] = await pool.query(
      'SELECT id FROM settings WHERE setting_key = ? LIMIT 1', ['inventory_cost_method']
    );
    if (existing) {
      console.log('  = موجود بالفعل');
      return;
    }
    await pool.query(
      'INSERT INTO settings (setting_key, setting_value, effective_from) VALUES (?,?,?)',
      ['inventory_cost_method', 'moving_average', FISCAL_START]
    );
    console.log('  + inventory_cost_method = moving_average');
  });

  console.log('\nتم الترحيل بنجاح.');
  await pool.end();
}

main().catch(async (err) => {
  console.error('\nفشل الترحيل:', err.message);
  try { await pool.end(); } catch (_) { /* ignore */ }
  process.exit(1);
});
