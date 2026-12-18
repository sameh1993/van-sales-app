const { db, pool } = require('./base');
const money = require('../lib/money');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');
const documentSequenceModel = require('./documentSequenceModel');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseAmount(value, label = 'المبلغ') {
  let normalized;
  try { normalized = money.round(value, 4); } catch (_e) { throw new Error(`${label} غير صالح`); }
  if (!money.gt(normalized, 0)) throw new Error(`${label} يجب أن يكون أكبر من صفر`);
  return normalized;
}
function parseMoney(value, label, { allowZero = true } = {}) {
  if (value === null || value === undefined || value === '') return '0.0000';
  let normalized;
  try { normalized = money.round(value, 4); } catch (_e) { throw new Error(`${label} غير صالح`); }
  if (money.lt(normalized, 0)) throw new Error(`${label} لا يمكن أن يكون سالبًا`);
  if (!allowZero && !money.gt(normalized, 0)) throw new Error(`${label} يجب أن يكون أكبر من صفر`);
  return normalized;
}
function toDateString(date) {
  if (!date) return new Date().toISOString().slice(0, 10);
  if (typeof date === 'string') return date.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function list(conn) {
  const [rows] = await db(conn).query(
    `SELECT e.*, t.name AS treasury_name, t.type AS treasury_type, u.name AS created_by_name
       FROM cash_expenses e
       JOIN treasuries t ON t.id = e.treasury_id
       LEFT JOIN users u ON u.id = e.created_by
      ORDER BY e.id DESC LIMIT 500`
  );
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT e.*, t.name AS treasury_name, t.type AS treasury_type,
            u.name AS created_by_name, cu.name AS cancelled_by_name, je.entry_no AS journal_entry_no
       FROM cash_expenses e
       JOIN treasuries t ON t.id = e.treasury_id
       LEFT JOIN users u ON u.id = e.created_by
       LEFT JOIN users cu ON cu.id = e.cancelled_by
       LEFT JOIN journal_entries je ON je.id = e.journal_entry_id
      WHERE e.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    `SELECT id, expense_no, status, amount FROM cash_expenses WHERE client_uuid = ? LIMIT 1`,
    [clientUuid]
  );
  return rows[0] || null;
}

async function getFormData(conn) {
  const [treasuries] = await db(conn).query(
    `SELECT id, name, type, rep_id, balance FROM treasuries WHERE is_active = 1 ORDER BY type, name`
  );
  return { treasuries };
}

function cashLineForTreasury(treasury, amount, side) {
  if (treasury.type === 'main') return { accountCode: '1101', [side]: amount };
  return { accountCode: '1109', [side]: amount, partyType: 'rep_treasury', partyId: treasury.id };
}

