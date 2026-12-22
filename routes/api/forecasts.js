/**
 * API الفوركاست — نفس منطق routes/forecasts.js لكن بردود JSON.
 * كل العمليات من forecastModel / forecastService، ومفيش SQL هنا.
 */
const express = require('express');
const router = express.Router();
const forecastModel = require('../../models/forecastModel');
const itemModel = require('../../models/itemModel');
const forecastService = require('../../services/forecastService');
const IssueVoucherModel = require('../../models/issueVoucherModel');
const { can, canAny } = require('../../middleware/auth');
const authorizationModel = require('../../models/authorizationModel');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_LABELS = {
  proposed: 'بانتظار الاعتماد',
  approved: 'معتمد',
  converted: 'تحول لإذن صرف',
  rejected: 'مرفوض',
};


const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** غلطات منطق الشغل بترجع 400; أي خطأ تاني (داتابيز...) يرجع رسالة عامة */
function fail(res, err) {
  console.error('[api/forecasts]', err.code || '', err.message);
  if (err.isOperational) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.sql || err.fatal || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(String(err.code || ''))) {
    return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  }
  return res.status(400).json({ error: err.message || 'طلب غير صالح', code: 'REQUEST_INVALID' });
}

const num = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const toArray = (value) => {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
};

/** قراءة الفلاتر: المندوب مقفول على فوركاستاته، والمشرف داخل فريقه فقط. */
function readFilters(req) {
  const user = req.session.user;
  const scope = authorizationModel.allowedRepIds(req.authorization, 'forecast.view');
  const isRep = Array.isArray(scope) && scope.length === 1 && Number(scope[0]) === Number(user.repId);

  let from = DATE_RE.test(String(req.query.from || '')) ? String(req.query.from) : null;
  let to = DATE_RE.test(String(req.query.to || '')) ? String(req.query.to) : null;
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  const status = forecastModel.STATUSES.includes(req.query.status) ? req.query.status : null;
  let repId = isRep ? Number(user.repId) : num(req.query.rep_id);

  // نطاق team/own لا يسمح بقراءة فوركاست مندوب خارج الفريق.
  if (scope !== null) {
    if (repId && !scope.includes(Number(repId))) {
      const err = new Error('ليس لديك صلاحية لعرض فوركاست هذا المندوب');
      err.status = 403;
      err.code = 'FORBIDDEN_SCOPE';
      err.isOperational = true;
      throw err;
    }
    if (!repId && scope.length === 1) repId = Number(scope[0]);
  }

  return {
    repId,
    repIds: scope === null || repId ? null : scope,
    from,
    to,
    status,
    isRep,
    scope,
  };
}

function serializeRow(row) {
  return {
    id: Number(row.id),
    rep_id: Number(row.rep_id),
    rep_name: row.rep_name,
    forecast_date: row.forecast_date,
    status: row.status,
    status_label: STATUS_LABELS[row.status] || row.status,
    approved_at: row.approved_at,
    created_at: row.created_at,
    converted_issue_voucher_id: row.converted_issue_voucher_id
      ? Number(row.converted_issue_voucher_id)
      : null,
    carried_to_forecast_id: row.carried_to_forecast_id
      ? Number(row.carried_to_forecast_id)
      : null,
    items_count: Number(row.items_count || 0),
    proposed_qty: num(row.proposed_qty) || 0,
    approved_qty: num(row.approved_qty) || 0,
    carried_qty: num(row.carried_qty) || 0,
  };
}

function serializeStats(stats) {
  return {
    total: Number(stats.total || 0),
    proposed: Number(stats.proposed || 0),
    approved: Number(stats.approved || 0),
    converted: Number(stats.converted || 0),
    rejected: Number(stats.rejected || 0),
    reps: Number(stats.reps || 0),
    proposed_qty: num(stats.proposed_qty) || 0,
    approved_qty: num(stats.approved_qty) || 0,
    carried_qty: num(stats.carried_qty) || 0,
    requested_qty: num(stats.requested_qty) || 0,
    approval_rate: num(stats.approval_rate) || 0,
    lost_qty: num(stats.lost_qty) || 0,
    pending_carry_qty: num(stats.pending_carry_qty) || 0,
  };
}

