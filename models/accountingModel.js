/**
 * المحاسبة ذات القيد المزدوج: الفترات، ترقيم القيود، والترحيل.
 *
 * كل الدوال بتشتغل جوه transaction المستدعي (مش بتعمل begin/commit بنفسها).
 * العقد الكامل في specs/002-sales-invoice/contracts/journal-posting.md
 */
const { db } = require('./base');
const money = require('../lib/money');
const documentSequenceModel = require('./documentSequenceModel');

/** الأطراف المسموحة على كل حساب في هذه الشريحة (FR-029) */
const PARTY_RULES = {
  '1103': 'customer',
  '1109': 'rep_treasury',
  '2104': 'customer',
  '2101': 'supplier',
};

function toDateString(date) {
  if (!date) throw new Error('تاريخ القيد مطلوب');
  if (typeof date === 'string') return date.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** يرفض المبالغ السالبة أو التي لها أكثر من 4 خانات عشرية */
function normalizeAmount(value, label) {
  if (value === null || value === undefined || value === '') return '0.0000';
  const text = String(value).trim();
  const fraction = text.split('.')[1] || '';
  if (fraction.length > 4) {
    throw new Error(`${label} له أكثر من 4 خانات عشرية: ${text}`);
  }
  const units = money.toUnits(text);
  if (units < 0n) throw new Error(`${label} لا يقبل قيمة سالبة: ${text}`);
  return money.fromUnits(units);
}

/**
 * الفترة المفتوحة التي يقع فيها التاريخ + السنة المالية (بقراءة FOR UPDATE).
 * @returns {Promise<{period: object, fiscalYear: object}>}
 */
async function getOpenPeriod(conn, entryDate) {
  const date = toDateString(entryDate);

  const [rows] = await db(conn).query(
    `SELECT p.id AS period_id, p.name AS period_name, p.start_date, p.end_date,
            p.status AS period_status,
            fy.id AS fiscal_year_id, fy.name AS fiscal_year_name, fy.status AS fiscal_year_status
     FROM accounting_periods p
     JOIN fiscal_years fy ON fy.id = p.fiscal_year_id
     WHERE ? >= p.start_date AND ? <= p.end_date
     ORDER BY p.start_date DESC
     LIMIT 1
     FOR UPDATE`,
    [date, date]
  );

  const row = rows[0];
  if (!row) throw new Error('لا توجد فترة محاسبية لهذا التاريخ');
  if (row.period_status !== 'open') throw new Error('الفترة المحاسبية مقفولة');
  if (row.fiscal_year_status !== 'open') throw new Error('السنة المالية مقفولة');

  return {
    period: {
      id: row.period_id,
      name: row.period_name,
      startDate: row.start_date,
      endDate: row.end_date,
    },
    fiscalYear: {
      id: row.fiscal_year_id,
      name: row.fiscal_year_name,
    },
  };
}

/** رقم قيد بصيغة JE-YYYY-NNNNNN (نفس عدّاد المستندات) */
async function nextEntryNo(conn, year) {
  return documentSequenceModel.nextNumber(conn, 'JE', year);
}

/** يجيب الحسابات المطلوبة مرة واحدة ويرفض الناقص/الأب/غير المفعّل */
async function resolveAccounts(conn, codes) {
  const unique = [...new Set(codes)];
  if (!unique.length) throw new Error('القيد بدون سطور');

  const [rows] = await db(conn).query(
    'SELECT id, code, name, is_postable, is_active FROM accounts WHERE code IN (?)',
    [unique]
  );
  const byCode = new Map(rows.map((row) => [row.code, row]));

  for (const code of unique) {
    const account = byCode.get(code);
    if (!account) throw new Error(`الحساب ${code} غير موجود في دليل الحسابات`);
    if (!Number(account.is_postable)) {
      throw new Error(`الحساب ${code} غير قابل للترحيل (حساب أب)`);
    }
    if (!Number(account.is_active)) throw new Error(`الحساب ${code} غير مفعّل`);
  }
  return byCode;
}

/** يتحقق من الأطراف: النوع مسموح على الحساب، والرقم مطلوب مع النوع */
function assertParty(line, accountCode) {
  const allowed = PARTY_RULES[accountCode];
  const partyType = line.partyType || null;
  const partyId = line.partyId ?? null;

  if (!partyType) {
    if (partyId !== null) {
      throw new Error(`party_type مطلوب مع party_id على الحساب ${accountCode}`);
    }
    return null;
  }

  if (!allowed) throw new Error(`نوع الطرف غير مسموح على الحساب ${accountCode}`);
  if (partyType !== allowed) {
    throw new Error(`نوع الطرف ${partyType} غير مسموح على الحساب ${accountCode}`);
  }
  if (!partyId) throw new Error(`رقم الطرف مطلوب مع ${partyType} على الحساب ${accountCode}`);

  return { partyType, partyId };
}

/**
 * يرحّل قيدًا متوازنًا مرتبطًا بمصدره، ويمنع الترحيل المزدوج.
 *
 * @param {object} conn اتصال transaction إلزامي
 * @param {object} payload { entryDate, description, sourceType, sourceId, eventType, createdBy, lines }
 * @returns {Promise<{entryId: number, entryNo: string}>}
 */
async function postEntry(conn, payload) {
  if (!conn) throw new Error('postEntry لازم يتنادى جوه transaction');

  const {
    entryDate, description, sourceType, sourceId,
    eventType = 'sale', createdBy = null, lines = [],
  } = payload || {};

  if (!sourceType) throw new Error('نوع مصدر القيد مطلوب');
  if (sourceId === null || sourceId === undefined || sourceId === '') {
    throw new Error('رقم مصدر القيد مطلوب');
  }
  if (!description) throw new Error('وصف القيد مطلوب');

  const date = toDateString(entryDate);
  const { period, fiscalYear } = await getOpenPeriod(conn, date);

  // 1) تطبيع السطور وحذف الصفري
  const prepared = [];
  for (const [index, line] of lines.entries()) {
    if (!line || !line.accountCode) {
      throw new Error(`السطر رقم ${index + 1} بدون حساب`);
    }
    const debit = normalizeAmount(line.debit, 'المدين');
    const credit = normalizeAmount(line.credit, 'الدائن');

    if (money.isZero(debit) && money.isZero(credit)) continue;
    if (!money.isZero(debit) && !money.isZero(credit)) {
      throw new Error(`السطر رقم ${index + 1} لازم يكون مدين أو دائن، مش الاثنين`);
    }

    prepared.push({
      accountCode: String(line.accountCode),
      debit,
      credit,
      description: line.description || null,
      party: assertParty(line, String(line.accountCode)),
    });
  }

  if (prepared.length < 2) {
    throw new Error('القيد لازم يحتوي على سطرين على الأقل');
  }

  // 2) الحسابات
  const accounts = await resolveAccounts(conn, prepared.map((line) => line.accountCode));

  // 3) التوازن بمقياس 4 وبـ BigInt
  let totalDebit = 0n;
  let totalCredit = 0n;
  for (const line of prepared) {
    totalDebit += money.toUnits(line.debit);
    totalCredit += money.toUnits(line.credit);
  }
  if (totalDebit !== totalCredit) {
    throw new Error(
      `القيد غير متوازن: مدين ${money.fromUnits(totalDebit)} مقابل دائن ${money.fromUnits(totalCredit)}`
    );
  }

  // 4) منع الترحيل المزدوج لنفس المصدر
  const [duplicates] = await db(conn).query(
    `SELECT id FROM journal_entries
     WHERE source_type = ? AND source_id = ? AND event_type = ?
     FOR UPDATE`,
    [sourceType, sourceId, eventType]
  );
  if (duplicates.length) throw new Error('تم ترحيل هذا المصدر والقيد من قبل');

  // 5) الترقيم والإدراج
  const entryNo = await nextEntryNo(conn, Number(date.slice(0, 4)));

  const [header] = await db(conn).query(
    `INSERT INTO journal_entries
       (entry_no, entry_date, fiscal_year_id, period_id, description,
        source_type, source_id, event_type, created_by)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      entryNo, date, fiscalYear.id, period.id, String(description).slice(0, 255),
      sourceType, sourceId, eventType, createdBy,
    ]
  );

  const entryId = header.insertId;
  for (const [index, line] of prepared.entries()) {
    const account = accounts.get(line.accountCode);
    await db(conn).query(
      `INSERT INTO journal_lines
         (journal_entry_id, line_no, account_id, debit, credit, party_type, party_id, description)
       VALUES (?,?,?,?,?,?,?,?)`,
      [
        entryId,
        index + 1,
        account.id,
        line.debit,
        line.credit,
        line.party ? line.party.partyType : null,
        line.party ? line.party.partyId : null,
        line.description ? String(line.description).slice(0, 255) : null,
      ]
    );
  }

  return { entryId, entryNo };
}

/**
 * يعكس قيدًا مرحّلًا بقيد جديد في فترة مفتوحة، ثم يعلّم الأصل بأنه معكوس.
 * لا يتم تعديل أي سطر مالي سابق.
 */
async function reverseEntry(conn, entryId, options = {}) {
  if (!conn) throw new Error('reverseEntry لازم يتنادى جوه transaction');
  if (!entryId) throw new Error('رقم القيد المطلوب عكسه مفقود');

  const [headers] = await db(conn).query(
    `SELECT id, entry_no, entry_date, description, status, reversed_entry_id
       FROM journal_entries WHERE id = ? FOR UPDATE`, [entryId]
  );
  const entry = headers[0];
  if (!entry) throw new Error('القيد المطلوب عكسه غير موجود');
  if (entry.status !== 'posted') throw new Error('لا يمكن عكس قيد غير مرحّل');
  if (entry.reversed_entry_id) throw new Error('تم عكس هذا القيد بالفعل');

  const [rows] = await db(conn).query(
    `SELECT l.debit, l.credit, l.party_type AS partyType, l.party_id AS partyId,
            l.description AS lineDescription, a.code AS accountCode
       FROM journal_lines l JOIN accounts a ON a.id = l.account_id
      WHERE l.journal_entry_id = ? ORDER BY l.line_no`, [entryId]
  );
  if (rows.length < 2) throw new Error('القيد الأصلي لا يحتوي على سطور صالحة للعكس');

  const reversalDate = options.entryDate || entry.entry_date;
  const reason = String(options.reason || 'تصحيح قيد').trim();
  if (!reason) throw new Error('سبب عكس القيد مطلوب');
  const posted = await postEntry(conn, {
    entryDate: reversalDate,
    description: `عكس القيد ${entry.entry_no}: ${reason}`,
    sourceType: 'journal_entry_reversal',
    sourceId: entry.id,
    eventType: 'reversal',
    createdBy: options.createdBy ?? null,
    lines: rows.map((line) => ({
      accountCode: line.accountCode,
      debit: line.credit,
      credit: line.debit,
      partyType: line.partyType,
      partyId: line.partyId,
      description: line.lineDescription || `عكس ${entry.entry_no}`,
    })),
  });

  await db(conn).query(
    `UPDATE journal_entries SET status = 'reversed', reversed_entry_id = ? WHERE id = ?`,
    [posted.entryId, entry.id]
  );
  return { ...posted, originalEntryId: entry.id };
}

/** إغلاق فترة مفتوحة بعد التأكد من عدم وجود مسودات معلقة. */
async function closePeriod(conn, periodId) {
  if (!conn) throw new Error('closePeriod لازم يتنادى جوه transaction');
  if (!periodId) throw new Error('رقم الفترة مطلوب');
  const [rows] = await db(conn).query(
    `SELECT p.id, p.status, p.name, p.fiscal_year_id, fy.status AS fiscal_year_status
       FROM accounting_periods p JOIN fiscal_years fy ON fy.id = p.fiscal_year_id
      WHERE p.id = ? FOR UPDATE`, [periodId]
  );
  const period = rows[0];
  if (!period) throw new Error('الفترة المحاسبية غير موجودة');
  if (period.status !== 'open' || period.fiscal_year_status !== 'open') {
    throw new Error('الفترة أو السنة المالية مقفولة بالفعل');
  }
  const [[pending]] = await db(conn).query(
    `SELECT COUNT(*) AS count FROM journal_entries
      WHERE period_id = ? AND status NOT IN ('posted','reversed')`, [periodId]
  );
  if (Number(pending.count) > 0) throw new Error('لا يمكن إغلاق فترة بها قيود غير مرحّلة');
  await db(conn).query(
    `UPDATE accounting_periods SET status = 'closed', closed_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [periodId]
  );
  return { periodId: period.id, name: period.name };
}

module.exports = {
  getOpenPeriod,
  nextEntryNo,
  postEntry,
  reverseEntry,
  closePeriod,
  toDateString,
  PARTY_RULES,
};