async function create({ expenseDate, treasuryId, expenseCategory, beneficiary, amount, vatAmount, notes, clientUuid, userId }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرف الطلب غير صالح');
  const normalizedDate = toDateString(expenseDate);
  const category = String(expenseCategory || '').trim();
  if (!category) throw new Error('تصنيف المصروف مطلوب');
  const totalAmount = parseAmount(amount, 'إجمالي المصروف');
  const vat = parseMoney(vatAmount, 'ضريبة المدخلات', { allowZero: true });
  if (money.gt(vat, totalAmount)) throw new Error('ضريبة المدخلات لا يمكن أن تتجاوز إجمالي المصروف');
  const netAmount = money.sub(totalAmount, vat);
  if (!money.gt(netAmount, 0)) throw new Error('صافي المصروف يجب أن يكون أكبر من صفر');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (clientUuid) {
      const replay = await findByClientUuid(clientUuid, conn);
      if (replay) { await conn.commit(); return { id: Number(replay.id), expense_no: replay.expense_no, duplicated: true }; }
    }

    const treasury = await treasuryModel.findForUpdate(treasuryId, conn);
    if (!treasury) throw new Error('الخزنة غير موجودة');
    if (!Number(treasury.is_active)) throw new Error('الخزنة غير نشطة');
    if (money.lt(treasury.balance, totalAmount)) {
      throw new Error(`رصيد الخزنة غير كافٍ (المتاح ${money.round(treasury.balance, 2)} والمطلوب ${money.round(totalAmount, 2)})`);
    }

    const expenseNo = await documentSequenceModel.nextNumber(conn, 'EXP', new Date().getFullYear());
    const [result] = await db(conn).query(
      `INSERT INTO cash_expenses
        (expense_no, expense_date, treasury_id, expense_category, beneficiary, amount, vat_amount, net_amount, notes, status, client_uuid, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`,
      [expenseNo, normalizedDate, treasury.id, category, beneficiary || null, totalAmount, vat, netAmount, notes || null, clientUuid || null, userId]
    );
    const expenseId = result.insertId;

    await treasuryModel.applyTransaction(conn, {
      fromTreasuryId: treasury.id,
      amount: totalAmount,
      type: 'expense',
      refTable: 'cash_expenses',
      refId: expenseId,
      date: normalizedDate,
      description: `سند صرف ${expenseNo} - ${category}`,
      createdBy: userId,
    });

    const lines = [
      { accountCode: '5104', debit: netAmount },
    ];
    if (money.gt(vat, 0)) lines.push({ accountCode: '2202', debit: vat });
    lines.push(cashLineForTreasury(treasury, totalAmount, 'credit'));

    const { entryId } = await accountingModel.postEntry(conn, {
      entryDate: normalizedDate,
      description: `سند صرف ${expenseNo} - ${category}`,
      sourceType: 'cash_expense',
      sourceId: expenseId,
      eventType: 'expense',
      createdBy: userId,
      lines,
    });

    await db(conn).query('UPDATE cash_expenses SET journal_entry_id = ? WHERE id = ?', [entryId, expenseId]);
    await conn.commit();
    return { id: expenseId, expense_no: expenseNo, duplicated: false };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && clientUuid) {
      const replay = await findByClientUuid(clientUuid).catch(() => null);
      if (replay) return { id: Number(replay.id), expense_no: replay.expense_no, duplicated: true };
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function cancel({ id, userId, reason }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await db(conn).query('SELECT * FROM cash_expenses WHERE id = ? FOR UPDATE', [id]);
    const expense = rows[0];
    if (!expense) throw new Error('سند الصرف غير موجود');
    if (expense.status === 'cancelled') { await conn.commit(); return { id: expense.id, alreadyCancelled: true }; }
    if (expense.status !== 'posted') throw new Error('لا يمكن إلغاء هذا السند');

    const treasury = await treasuryModel.findForUpdate(expense.treasury_id, conn);
    if (!treasury) throw new Error('الخزنة المرتبطة بالسند غير موجودة');

    await treasuryModel.applyTransaction(conn, {
      toTreasuryId: treasury.id,
      amount: expense.amount,
      type: 'adjustment',
      refTable: 'cash_expenses',
      refId: expense.id,
      date: new Date(),
      description: `إلغاء سند صرف ${expense.expense_no}`,
      createdBy: userId,
    });

    if (expense.journal_entry_id) {
      await accountingModel.reverseEntry(conn, expense.journal_entry_id, {
        reason: reason || `إلغاء سند صرف ${expense.expense_no}`,
        createdBy: userId,
        sourceType: 'cash_expense_reversal',
        sourceId: expense.id,
        entryDate: new Date(),
      });
    } else {
      const [entries] = await db(conn).query(
        `SELECT id FROM journal_entries WHERE source_type='cash_expense' AND source_id=? AND status='posted' ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [expense.id]
      );
      if (entries.length) {
        await accountingModel.reverseEntry(conn, entries[0].id, {
          reason: reason || `إلغاء سند صرف ${expense.expense_no}`,
          createdBy: userId,
          sourceType: 'cash_expense_reversal',
          sourceId: expense.id,
          entryDate: new Date(),
        });
      }
    }

    await db(conn).query(
      `UPDATE cash_expenses SET status='cancelled', cancelled_by=?, cancelled_at=NOW(), cancel_reason=? WHERE id=? AND status='posted'`,
      [userId, reason || null, expense.id]
    );
    await conn.commit();
    return { id: expense.id, alreadyCancelled: false };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, findById, getFormData, create, cancel };