// @desc   قائمة الفوركاست + إحصائيات نفس الفلتر
// @route  GET /api/forecasts
// @access private
router.get(
  '/',
  can('forecast.view'),
  wrap(async (req, res) => {
    let filters;
    try {
      filters = readFilters(req);
    } catch (err) {
      return fail(res, err);
    }
    const [rows, stats, reps] = await Promise.all([
      forecastModel.list(filters),
      forecastModel.stats(filters),
      filters.isRep ? Promise.resolve([]) : forecastModel.repOptions(null, filters.scope),
    ]);

    res.json({
      filters: {
        repId: filters.repId,
        from: filters.from,
        to: filters.to,
        status: filters.status,
        isRep: filters.isRep,
      },
      stats: serializeStats(stats),
      reps: reps.map((r) => ({ id: Number(r.id), name: r.name, is_active: !!r.is_active })),
      rows: rows.map(serializeRow),
    });
  }),
);

// @desc   بيانات فورم الفوركاست: المناديب + الأصناف + الفاقد المترحّل
// @route  GET /api/forecasts/meta
// @access private [ rep, admin, warehouse_manager, sales_manager ]
router.get(
  '/meta',
  canAny('forecast.propose', 'forecast.approve'),
  wrap(async (req, res) => {
    const user = req.session.user;
    const scope = authorizationModel.allowedRepIdsForAny(req.authorization, ['forecast.propose', 'forecast.approve']);
    const isRep = Array.isArray(scope) && scope.length === 1 && Number(scope[0]) === Number(user.repId);

    let reps = [];
    let repId = user.repId || null;

    if (!isRep) {
      reps = await forecastModel.repOptions(null, scope);
      const activeReps = reps.filter((r) => r.is_active);
      const requested = num(req.query.rep_id);
      if (scope !== null && requested && !scope.includes(Number(requested))) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لهذا المندوب', code: 'FORBIDDEN_SCOPE' });
      }
      repId = requested || (activeReps[0] ? Number(activeReps[0].id) : null);
      if (repId && scope !== null && !scope.includes(Number(repId))) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لهذا المندوب', code: 'FORBIDDEN_SCOPE' });
      }
    }

    const [items, carried] = await Promise.all([
      itemModel.findActive(),
      repId ? forecastService.carriedMap(null, repId) : Promise.resolve({}),
    ]);

    res.json({
      isRep,
      repId,
      reps: reps.map((r) => ({ id: Number(r.id), name: r.name, is_active: !!r.is_active })),
      items: items.map((item) => ({
        id: Number(item.id),
        sku: item.sku,
        name: item.name,
        unit: item.unit,
      })),
      carried,
    });
  }),
);

// @desc   تفاصيل فوركاست + أصنافه + المتاح للاعتماد
// @route  GET /api/forecasts/:id
// @access private
router.get(
  '/:id',
  can('forecast.view'),
  wrap(async (req, res) => {
    const user = req.session.user;

    if (authorizationModel.allowedRepIds(req.authorization, 'forecast.view') !== null) {
      const own = await forecastModel.findOwnRep(req.params.id);
      const allowed = authorizationModel.allowedRepIds(req.authorization, 'forecast.view');
      if (!own || !allowed.includes(Number(own.rep_id))) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذا الفوركاست' });
      }
    }

    const forecast = await forecastModel.findDetail(req.params.id);
    if (!forecast) return res.status(404).json({ error: 'الفوركاست غير موجود' });

    const items = await forecastModel.items(req.params.id);
    const approveScope = authorizationModel.allowedRepIds(req.authorization, 'forecast.approve');
    const inApproveScope = approveScope === null || approveScope.includes(Number(forecast.rep_id));
    const canApprove = forecast.status === 'proposed' && inApproveScope &&
      authorizationModel.hasPermission(req.authorization, 'forecast.approve');
    const approveRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.approve');
    const proposeRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.propose');
    const editAllowed = (
      (authorizationModel.hasPermission(req.authorization, 'forecast.approve') && (approveRepIds === null || approveRepIds.includes(Number(forecast.rep_id))))
      || (authorizationModel.hasPermission(req.authorization, 'forecast.propose') && (proposeRepIds === null || proposeRepIds.includes(Number(forecast.rep_id))))
    );
    const canEdit = forecast.status === 'proposed' && editAllowed;

    const [stockAvailable, issuedQty, dispatchedQty] = await Promise.all([
      canApprove
        ? forecastModel.stockMap({ itemIds: items.map((it) => it.item_id) })
        : Promise.resolve({}),
      forecastModel.issuedMap(forecast.id),
      forecast.converted_issue_voucher_id
        ? IssueVoucherModel.getDispatchedQuantities(forecast.converted_issue_voucher_id)
        : Promise.resolve({}),
    ]);

    const ownRepId = Number(user.repId || 0);
    const canConfirmVoucher =
      !!forecast.converted_issue_voucher_id &&
      forecast.voucher_status === 'pending' &&
      ownRepId === Number(forecast.rep_id) &&
      authorizationModel.hasPermission(req.authorization, 'issue_voucher.confirm');

    const canCancelVoucher =
      !!forecast.converted_issue_voucher_id &&
      forecast.voucher_status === 'pending' &&
      ownRepId === Number(forecast.rep_id) &&
      authorizationModel.hasPermission(req.authorization, 'issue_voucher.cancel');

    res.json({
      role: user.role,
      canApprove,
      canEdit,
      canConfirmVoucher,
      canCancelVoucher,
      forecast: {
        id: Number(forecast.id),
        rep_id: Number(forecast.rep_id),
        rep_name: forecast.rep_name,
        warehouse_name: forecast.warehouse_name,
        forecast_date: forecast.forecast_date,
        status: forecast.status,
        status_label: STATUS_LABELS[forecast.status] || forecast.status,
        approved_at: forecast.approved_at,
        created_at: forecast.created_at,
        converted_issue_voucher_id: forecast.converted_issue_voucher_id
          ? Number(forecast.converted_issue_voucher_id)
          : null,
        voucher_status: forecast.voucher_status || null,
        carried_to_forecast_id: forecast.carried_to_forecast_id
          ? Number(forecast.carried_to_forecast_id)
          : null,
      },
      items: items.map((it) => ({
        item_id: Number(it.item_id),
        name: it.name,
        sku: it.sku,
        proposed_qty: num(it.proposed_qty) || 0,
        carried_qty: num(it.carried_qty) || 0,
        approved_qty: num(it.approved_qty),
        issued_qty: num(it.issued_qty) || 0,
        sale_price: num(it.sale_price) || 0,
      })),
      issuedQty,
      dispatchedQty: Object.fromEntries(
        Object.entries(dispatchedQty).map(([key, value]) => [key, num(value) || 0]),
      ),
    });
  }),
);

