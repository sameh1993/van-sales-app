const { db, pool } = require('./base');
const money = require('../lib/money');
const documentSequenceModel = require('./documentSequenceModel');
const accountingModel = require('./accountingModel');

const PARTY_RULES = accountingModel.PARTY_RULES;

function toDateString(date) {
  if (!date) throw new Error('تاريخ الأرصدة الافتتاحية مطلوب');
  if (typeof date === 'string') return date.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function normalizeAmount(value, label) {
  if (value === null || value === undefined || value === '') return '0.0000';
  const text = String(value).trim();
  let normalized;
  try { normalized = money.round(text, 4); } catch (err) { throw new Error(`${label} غير صالح`); }
  if (money.lt(normalized, '0')) throw new Error(`${label} لا يمكن أن يكون سالبًا`);
  const plain = normalized.startsWith('-') ? normalized.slice(1) : normalized;
  const [intPart, frac = ''] = plain.split('.');
  if (intPart.length > 14 || frac.length > 4) throw new Error(`${label} يتجاوز الدقة المسموحة (18,4)`);
  return normalized;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function list(conn) {
  const [rows] = await db(conn).query(
    `SELECT b.*, u.name AS created_by_name, p.name AS posted_by_name, je.entry_no AS journal_entry_no
       FROM opening_balance_batches b
       LEFT JOIN users u ON u.id = b.created_by
       LEFT JOIN users p ON p.id = b.posted_by
       LEFT JOIN journal_entries je ON je.id = b.journal_entry_id
      ORDER BY b.id DESC`
  );
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT b.*, u.name AS created_by_name, p.name AS posted_by_name, je.entry_no AS journal_entry_no
       FROM opening_balance_batches b
       LEFT JOIN users u ON u.id = b.created_by
       LEFT JOIN users p ON p.id = b.posted_by
       LEFT JOIN journal_entries je ON je.id = b.journal_entry_id
      WHERE b.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findLines(batchId, conn) {
  const [rows] = await db(conn).query(
    `SELECT l.*, a.code AS account_code, a.name AS account_name, a.account_type,
            CASE
              WHEN l.party_type='customer' THEN c.name
              WHEN l.party_type='supplier' THEN s.name
              WHEN l.party_type='rep_treasury' THEN t.name
              ELSE NULL
            END AS party_name
       FROM opening_balance_lines l
       JOIN accounts a ON a.id = l.account_id
       LEFT JOIN customers c ON l.party_type='customer' AND c.id = l.party_id
       LEFT JOIN suppliers s ON l.party_type='supplier' AND s.id = l.party_id
       LEFT JOIN treasuries t ON l.party_type='rep_treasury' AND t.id = l.party_id
      WHERE l.batch_id = ?
      ORDER BY l.id`,
    [batchId]
  );
  return rows;
}

async function hasPostedJournalEntries(conn) {
  const [rows] = await db(conn).query(
    `SELECT id FROM journal_entries WHERE status IN ('posted','reversed') LIMIT 1`
  );
  return rows.length > 0;
}

async function hasPostedOpeningBatch(conn) {
  const [rows] = await db(conn).query(
    `SELECT id FROM opening_balance_batches WHERE status = 'posted' LIMIT 1`
  );
  return rows.length > 0;
}

async function getFormData(conn) {
  const [accounts] = await db(conn).query(
    `SELECT id, code, name, account_type, normal_balance
       FROM accounts WHERE is_active = 1 AND is_postable = 1 ORDER BY code`
  );
  const [customers] = await db(conn).query(
    `SELECT id, name FROM customers WHERE is_active = 1 ORDER BY name`
  );
  const [suppliers] = await db(conn).query(
    `SELECT id, name FROM suppliers WHERE is_active = 1 ORDER BY name`
  );
  const [treasuries] = await db(conn).query(
    `SELECT t.id, t.name, t.type, t.rep_id
       FROM treasuries t WHERE t.is_active = 1 ORDER BY t.type, t.name`
  );
  return { accounts, customers, suppliers, treasuries, partyRules: PARTY_RULES };
}

function normalizeLineInput(line, index) {
  if (!isPlainObject(line)) throw new Error(`سطر الرصيد الافتتاحي رقم ${index + 1} غير صالح`);
  const accountId = Number(line.account_id || line.accountId);
  if (!Number.isInteger(accountId) || accountId <= 0) throw new Error(`يجب اختيار حساب للسطر رقم ${index + 1}`);
  const debit = normalizeAmount(line.debit, `مدين السطر ${index + 1}`);
  const credit = normalizeAmount(line.credit, `دائن السطر ${index + 1}`);
  if (money.isZero(debit) && money.isZero(credit)) throw new Error(`السطر رقم ${index + 1} يجب أن يحتوي مبلغًا مدينًا أو دائنًا`);
  if (!money.isZero(debit) && !money.isZero(credit)) throw new Error(`السطر رقم ${index + 1} لا يمكن أن يكون مدينًا ودائنًا معًا`);
  const partyType = line.party_type || line.partyType || null;
  const partyIdRaw = line.party_id || line.partyId;
  const partyId = partyIdRaw ? Number(partyIdRaw) : null;
  return {
    accountId,
    debit,
    credit,
    partyType: partyType ? String(partyType) : null,
    partyId: partyId && Number.isInteger(partyId) && partyId > 0 ? partyId : null,
    lineNote: line.line_note || line.note || null,
  };
}

async function loadAccountsMap(accountIds, conn) {
  const [rows] = await db(conn).query(
    `SELECT id, code, name, is_active, is_postable FROM accounts WHERE id IN (?)`,
    [accountIds]
  );
  const map = new Map();
  for (const row of rows) map.set(Number(row.id), row);
  return map;
}

async function assertPartyExists(line, account, conn) {
  const rule = PARTY_RULES[account.code];
  if (rule) {
    if (line.partyType !== rule || !line.partyId) {
      throw new Error(`حساب ${account.code} - ${account.name} يتطلب تحديد الطرف الصحيح`);
    }
    if (rule === 'customer') {
      const [rows] = await db(conn).query('SELECT id FROM customers WHERE id = ? LIMIT 1', [line.partyId]);
      if (!rows.length) throw new Error(`العميل المحدد للسطر الحساب ${account.code} غير موجود`);
    } else if (rule === 'supplier') {
      const [rows] = await db(conn).query('SELECT id FROM suppliers WHERE id = ? LIMIT 1', [line.partyId]);
      if (!rows.length) throw new Error(`المورد المحدد للسطر الحساب ${account.code} غير موجود`);
    } else if (rule === 'rep_treasury') {
      const [rows] = await db(conn).query('SELECT id FROM treasuries WHERE id = ? LIMIT 1', [line.partyId]);
      if (!rows.length) throw new Error(`الخزنة المحددة للسطر الحساب ${account.code} غير موجودة`);
    }
  } else {
    if (line.partyType || line.partyId) {
      throw new Error(`حساب ${account.code} - ${account.name} لا يقبل طرفًا`);
    }
  }
}

async function createDraft({ openingDate, notes, lines, userId }) {
  if (!Array.isArray(lines) || lines.length === 0) throw new Error('يجب إدخال سطر واحد على الأقل للأرصدة الافتتاحية');
  const normalizedDate = toDateString(openingDate);
  const normalizedLines = lines.map(normalizeLineInput);
  const accountIds = [...new Set(normalizedLines.map((l) => l.accountId))];

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (await hasPostedOpeningBatch(conn)) throw new Error('تم ترحيل أرصدة افتتاحية من قبل ولا يمكن إنشاؤها مرة أخرى');
    if (await hasPostedJournalEntries(conn)) throw new Error('لا يمكن إنشاء أرصدة افتتاحية بعد وجود قيود مرحّلة');

    const accountsMap = await loadAccountsMap(accountIds, conn);
    let totalDebit = '0.0000';
    let totalCredit = '0.0000';

    for (const line of normalizedLines) {
      const account = accountsMap.get(line.accountId);
      if (!account) throw new Error('أحد الحسابات المحددة غير موجود');
      if (!Number(account.is_active)) throw new Error(`الحساب ${account.code} غير نشط`);
      if (!Number(account.is_postable)) throw new Error(`الحساب ${account.code} غير قابل للترحيل`);
      await assertPartyExists(line, account, conn);
      totalDebit = money.add(totalDebit, line.debit);
      totalCredit = money.add(totalCredit, line.credit);
    }

    if (!money.eq(totalDebit, totalCredit)) throw new Error('إجمالي المدين يجب أن يساوي إجمالي الدائن');
    if (money.isZero(totalDebit)) throw new Error('لا يمكن حفظ أرصدة افتتاحية بقيمة صفرية');

    const batchNo = await documentSequenceModel.nextNumber(conn, 'OB', new Date().getFullYear());
    const [result] = await db(conn).query(
      `INSERT INTO opening_balance_batches
        (batch_no, opening_date, status, total_debit, total_credit, notes, created_by)
       VALUES (?, ?, 'draft', ?, ?, ?, ?)`,
      [batchNo, normalizedDate, totalDebit, totalCredit, notes || null, userId]
    );
    const batchId = result.insertId;

    for (const line of normalizedLines) {
      await db(conn).query(
        `INSERT INTO opening_balance_lines
          (batch_id, account_id, party_type, party_id, debit, credit, line_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [batchId, line.accountId, line.partyType, line.partyId, line.debit, line.credit, line.lineNote || null]
      );
    }

    await conn.commit();
    return { id: batchId, batch_no: batchNo };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function applySubledgerImpact(conn, line, account) {
  const rule = PARTY_RULES[account.code];
  if (!rule) return;
  // Keep subledger balances consistent with existing models.
  if (account.code === '1103') { // customers receivable
    if (!money.isZero(line.debit)) await db(conn).query('UPDATE customers SET balance = balance + ? WHERE id = ?', [line.debit, line.partyId]);
    if (!money.isZero(line.credit)) await db(conn).query('UPDATE customers SET balance = balance - ? WHERE id = ?', [line.credit, line.partyId]);
  } else if (account.code === '2101') { // suppliers payable
    if (!money.isZero(line.credit)) await db(conn).query('UPDATE suppliers SET balance = balance + ? WHERE id = ?', [line.credit, line.partyId]);
    if (!money.isZero(line.debit)) await db(conn).query('UPDATE suppliers SET balance = balance - ? WHERE id = ?', [line.debit, line.partyId]);
  } else if (account.code === '1109') { // rep treasury
    if (!money.isZero(line.debit)) await db(conn).query('UPDATE treasuries SET balance = balance + ? WHERE id = ?', [line.debit, line.partyId]);
    if (!money.isZero(line.credit)) await db(conn).query('UPDATE treasuries SET balance = balance - ? WHERE id = ?', [line.credit, line.partyId]);
  }
  // 2104 (customer advance) is GL-only here; no customer.balance mutation to avoid conflicting semantics.
}

async function postBatch(batchId, userId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [batches] = await db(conn).query(
      `SELECT * FROM opening_balance_batches WHERE id = ? FOR UPDATE`,
      [batchId]
    );
    const batch = batches[0];
    if (!batch) throw new Error('دفعة الأرصدة الافتتاحية غير موجودة');
    if (batch.status === 'posted') {
      await conn.commit();
      return { id: batch.id, alreadyPosted: true, journal_entry_id: batch.journal_entry_id };
    }
    if (batch.status !== 'draft') throw new Error('لا يمكن ترحيل هذه الدفعة');

    if (await hasPostedOpeningBatch(conn)) throw new Error('تم ترحيل أرصدة افتتاحية من قبل');
    if (await hasPostedJournalEntries(conn)) throw new Error('لا يمكن ترحيل أرصدة افتتاحية بعد وجود قيود مرحّلة');

    const [lines] = await db(conn).query(
      `SELECT l.*, a.code AS account_code, a.name AS account_name, a.is_active, a.is_postable
         FROM opening_balance_lines l
         JOIN accounts a ON a.id = l.account_id
        WHERE l.batch_id = ?
        ORDER BY l.id FOR UPDATE`,
      [batchId]
    );
    if (!lines.length) throw new Error('دفعة الأرصدة الافتتاحية لا تحتوي على سطور');

    let totalDebit = '0.0000';
    let totalCredit = '0.0000';
    const journalLines = [];

    for (const line of lines) {
      if (!Number(line.is_active) || !Number(line.is_postable)) {
        throw new Error(`الحساب ${line.account_code} غير صالح للترحيل`);
      }
      await assertPartyExists({ partyType: line.party_type, partyId: line.party_id }, { code: line.account_code, name: line.account_name }, conn);
      totalDebit = money.add(totalDebit, line.debit);
      totalCredit = money.add(totalCredit, line.credit);
      journalLines.push({
        accountCode: line.account_code,
        debit: line.debit,
        credit: line.credit,
        partyType: line.party_type || null,
        partyId: line.party_id || null,
        lineDescription: line.line_note || `رصيد افتتاحي ${line.account_code}`,
      });
    }

    if (!money.eq(totalDebit, totalCredit)) throw new Error('القيد الافتتاحي غير متوازن');
    if (!money.eq(totalDebit, batch.total_debit) || !money.eq(totalCredit, batch.total_credit)) {
      throw new Error('إجماليات الدفعة لا تطابق السطور');
    }

    const { entryId } = await accountingModel.postEntry(conn, {
      entryDate: batch.opening_date,
      description: `أرصدة افتتاحية ${batch.batch_no}`,
      sourceType: 'opening_balance',
      sourceId: batch.id,
      eventType: 'opening',
      createdBy: userId,
      lines: journalLines,
    });

    for (const line of lines) {
      await applySubledgerImpact(conn, line, { code: line.account_code });
    }

    await db(conn).query(
      `UPDATE opening_balance_batches
          SET status='posted', journal_entry_id=?, posted_by=?, posted_at=NOW()
        WHERE id=? AND status='draft'`,
      [entryId, userId, batchId]
    );

    await conn.commit();
    return { id: batchId, journal_entry_id: entryId, alreadyPosted: false };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  list,
  findById,
  findLines,
  getFormData,
  hasPostedJournalEntries,
  hasPostedOpeningBatch,
  createDraft,
  postBatch,
};
