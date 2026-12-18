const { db, pool } = require('./base');
const money = require('../lib/money');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');
const documentSequenceModel = require('./documentSequenceModel');
const customerModel = require('./customerModel');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS = new Set(['customer_collection', 'customer_advance', 'other_income']);

function parseAmount(value, label = 'المبلغ') {
  let normalized;
  try { normalized = money.round(value, 4); } catch (_e) { throw new Error(`${label} غير صالح`); }
  if (!money.gt(normalized, 0)) throw new Error(`${label} يجب أن يكون أكبر من صفر`);
  return normalized;
}

function toDateString(date) {
  if (!date) return new Date().toISOString().slice(0, 10);
  if (typeof date === 'string') return date.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function list(conn) {
  const [rows] = await db(conn).query(
    `SELECT cr.*, t.name AS treasury_name, t.type AS treasury_type,
            c.name AS customer_name, u.name AS created_by_name
       FROM cash_receipts cr
       JOIN treasuries t ON t.id = cr.treasury_id
       LEFT JOIN customers c ON c.id = cr.customer_id
       LEFT JOIN users u ON u.id = cr.created_by
      ORDER BY cr.id DESC LIMIT 500`
  );
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT cr.*, t.name AS treasury_name, t.type AS treasury_type, t.rep_id AS treasury_rep_id,
            c.name AS customer_name, u.name AS created_by_name,
            cu.name AS cancelled_by_name, je.entry_no AS journal_entry_no
       FROM cash_receipts cr
       JOIN treasuries t ON t.id = cr.treasury_id
       LEFT JOIN customers c ON c.id = cr.customer_id
       LEFT JOIN users u ON u.id = cr.created_by
       LEFT JOIN users cu ON cu.id = cr.cancelled_by
       LEFT JOIN journal_entries je ON je.id = cr.journal_entry_id
      WHERE cr.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    `SELECT id, receipt_no, kind, status, amount FROM cash_receipts WHERE client_uuid = ? LIMIT 1`,
    [clientUuid]
  );
  return rows[0] || null;
}

async function getFormData(conn) {
  const [treasuries] = await db(conn).query(
    `SELECT id, name, type, rep_id, balance FROM treasuries WHERE is_active = 1 ORDER BY type, name`
  );
  const [customers] = await db(conn).query(
    `SELECT id, name, balance FROM customers WHERE is_active = 1 ORDER BY name`
  );
  return { treasuries, customers };
}

function cashLineForTreasury(treasury, amount, side) {
  // side: 'debit' or 'credit'
  if (treasury.type === 'main') {
    return { accountCode: '1101', [side]: amount };
  }
  return { accountCode: '1109', [side]: amount, partyType: 'rep_treasury', partyId: treasury.id };
}

function validateKind(kind, customerId) {
  if (!KINDS.has(kind)) throw new Error('نوع سند القبض غير صالح');
  if ((kind === 'customer_collection' || kind === 'customer_advance') && !customerId) {
    throw new Error('يجب اختيار العميل لهذا النوع من السند');
  }
  if (kind === 'other_income' && customerId) {
    // allow but ignore; safer to reject ambiguity
    throw new Error('إيراد آخر لا يرتبط بعميل');
  }
}

