/**
 * Controller التسويات اليومية للمناديب (جرد المخزن + مطابقة الخزنة).
 */

const settlementModel = require('../models/settlementModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

function apiFail(res, err) {
  console.error('[api/settlements]', err.code || '', err.message);
  if (err.isOperational) return res.status(err.status || 400).json({ error: err.message, code: err.code });
  if (String(err.code || '').startsWith('ER_DUP_ENTRY')) {
    return res.status(409).json({ error: 'تم تسجيل هذه التسوية بالفعل', code: 'DUPLICATE' });
  }
  if (err.sql || err.fatal) return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  return res.status(400).json({ error: safeMessage(err), code: 'REQUEST_INVALID' });
}

/** نطاق المندوبين المسموح للمستخدم في التسويات (أمين مخزن أو محاسب فقط). */
function settlementScope(req) {
  if (authorizationModel.hasPermission(req.authorization, 'rep_stocktake.review')) {
    return authorizationModel.allowedRepIds(req.authorization, 'rep_stocktake.review');
  }
  if (authorizationModel.hasPermission(req.authorization, 'cash_transfer.confirm')) {
    return authorizationModel.allowedRepIds(req.authorization, 'cash_transfer.confirm');
  }
  return [];
}

function resolveRepId(req) {
  const scope = settlementScope(req);
  const requested = Number(req.query.rep_id || req.body.rep_id || req.session.user.repId || 0) || null;
  if (requested && scope !== null && !scope.includes(requested)) {
    const err = new Error('ليس لديك صلاحية لتسوية هذا المندوب');
    err.status = 403; err.code = 'FORBIDDEN_SCOPE'; err.isOperational = true;
    throw err;
  }
  if (!requested && Array.isArray(scope) && scope.length === 1) return scope[0];
  return requested;
}

function serializeSettlement(row) {
  return {
    id: Number(row.id),
    rep_id: Number(row.rep_id),
    rep_name: row.rep_name,
    warehouse_name: row.warehouse_name || null,
    treasury_name: row.treasury_name || null,
    settlement_date: String(row.settlement_date).slice(0, 10),
    system_cash: String(row.system_cash),
    counted_cash: String(row.counted_cash),
    cash_variance: String(row.cash_variance),
    status: row.status,
    notes: row.notes || null,
  };
}

/** قراءة أصناف الجرد من الـ JSON مع التحقق من اكتمال كل سطر */
function readItems(body) {
  const rows = Array.isArray(body.items)
    ? body.items
    : Array.isArray(body.item_id)
      ? body.item_id.map((itemId, index) => ({
        item_id: itemId,
        actual_qty: Array.isArray(body.actual_qty) ? body.actual_qty[index] : undefined,
      }))
      : [];
  return rows.map((item) => {
    const itemId = Number(item && item.item_id);
    const actualQty = item && item.actual_qty;
    if (!Number.isInteger(itemId) || itemId <= 0) {
      const err = new Error('بند الجرد بدون صنف صالح');
      err.status = 400; err.code = 'VALIDATION_ERROR'; err.isOperational = true;
      throw err;
    }
    if (actualQty === null || actualQty === undefined || String(actualQty).trim() === '') {
      const err = new Error('الكمية الفعلية مطلوبة لكل صنف في الجرد');
      err.status = 400; err.code = 'VALIDATION_ERROR'; err.isOperational = true;
      throw err;
    }
    return { item_id: itemId, actual_qty: String(actualQty) };
  });
}

// API: ملخص جرد المندوب قبل التسوية
async function apiMeta(req, res) {
  try {
    const repId = resolveRepId(req);
    if (!repId) return res.status(400).json({ error: 'بيانات المندوب غير موجودة', code: 'REP_REQUIRED' });

    const [rep, cash] = await Promise.all([
      settlementModel.repSummary(repId),
      settlementModel.repCashSummary(repId),
    ]);
    if (!rep) return res.status(404).json({ error: 'بيانات المندوب غير موجودة', code: 'NOT_FOUND' });

    const custody = await settlementModel.custody(rep.warehouse_id);
    return res.json({
      repId,
      warehouse_name: rep.warehouse_name,
      treasury_id: rep.treasury_id ? Number(rep.treasury_id) : null,
      cash: cash || null,
      items: custody.map((row) => ({
        item_id: Number(row.item_id),
        name: row.name,
        expected_qty: String(row.expected_qty),
      })),
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

// API: المندوبون المتاحون للتسوية داخل نطاق المستخدم
async function apiReps(req, res) {
  try {
    const rows = await settlementModel.listReps(settlementScope(req));
    return res.json({
      rows: rows.map((row) => ({
        rep_id: Number(row.id),
        name: row.name,
        warehouse_name: row.warehouse_name || null,
      })),
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

// API: قائمة التسويات داخل نطاق المستخدم
async function apiList(req, res) {
  try {
    const scope = settlementScope(req);
    const repId = Number(req.query.rep_id || req.session.user.repId || 0) || null;
    if (repId && scope !== null && !scope.includes(repId)) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لهذا المندوب', code: 'FORBIDDEN_SCOPE' });
    }
    const rows = await settlementModel.list(repId ? { repId } : { repIds: scope });
    return res.json({ rows: rows.map(serializeSettlement) });
  } catch (err) {
    return apiFail(res, err);
  }
}

async function apiDetail(req, res) {
  try {
    const row = await settlementModel.findDetail(req.params.id);
    if (!row) return res.status(404).json({ error: 'التسوية غير موجودة', code: 'NOT_FOUND' });
    const scope = settlementScope(req);
    if (scope !== null && !scope.includes(Number(row.rep_id))) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذه التسوية', code: 'FORBIDDEN_SCOPE' });
    }
    const items = await settlementModel.items(req.params.id);
    return res.json({
      settlement: serializeSettlement(row),
      items: items.map((it) => ({
        item_id: Number(it.item_id),
        name: it.name,
        expected_qty: String(it.expected_qty),
        actual_qty: String(it.actual_qty),
        variance_qty: String(it.variance_qty),
      })),
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

// API: حفظ تسوية المندوب (جرد مخزن + مطابقة خزنة)
async function apiCreate(req, res) {
  try {
    const repId = resolveRepId(req);
    if (!repId) return res.status(400).json({ error: 'بيانات المندوب غير موجودة', code: 'REP_REQUIRED' });
    if (req.body.actual_cash === undefined || String(req.body.actual_cash).trim() === '') {
      return res.status(400).json({ error: 'النقدية الفعلية مطلوبة', code: 'VALIDATION_ERROR' });
    }

    const items = readItems(req.body);
    const result = await settlementModel.create({
      repId,
      userId: req.session.user.id,
      actualCash: req.body.actual_cash,
      itemIds: items.map((it) => it.item_id),
      actualQtys: items.map((it) => it.actual_qty),
      notes: req.body.notes,
      clientUuid: req.body.client_uuid || null,
    });

    if (result.duplicated) {
      return res.status(200).json({
        id: result.id ? Number(result.id) : null,
        duplicated: true,
        message: 'تم تسجيل تسوية هذا اليوم بالفعل — لم يتم تسجيل تسوية جديدة',
      });
    }

    return res.status(201).json({
      id: Number(result.id),
      duplicated: false,
      message: 'تم تسوية المخزن والخزنة بنجاح',
    });
  } catch (err) {
    return apiFail(res, err);
  }
}

// قائمة التسويات
async function index(req, res) {
  const user = req.session.user;
  const scope = settlementScope(req);
  const rows = await settlementModel.list({
    repId: user.repId || null,
    repIds: user.repId ? null : scope,
  });

  res.render('settlements/list', {
    pageTitle: 'التسويات',
    active: 'settlements',
    rows,
    canSubmit: authorizationModel.hasPermission(req.authorization, 'rep_stocktake.review')
      || authorizationModel.hasPermission(req.authorization, 'cash_transfer.confirm'),
  });
}

// فورم تسوية جديدة (مندوب): جرد مخزن المندوب + مطابقة خزنته
async function newForm(req, res) {
  const scope = settlementScope(req);
  const reps = await settlementModel.listReps(scope);
  let repId = Number(req.query.rep_id || req.session.user.repId || 0) || null;
  if (!repId && reps.length === 1) repId = Number(reps[0].id);
  const rep = repId ? await settlementModel.repSummary(repId) : null;
  if (repId && scope !== null && !scope.includes(repId)) {
    req.flash('error', 'ليس لديك صلاحية لتسوية هذا المندوب');
    return res.redirect('/settlements');
  }

  const custody = rep ? await settlementModel.custody(rep.warehouse_id) : [];

  res.render('settlements/new', {
    pageTitle: 'تسوية يومية',
    active: 'settlements',
    reps,
    selectedRepId: repId,
    voucher: rep ? { voucher_no: rep.warehouse_name } : { voucher_no: '' },
    custody,
    expectedCash: rep ? (rep.balance || '0.0000') : '0.0000',
    treasuryId: rep ? rep.treasury_id : null,
  });
}

async function create(req, res) {
  try {
    const scope = settlementScope(req);
    const repId = Number(req.body.rep_id || req.session.user.repId || 0) || null;
    if (!repId) throw new Error('اختر المندوب المطلوب جرده');
    if (scope !== null && !scope.includes(repId)) throw new Error('ليس لديك صلاحية لتسوية هذا المندوب');
    const items = readItems(req.body);
    await settlementModel.create({
      repId,
      userId: req.session.user.id,
      actualCash: req.body.actual_cash,
      itemIds: items.map((it) => it.item_id),
      actualQtys: items.map((it) => it.actual_qty),
      notes: req.body.notes,
      clientUuid: req.body.client_uuid || null,
    });

    req.flash('success', 'تم حفظ التسوية ومطابقة المخزن والخزنة');
    res.redirect('/settlements');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/settlements/new');
  }
}

async function view(req, res) {
  const s = await settlementModel.findDetail(req.params.id);
  if (!s) return res.redirect('/settlements');

  const scope = settlementScope(req);
  if (scope !== null && !scope.includes(Number(s.rep_id))) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذه التسوية');
    return res.redirect('/settlements');
  }

  const items = await settlementModel.items(req.params.id);
  res.render('settlements/view', {
    pageTitle: 'تسوية #' + s.id,
    active: 'settlements',
    s,
    items,
  });
}

module.exports = {
  index, newForm, create, view,
  apiMeta, apiList, apiDetail, apiCreate, apiReps,
};