// @desc   إنشاء فوركاست (مندوب لنفسه أو إدارة لمندوب)
// @route  POST /api/forecasts
// @access private [ rep, admin, warehouse_manager, sales_manager ]
router.post(
  '/',
  can('forecast.propose'),
  wrap(async (req, res) => {
    const user = req.session.user;
    const repIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.propose');
    const isRep = Array.isArray(repIds) && repIds.length === 1 && Number(repIds[0]) === Number(user.repId);
    const repId = isRep ? user.repId : num(req.body.rep_id);

    if (!repId) return res.status(400).json({ error: 'اختر المندوب', code: 'REQUEST_INVALID' });
    if (repIds !== null && !repIds.includes(Number(repId))) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لهذا المندوب', code: 'FORBIDDEN_SCOPE' });
    }

    const itemIds = toArray(req.body.item_id);
    const proposedQtys = toArray(req.body.proposed_qty);

    try {
      const forecastId = await forecastService.create({
        repId,
        forecastDate: req.body.forecast_date,
        itemIds,
        proposedQtys,
      });

      return res.status(201).json({
        message: isRep
          ? 'تم إرسال الفوركاست للمراجعة'
          : 'تم إنشاء الفوركاست للمندوب وإرساله للمراجعة',
        id: Number(forecastId),
      });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   تعديل مسودة فوركاست (الأصناف والكميات المقترحة)
// @route  PUT /api/forecasts/:id
// @access private [ rep, admin, warehouse_manager, sales_manager ]
router.put(
  '/:id',
  canAny('forecast.propose','forecast.approve'),
  wrap(async (req, res) => {
    const user = req.session.user;

    try {
      await forecastService.update({
        forecastId: req.params.id,
        itemIds: toArray(req.body.item_id),
        proposedQtys: toArray(req.body.proposed_qty),
        allowedRepIds: req.permissionCode === 'forecast.approve'
          ? authorizationModel.allowedRepIds(req.authorization, 'forecast.approve')
          : authorizationModel.allowedRepIds(req.authorization, 'forecast.propose'),
      });

      return res.json({ message: 'تم تحديث الفوركاست', id: Number(req.params.id) });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   اعتماد الفوركاست بكمية الصرف الفعلية
// @route  POST /api/forecasts/:id/approve
// @access private [ admin, warehouse_manager, warehouse_keeper ]
router.post(
  '/:id/approve',
  can('forecast.approve'),
  wrap(async (req, res) => {
    const user = req.session.user;

    try {
      const result = await forecastService.approve({
        forecastId: req.params.id,
        userId: user.id,
        itemIds: toArray(req.body.item_id),
        approvedQtys: toArray(req.body.approved_qty),
        allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'forecast.approve'),
      });

      return res.json({
        message: `تم اعتماد الفوركاست وتحويله لإذن صرف ${result.voucherNo}`,
        voucherNo: result.voucherNo,
        issueVoucherId: Number(result.issueVoucherId),
      });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   رفض الفوركاست
// @route  POST /api/forecasts/:id/reject
// @access private [ admin, warehouse_manager, warehouse_keeper ]
router.post(
  '/:id/reject',
  can('forecast.approve'),
  wrap(async (req, res) => {
    try {
      await forecastService.reject({
        forecastId: req.params.id,
        userId: req.session.user.id,
        allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'forecast.approve'),
      });
      return res.json({ message: 'تم رفض الفوركاست' });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   تأكيد إذن الصرف المرتبط بالفORKاست (لنقل المخزون من الرئيسي لمخزن المندوب)
// @route  POST /api/forecasts/:id/confirm-voucher
// @access private [ rep who owns the forecast with pending voucher ]
router.post(
  '/:id/confirm-voucher',
  can('issue_voucher.confirm'),
  wrap(async (req, res) => {
    const user = req.session.user;
    const forecastId = req.params.id;

    // تحقق من ملكية الفORKاست للمندوب
    const forecast = await forecastModel.findDetail(forecastId);
    if (!forecast) {
      return res.status(404).json({ error: 'الفORKاست غير موجود', code: 'NOT_FOUND' });
    }
    const ownRepId = Number(user.repId || 0);
    if (ownRepId !== Number(forecast.rep_id)) {
      return res.status(403).json({ error: 'هذا الفORKاست ليس لك', code: 'FORBIDDEN_SCOPE' });
    }
    if (!forecast.converted_issue_voucher_id) {
      return res.status(400).json({ error: 'لا يوجد إذن صرف مرتبط بهذا الفORKاست', code: 'NO_VOUCHER' });
    }
    if (forecast.voucher_status !== 'pending') {
      return res.status(400).json({ error: 'الإذن ليس في حالة انتظار تأكيد المندوب', code: 'NOT_PENDING' });
    }

    // تأكيد الإذن ونقل المخزون من المخزن الرئيسي لمخزن المندوب
    await IssueVoucherModel.confirmVoucher(Number(forecast.converted_issue_voucher_id), {
      userId: user.id,
    });

    return res.json({
      message: 'تم تأكيد استلام الإذن وإضافة الأصناف لمخزنك',
      voucherId: Number(forecast.converted_issue_voucher_id),
    });
  }),
);

// @desc   رفض إذن الصرف المرتبط بالفORKاست (إرجاع البضاعة للمخزن الرئيسي)
// @route  POST /api/forecasts/:id/reject-voucher
// @access private [ rep who owns the forecast with in_transit voucher ]
router.post(
  '/:id/cancel-voucher',
  can('issue_voucher.cancel'),
  wrap(async (req, res) => {
    const user = req.session.user;
    const forecastId = req.params.id;
    const reason = req.body.reason || null;

    // تحقق من ملكية الفORKاست للمندوب
    const forecast = await forecastModel.findDetail(forecastId);
    if (!forecast) {
      return res.status(404).json({ error: 'الفORKاست غير موجود', code: 'NOT_FOUND' });
    }
    const ownRepId = Number(user.repId || 0);
    if (ownRepId !== Number(forecast.rep_id)) {
      return res.status(403).json({ error: 'هذا الفORKاست ليس لك', code: 'FORBIDDEN_SCOPE' });
    }
    if (!forecast.converted_issue_voucher_id) {
      return res.status(400).json({ error: 'لا يوجد إذن صرف مرتبط بهذا الفORKاست', code: 'NO_VOUCHER' });
    }
    if (forecast.voucher_status !== 'pending') {
      return res.status(400).json({ error: 'الإذن ليس في حالة انتظار تأكيد المندوب', code: 'NOT_PENDING' });
    }

    // إلغاء الإذن وإرجاع البضاعة للمخزن الرئيسي
    await IssueVoucherModel.cancelVoucher(Number(forecast.converted_issue_voucher_id), {
      userId: user.id,
      reason,
    });

    return res.json({
      message: 'تم إلغاء الإذن وإرجاع الأصناف للمخزن الرئيسي',
      voucherId: Number(forecast.converted_issue_voucher_id),
    });
  }),
);

module.exports = router;
