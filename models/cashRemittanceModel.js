/**
 * التوريدات النقدية من خزنة المندوب للخزنة الرئيسية.
 * إنشاء الإذن وتأكيد المحاسب (الترحيل) في هذا الملف داخل transaction واحدة.
 */
const { db } = require('./base');
const pool = require('../config/db');
const money = require('../lib/money');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');
const documentSequenceModel = require('./documentSequenceModel');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LIST_SQL = `SELECT cr.*, u.name as rep_name, rcv.name AS received_name,
    ft.name AS from_treasury_name, tt.name AS to_treasury_name
  FROM cash_remittances cr
  JOIN reps r ON r.id=cr.rep_id
  JOIN users u ON u.id=r.user_id
  LEFT JOIN users rcv ON rcv.id=cr.received_by
  LEFT JOIN treasuries ft ON ft.id=cr.from_treasury_id
  LEFT JOIN treasuries tt ON tt.id=cr.to_treasury_id`;

async function list({ repId = null, repIds = null } = {}, conn) {
  const where = [];
  const params = [];
  if (repId) { where.push('cr.rep_id=?'); params.push(repId); }
  if (Array.isArray(repIds)) {
    if (!repIds.length) where.push('1=0');
    else { where.push('cr.rep_id IN (?)'); params.push(repIds); }
  }
  const sql = `${LIST_SQL}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY cr.id DESC`;
  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} WHERE cr.id=?`, [id]);
  return rows[0] || null;
}

async function insert(remittance, conn) {
  const {
    voucherNo, repId, fromTreasuryId, toTreasuryId,
    expectedAmount, remittedAmount, notes, createdBy, clientUuid = null,
  } = remittance;

  const [result] = await db(conn).query(
    `INSERT INTO cash_remittances
       (voucher_no, rep_id, from_treasury_id, to_treasury_id, remittance_date,
        expected_amount, remitted_amount, status, client_uuid, notes, created_by)
     VALUES (?,?,?,?,CURDATE(),?,?,'pending',?,?,?)`,
    [voucherNo, repId, fromTreasuryId, toTreasuryId, expectedAmount, remittedAmount, clientUuid, notes || null, createdBy]
  );
  return result.insertId;
}

/** إذن التوريد مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query('SELECT * FROM cash_remittances WHERE id=? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function markConfirmed(id, { userId, status, receivedAmount }, conn) {
  const [result] = await db(conn).query(
    `UPDATE cash_remittances
     SET remitted_amount=?, received_by=?, confirmed_by=?, confirmed_at=NOW(), status=?
     WHERE id=? AND status='pending'`,
    [receivedAmount, userId, userId, status, id]
  );
  if (!result.affectedRows) {
    const err = new Error('إذن التوريد ده اتأكد بالفعل');
    err.status = 409;
    err.code = 'ALREADY_CONFIRMED';
    err.isOperational = true;
    throw err;
  }
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, voucher_no, rep_id, expected_amount, status FROM cash_remittances WHERE client_uuid=? LIMIT 1',
    [clientUuid]
  );
  return rows[0] || null;
}

function parseAmount(value, label) {
  try {
    return money.round(value, 4);
  } catch (err) {
    throw new Error(`${label}غير صالح`);
  }
}

/** طلب توريد (جزئي أو كامل). لا يحرّك النقدية؛ التحريك عند تأكيد المحاسب. */
async function create({ repId, userId, amount, notes, clientUuid = null }) {
  if (!repId) throw new Error('بيانات المندوب غير موجودة');
  if (amount === null || amount === undefined || String(amount).trim() === '') {
    throw new Error('مبلغ التوريد مطلوب');
  }
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب التوريد غير صالح');
  const requested = parseAmount(amount, 'مبلغ التوريد ');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const replay = await findByClientUuid(clientUuid, conn);
    if (replay) {
      if (Number(replay.rep_id) !== Number(repId)) throw new Error('مفتاح الطلب مستخدم في توريد آخر');
      await conn.commit();
      return { id: Number(replay.id), voucherNo: replay.voucher_no, duplicated: true };
    }

    const rep = await treasuryModel.findRepTreasuryForUpdate(repId, conn);
    if (!rep) throw new Error('خزنة المندوب غير موجودة');
    if (!money.gt(requested, 0)) throw new Error('مبلغ التوريد لازم يكون أكبر من صفر');
    if (money.gt(requested, rep.balance)) {
      throw new Error(`مبلغ التوريد أكبر من رصيد خزنتك (${money.round(rep.balance, 2)})`);
    }

    const main = await treasuryModel.findMain(conn);
    if (!main) throw new Error('الخزنة الرئيسية غير موجودة');

    const voucherNo = await documentSequenceModel.nextNumber(conn, 'CR');
    const remittanceId = await insert(
      {
        voucherNo,
        repId,
        fromTreasuryId: rep.treasury_id,
        toTreasuryId: main.id,
        expectedAmount: requested,
        // المبلغ المستلم فعليًا لا يُعرف إلا عند تأكيد المحاسب
        remittedAmount: '0.0000',
        notes: String(notes || '').trim().slice(0, 255) || null,
        createdBy: userId,
        clientUuid: clientUuid || null,
      },
      conn
    );

    await conn.commit();
    return { id: remittanceId, voucherNo, duplicated: false };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && clientUuid) {
      const replay = await findByClientUuid(clientUuid).catch(() => null);
      if (replay) return { id: Number(replay.id), voucherNo: replay.voucher_no, duplicated: true };
    }
    throw err;
  } finally {
    conn.release();
  }
}

/** المحاسب يؤكد استلام النقدية — الترحيل المالي والمخزني مرة واحدة فقط. */
async function confirm({ id, userId, receivedAmount }) {
  if (receivedAmount === null || receivedAmount === undefined || String(receivedAmount).trim() === '') {
    throw new Error('المبلغ المستلم مطلوب');
  }
  const received = parseAmount(receivedAmount, 'المبلغ المستلم ');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const cr = await findForUpdate(id, conn);
    if (!cr) throw new Error('إذن التوريد غير موجود');
    if (cr.status !== 'pending') {
      const err = new Error('إذن التوريد ده اتأكد بالفعل');
      err.status = 409;
      err.code = 'ALREADY_CONFIRMED';
      err.isOperational = true;
      throw err;
    }
    if (Number(cr.created_by) === Number(userId)) throw new Error('المحاسب اللي أنشأ الإذن مايأكدوش بنفسه');
    if (!money.gt(received, 0)) throw new Error('المبلغ المستلم لازم يكون أكبر من صفر');

    const rep = await treasuryModel.findRepTreasuryForUpdate(cr.rep_id, conn);
    if (!rep || Number(rep.treasury_id) !== Number(cr.from_treasury_id)) {
      throw new Error('خزنة المندوب المرتبطة بالإذن غير متاحة');
    }
    if (money.gt(received, rep.balance)) throw new Error('المبلغ المستلم أكبر من رصيد خزنة المندوب');
    const main = await treasuryModel.findForUpdate(cr.to_treasury_id, conn);
    if (!main) throw new Error('الخزنة الرئيسية المرتبطة بالإذن غير موجودة');

    const variance = money.sub(received, cr.expected_amount);
    const status = money.isZero(variance) ? 'matched' : money.lt(variance, 0) ? 'shortage' : 'excess';

    await treasuryModel.applyTransaction(conn, {
      fromTreasuryId: cr.from_treasury_id,
      toTreasuryId: cr.to_treasury_id,
      amount: received,
      type: 'remittance',
      refTable: 'cash_remittances',
      refId: cr.id,
      description: `تأكيد توريد نقدية ${cr.voucher_no}`,
      createdBy: userId,
    });
    await accountingModel.postEntry(conn, {
      entryDate: new Date(),
      description: `تأكيد توريد نقدية ${cr.voucher_no}`,
      sourceType: 'cash_remittance',
      sourceId: cr.id,
      eventType: 'remittance',
      createdBy: userId,
      lines: [
        { accountCode: '1101', debit: received },
        { accountCode: '1109', credit: received, partyType: 'rep_treasury', partyId: cr.from_treasury_id },
      ],
    });
    await markConfirmed(cr.id, { userId, status, receivedAmount: received }, conn);

    await conn.commit();
    return { status, variance };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  list,
  findDetail,
  insert,
  findForUpdate,
  markConfirmed,
  findByClientUuid,
  create,
  confirm,
};