async function create({ kind, receiptDate, treasuryId, customerId, amount, referenceNo, notes, clientUuid, userId }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرف الطلب غير صالح');
  const normalizedKind = String(kind || '').trim();
  const normalizedCustomerId = customerId ? Number(customerId) : null;
  validateKind(normalizedKind, normalizedCustomerId);
  const normalizedAmount = parseAmount(amount, 'مبلغ السند');
  const normalizedDate = toDateString(receiptDate);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (clientUuid) {
      const replay = await findByClientUuid(clientUuid, conn);
      if (replay) {
        await conn.commit();
        return { id: Number(replay.id), receipt_no: replay.receipt_no, duplicated: true };
      }
    }

    const treasury = await treasuryModel.findForUpdate(treasuryId, conn);
    if (!treasury) throw new Error('الخزنة غير موجودة');
    if (!Number(treasury.is_active)) throw new Error('الخزنة غير نشطة');

    let customer = null;
    if (normalizedCustomerId) {
      const [rows] = await db(conn).query('SELECT id, name, is_active FROM customers WHERE id = ? FOR UPDATE', [normalizedCustomerId]);
      customer = rows[0] || null;
      if (!customer || !Number(customer.is_active)) throw new Error('العميل غير موجود أو غير نشط');
    }

    const year = new Date().getFullYear();
    const receiptNo = await documentSequenceModel.nextNumber(conn, 'CRV', year);

    const [result] = await db(conn).query(
      `INSERT INTO cash_receipts
        (receipt_no, receipt_date, treasury_id, kind, customer_id, amount, payment_method, reference_no, notes, status, client_uuid, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'cash', ?, ?, 'posted', ?, ?)`,
      [receiptNo, normalizedDate, treasury.id, normalizedKind, normalizedCustomerId, normalizedAmount,
       referenceNo || null, notes || null, clientUuid || null, userId]
    );
    const receiptId = result.insertId;

    // treasury movement (cash in)
    await treasuryModel.applyTransaction(conn, {
      toTreasuryId: treasury.id,
      amount: normalizedAmount,
      type: 'in',
      refTable: 'cash_receipts',
      refId: receiptId,
      date: normalizedDate,
      description: `سند قبض ${receiptNo}`,
      createdBy: userId,
    });

    // accounting entry
    let lines;
    let sourceEvent;
    let description;
    if (normalizedKind === 'customer_collection') {
      sourceEvent = 'customer_collection';
      description = `سند قبض تحصيل عميل ${receiptNo}`;
      lines = [
        cashLineForTreasury(treasury, normalizedAmount, 'debit'),
        { accountCode: '1103', credit: normalizedAmount, partyType: 'customer', partyId: normalizedCustomerId },
      ];
      await customerModel.subtractBalance(normalizedCustomerId, normalizedAmount, conn);
    } else if (normalizedKind === 'customer_advance') {
      sourceEvent = 'customer_advance';
      description = `سند قبض سلفة عميل ${receiptNo}`;
      lines = [
        cashLineForTreasury(treasury, normalizedAmount, 'debit'),
        { accountCode: '2104', credit: normalizedAmount, partyType: 'customer', partyId: normalizedCustomerId },
      ];
      // GL/subledger statement reflects advance via journal_lines; no customer.balance mutation.
    } else {
      sourceEvent = 'other_income';
      description = `سند قبض إيراد آخر ${receiptNo}`;
      lines = [
        cashLineForTreasury(treasury, normalizedAmount, 'debit'),
        { accountCode: '4202', credit: normalizedAmount },
      ];
    }

    const { entryId } = await accountingModel.postEntry(conn, {
      entryDate: normalizedDate,
      description,
      sourceType: 'cash_receipt',
      sourceId: receiptId,
      eventType: sourceEvent,
      createdBy: userId,
      lines,
    });

    await db(conn).query(`UPDATE cash_receipts SET journal_entry_id = ? WHERE id = ?`, [entryId, receiptId]);

    await conn.commit();
    return { id: receiptId, receipt_no: receiptNo, duplicated: false };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && clientUuid) {
      const replay = await findByClientUuid(clientUuid).catch(() => null);
      if (replay) return { id: Number(replay.id), receipt_no: replay.receipt_no, duplicated: true };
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

    const [rows] = await db(conn).query(`SELECT * FROM cash_receipts WHERE id = ? FOR UPDATE`, [id]);
    const receipt = rows[0];
    if (!receipt) throw new Error('سند القبض غير موجود');
    if (receipt.status === 'cancelled') {
      await conn.commit();
      return { id: receipt.id, alreadyCancelled: true };
    }
    if (receipt.status !== 'posted') throw new Error('لا يمكن إلغاء هذا السند');

    const treasury = await treasuryModel.findForUpdate(receipt.treasury_id, conn);
    if (!treasury) throw new Error('الخزنة المرتبطة بالسند غير موجودة');
    if (money.gt(receipt.amount, treasury.balance)) {
      throw new Error('لا يمكن إلغاء سند القبض لأن رصيد الخزنة الحالي أقل من قيمة السند');
    }

    // reverse treasury movement (cash out)
    await treasuryModel.applyTransaction(conn, {
      fromTreasuryId: treasury.id,
      amount: receipt.amount,
      type: 'out',
      refTable: 'cash_receipts',
      refId: receipt.id,
      date: new Date(),
      description: `إلغاء سند قبض ${receipt.receipt_no}`,
      createdBy: userId,
    });

    // reverse accounting
    if (receipt.journal_entry_id) {
      await accountingModel.reverseEntry(conn, receipt.journal_entry_id, {
        reason: reason || `إلغاء سند قبض ${receipt.receipt_no}`,
        createdBy: userId,
        sourceType: 'cash_receipt_reversal',
        sourceId: receipt.id,
        entryDate: new Date(),
      });
    } else {
      // fallback: locate by source
      const [entries] = await db(conn).query(
        `SELECT id FROM journal_entries WHERE source_type='cash_receipt' AND source_id=? AND status='posted' ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [receipt.id]
      );
      if (entries.length) {
        await accountingModel.reverseEntry(conn, entries[0].id, {
          reason: reason || `إلغاء سند قبض ${receipt.receipt_no}`,
          createdBy: userId,
          sourceType: 'cash_receipt_reversal',
          sourceId: receipt.id,
          entryDate: new Date(),
        });
      }
    }

    // reverse subledger impact
    if (receipt.kind === 'customer_collection' && receipt.customer_id) {
      await customerModel.addBalance(receipt.customer_id, receipt.amount, conn);
    }
    // customer_advance: no balance mutation was applied

    await db(conn).query(
      `UPDATE cash_receipts SET status='cancelled', cancelled_by=?, cancelled_at=NOW(), cancel_reason=? WHERE id=? AND status='posted'`,
      [userId, reason || null, receipt.id]
    );

    await conn.commit();
    return { id: receipt.id, alreadyCancelled: false };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, findById, getFormData, create, cancel };
