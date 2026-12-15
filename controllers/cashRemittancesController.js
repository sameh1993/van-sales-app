/**
 * JSON API للتوريدات النقدية: المندوب يطلب التوريد، والمحاسب يؤكد الاستلام.
 * المنطق والترحيل في models/cashRemittanceModel.js.
 */
const cashRemittanceModel = require('../models/cashRemittanceModel');
const treasuryModel = require('../models/treasuryModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

function apiFail(res, err) {
  console.error('[api/cash-remittances]', err.code || '', err.message);
  if (err.isOperational) return res.status(err.status || 400).json({ error: err.message, code: err.code });
  if (err.sql || err.fatal) return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  return res.status(400).json({ error: safeMessage(err), code: 'REQUEST_INVALID' });
}

function requestScope(req) {
  return authorizationModel.allowedRepIds(req.authorization, 'cash_transfer.request');
}

function confirmScope(req) {
  return authorizationModel.allowedRepIds(req.authorization, 'cash_transfer.confirm');
}

function serialize(row) {
  return {
    id: Number(row.id),
    voucher_no: row.voucher_no,
    rep_id: Number(row.rep_id),
    rep_name: row.rep_name,
    from_treasury_name: row.from_treasury_name || null,
    to_treasury_name: row.to_treasury_name || null,
    remittance_date: String(row.remittance_date).slice(0, 10),
    expected_amount: String(row.expected_amount),
    remitted_amount: String(row.remitted_amount),
    variance: String(row.variance ?? '0.0000'),
    status: row.status,
    received_name: row.received_name || null,
    confirmed_at: row.confirmed_at,
    notes: row.notes,
  };
}

// GET /api/cash-remittances/meta — رصيد خزنة المندوب والوجهة الرئيسية
async function apiMeta(req, res) {
  try {
    const repId = req.session.user.repId;
    if (!repId) return res.status(403).json({ error: 'هذه الشاشة للمندوب فقط', code: 'FORBIDDEN' });
    const data = await treasuryModel.findRemittanceForm(repId);
    if (!data) return res.status(404).json({ error: 'خزنة المندوب غير مهيّأة', code: 'NOT_FOUND' });
    return res.json({
      repId: Number(repId),
      treasury_id: Number(data.treasury_id),
      balance: String(data.balance),
      main_treasury_id: Number(data.main_treasury_id),
      main_treasury_name: data.main_treasury_name,
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

function hasPermission(req, code) {
  return authorizationModel.hasPermission(req.authorization, code);
}

/** قائمة الإذون: المحاسب يرى ما يحتاج تأكيدًا، والمندوب يرى إذونه فقط. */
async function apiList(req, res) {
  try {
    const user = req.session.user;
    const canConfirm = hasPermission(req, 'cash_transfer.confirm');
    let rows;

    if (canConfirm) {
      const scope = confirmScope(req);
      rows = await cashRemittanceModel.list(scope === null ? {} : { repIds: scope });
    } else if (user.repId && hasPermission(req, 'cash_transfer.request')) {
      rows = await cashRemittanceModel.list({ repId: user.repId });
    } else {
      return res.status(403).json({ error: 'ليس لديك صلاحية لهذا الإجراء', code: 'FORBIDDEN' });
    }

    if (req.query.status === 'pending') rows = rows.filter((row) => row.status === 'pending');
    return res.json({ rows: rows.map(serialize) });
  } catch (err) {
    return apiFail(res, err);
  }
}

async function apiDetail(req, res) {
  try {
    const row = await cashRemittanceModel.findDetail(req.params.id);
    if (!row) return res.status(404).json({ error: 'إذن التوريد غير موجود', code: 'NOT_FOUND' });

    const scopes = [];
    if (hasPermission(req, 'cash_transfer.confirm')) scopes.push(confirmScope(req));
    if (hasPermission(req, 'cash_transfer.request')) scopes.push(requestScope(req));
    if (!scopes.length) return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذا الإذن', code: 'FORBIDDEN' });

    const unlimited = scopes.some((scope) => scope === null);
    const allowed = unlimited || scopes.flat().includes(Number(row.rep_id));
    if (!allowed) return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذا الإذن', code: 'FORBIDDEN_SCOPE' });

    return res.json({ remittance: serialize(row) });
  } catch (err) {
    return apiFail(res, err);
  }
}

// POST /api/cash-remittances — طلب توريد (جزئي أو كامل) من خزنة المندوب
async function apiCreate(req, res) {
  try {
    const repId = req.session.user.repId;
    if (!repId) return res.status(403).json({ error: 'هذه الشاشة للمندوب فقط', code: 'FORBIDDEN' });
    if (req.body.amount === undefined || String(req.body.amount).trim() === '') {
      return res.status(400).json({ error: 'مبلغ التوريد مطلوب', code: 'VALIDATION_ERROR' });
    }
    const result = await cashRemittanceModel.create({
      repId,
      userId: req.session.user.id,
      amount: req.body.amount,
      notes: req.body.notes,
      clientUuid: req.body.client_uuid || null,
    });
    return res.status(result.duplicated ? 200 : 201).json({
      id: Number(result.id),
      voucher_no: result.voucherNo,
      duplicated: Boolean(result.duplicated),
      message: result.duplicated
        ? `إذن التوريد ${result.voucherNo} مسجل بالفعل — لم يتم إنشاء تكرار`
        : `تم تسجيل إذن التوريد ${result.voucherNo} في انتظار تأكيد المحاسب`,
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

// POST /api/cash-remittances/:id/confirm — تأكيد المحاسب (idempotent: لا يكرر الترحيل)
async function apiConfirm(req, res) {
  try {
    const row = await cashRemittanceModel.findDetail(req.params.id);
    if (!row) return res.status(404).json({ error: 'إذن التوريد غير موجود', code: 'NOT_FOUND' });
    const scope = confirmScope(req);
    if (scope !== null && !scope.includes(Number(row.rep_id))) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لتأكيد هذا الإذن', code: 'FORBIDDEN_SCOPE' });
    }
    if (req.body.received_amount === undefined || String(req.body.received_amount).trim() === '') {
      return res.status(400).json({ error: 'المبلغ المستلم مطلوب', code: 'VALIDATION_ERROR' });
    }
    const result = await cashRemittanceModel.confirm({
      id: req.params.id,
      userId: req.session.user.id,
      receivedAmount: req.body.received_amount,
    });
    return res.json({
      status: result.status,
      variance: String(result.variance),
      message: 'تم تأكيد استلام النقدية',
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

module.exports = { apiMeta, apiList, apiDetail, apiCreate, apiConfirm };
