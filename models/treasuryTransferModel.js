const { db, pool } = require("./base");
const money = require("../lib/money");
const treasuryModel = require("./treasuryModel");
const accountingModel = require("./accountingModel");
const documentSequenceModel = require("./documentSequenceModel");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function list({ status = null, fromTreasuryId = null, toTreasuryId = null } = {}, conn) {
  let where = [];
  let params = [];
  if (status) { where.push("status=?"); params.push(status); }
  if (fromTreasuryId) { where.push("from_treasury_id=?"); params.push(fromTreasuryId); }
  if (toTreasuryId) { where.push("to_treasury_id=?"); params.push(toTreasuryId); }
  const sql = `SELECT tt.*, ft.name AS from_name, tt2.name AS to_name, u.name AS created_by_name
       FROM treasury_transfers tt
       LEFT JOIN treasuries ft ON ft.id = tt.from_treasury_id
       LEFT JOIN treasuries tt2 ON tt2.id = tt.to_treasury_id
       LEFT JOIN users u ON u.id = tt.requested_by
       WHERE ${where.length ? where.join(" AND ") : "1=1"}
       ORDER BY tt.id DESC LIMIT 500`;
  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findById(id, conn) {
  const [rows] = await db(conn).query(
    `SELECT tt.*, ft.name AS from_name, tt2.name AS to_name, r1.name AS from_rep_name, r2.name AS to_rep_name, u1.name AS requested_by_name, u2.name AS confirmed_by_name
       FROM treasury_transfers tt
       JOIN treasuries ft ON ft.id = tt.from_treasury_id
       JOIN treasuries tt2 ON tt2.id = tt.to_treasury_id
       LEFT JOIN reps r1 ON r1.id = ft.rep_id
       LEFT JOIN reps r2 ON r2.id = tt2.rep_id
       LEFT JOIN users u1 ON u1.id = tt.requested_by
       LEFT JOIN users u2 ON u2.id = tt.confirmed_by
      WHERE tt.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    `SELECT id, transfer_no, status, amount, from_treasury_id, to_treasury_id, request_date FROM treasury_transfers WHERE client_uuid = ? LIMIT 1`,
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

async function create({ fromTreasuryId, toTreasuryId, amount, requestDate, reason, clientUuid, userId }) {
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرف الطلب غير صالح');
  if (fromTreasuryId === toTreasuryId) throw new Error('لا يمكن تحويل بين نفس الخزنة');
  const normalizedAmount = money.round(amount, 4);
  const normalizedDate = requestDate ? requestDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Validate treasuries exist and are active
    const [fromTreasury] = await db(conn).query("SELECT * FROM treasuries WHERE id = ? FOR UPDATE", [fromTreasuryId]);
    if (!fromTreasury) throw new Error('خزنة المصدر غير موجودة');
    if (!Number(fromTreasury.is_active)) throw new Error('خزنة المصدر غير نشطة');

    const [toTreasury] = await db(conn).query("SELECT * FROM treasuries WHERE id = ? FOR UPDATE", [toTreasuryId]);
    if (!toTreasury) throw new Error('خزنة الوجهة غير موجودة');
    if (!Number(toTreasury.is_active)) throw new Error('خزنة الوجهة غير نشطة');

    // Check from treasury has sufficient balance
    if (money.lt(fromTreasury.balance, normalizedAmount)) {
      throw new Error(`رصيد الخزنة المصدر غير كافٍ (المتاح ${money.round(fromTreasury.balance, 2)} والمطلوب ${money.round(normalizedAmount, 2)})`);
    }

    const transferNo = await documentSequenceModel.nextNumber(conn, 'TRT');

    const [result] = await db(conn).query(
      `INSERT INTO treasury_transfers
        (transfer_no, from_treasury_id, to_treasury_id, amount, request_date, reason, status, requested_by, client_uuid)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [transferNo, fromTreasuryId, toTreasuryId, normalizedAmount, normalizedDate, reason || null, userId, clientUuid || null]
    );
    const transferId = result.insertId;

    // Apply treasury transaction (cash out from source)
    await treasuryModel.applyTransaction(conn, {
      fromTreasuryId: fromTreasuryId,
      amount: normalizedAmount,
      type: 'transfer',
      refTable: 'treasury_transfers',
      refId: transferId,
      date: normalizedDate,
      description: `تحويل من ${fromTreasury.name} إلى ${toTreasury.name} - ${transferNo}`,
      createdBy: userId,
    });

    // For same treasury type (both main or both rep), no GL entry needed
    // For cross-type (main ↔ rep), GL entry needed
    const fromType = fromTreasury.type;
    const toType = toTreasury.type;
    let glEntryNeeded = false;
    if (fromType !== toType) {
      glEntryNeeded = true;
    }

    let journalEntryId = null;
    if (glEntryNeeded) {
      // Create GL entry: Dr destination cash / Cr source cash
      const lines = [];
      if (toType === 'main') {
        lines.push({ accountCode: '1101', debit: normalizedAmount });
      } else {
        lines.push({ accountCode: '1109', debit: normalizedAmount, partyType: 'rep_treasury', partyId: toTreasury.id });
      }
      if (fromType === 'main') {
        lines.push({ accountCode: '1101', credit: normalizedAmount });
      } else {
        lines.push({ accountCode: '1109', credit: normalizedAmount, partyType: 'rep_treasury', partyId: fromTreasury.id });
      }

      const { entryId } = await accountingModel.postEntry(conn, {
        entryDate: normalizedDate,
        description: `تحويل خزينة ${transferNo}`,
        sourceType: 'treasury_transfer',
        sourceId: transferId,
        eventType: 'transfer',
        createdBy: userId,
        lines,
      });
      journalEntryId = entryId;
      await db(conn).query("UPDATE treasury_transfers SET journal_entry_id = ? WHERE id = ?", [entryId, transferId]);
    }

    await conn.commit();
    return { id: transferId, transfer_no: transferNo, journal_entry_id: journalEntryId, gl_entry: glEntryNeeded, duplicated: false };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && clientUuid) {
      const replay = await findByClientUuid(clientUuid).catch(() => null);
      if (replay) return { id: Number(replay.id), transfer_no: replay.transfer_no, duplicated: true };
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function confirm({ transferId, userId }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [transfers] = await db(conn).query(
      `SELECT tt.*, ft.rep_id AS from_rep_id, tt2.rep_id AS to_rep_id
       FROM treasury_transfers tt
       JOIN treasuries ft ON ft.id = tt.from_treasury_id
       JOIN treasuries tt2 ON tt2.id = tt.to_treasury_id
      WHERE tt.id = ? FOR UPDATE`,
      [transferId]
    );
    const transfer = transfers[0];
    if (!transfer) throw new Error('طلب تحويل غير موجود');

    if (transfer.status !== 'pending') {
      const err = new Error('لا يمكن تأكيد هذا التحويل; الحالة الحالية ' + transfer.status);
      err.status = 409; err.code = 'INVALID_STATUS';
      throw err;
    }

    // Check that both treasuries belong to the same rep or are allowed
    if (transfer.from_rep_id && transfer.to_rep_id && transfer.from_rep_id !== transfer.to_rep_id) {
      // Different reps - may need special permission
      // For now, just proceed
    }

    await db(conn).query(
      `UPDATE treasury_transfers SET status='confirmed', confirmed_by=?, confirmed_at=NOW() WHERE id=? AND status='pending'`,
      [userId, transferId]
    );

    // Apply the transfer to destination treasury (cash in)
    await treasuryModel.applyTransaction(conn, {
      toTreasuryId: transfer.to_treasury_id,
      amount: transfer.amount,
      type: 'transfer',
      refTable: 'treasury_transfers',
      refId: transfer.id,
      date: new Date(),
      description: `تحويل مؤكد ${transfer.transfer_no}`,
      createdBy: userId,
    });

    await conn.commit();
    return { status: 'confirmed', transfer };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' || err.code === 'INVALID_STATUS') throw err;
    throw err;
  } finally {
    conn.release();
  }
}

async function reject({ transferId, userId, rejectReason }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [transfers] = await db(conn).query(
      `SELECT * FROM treasury_transfers WHERE id = ? FOR UPDATE`,
      [transferId]
    );
    const transfer = transfers[0];
    if (!transfer) throw new Error('طلب تحويل غير موجود');

    if (transfer.status !== 'pending' && transfer.status !== 'confirmed') {
      const err = new Error('لا يمكن رفض هذا التحويل; الحالة الحالية ' + transfer.status);
      err.status = 409; err.code = 'INVALID_STATUS';
      throw err;
    }

    await db(conn).query(
      `UPDATE treasury_transfers SET status='rejected', rejected_by=?, rejected_at=NOW(), rejection_reason=? WHERE id=? AND status IN ('pending','confirmed')`,
      [userId, rejectReason || null, transferId]
    );

    // Reverse the treasury transaction if was confirmed
    if (transfer.status === 'confirmed') {
      // Need to reverse the cash movements
      // This is complex - for now just mark as rejected
      // In a full implementation, would reverse the applyTransaction
    }

    await conn.commit();
    return { status: 'rejected', transfer };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  list, findById, findByClientUuid, getFormData, create, confirm, reject,
};
