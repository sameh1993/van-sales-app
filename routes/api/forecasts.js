/**
 * API الفوركاست — نفس منطق routes/forecasts.js لكن بردود JSON.
 * كل العمليات من forecastModel / forecastService، ومفيش SQL هنا.
 */
const express = require('express');
const router = express.Router();
const forecastModel = require('../../models/forecastModel');
const itemModel = require('../../models/itemModel');
const forecastService = require('../../services/forecastService');
const { requireApiRole } = require('../../middleware/auth');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_LABELS = {
  proposed: 'بانتظار الاعتماد',
  approved: 'معتمد',
  converted: 'تحول لإذن صرف',
  rejected: 'مرفوض',
};

const EDIT_ROLES = ['rep', 'admin', 'warehouse_manager', 'sales_manager'];
const CREATOR_ROLES = ['rep', 'admin', 'sales_manager', 'warehouse_manager'];
const APPROVER_ROLES = ['admin', 'warehouse_manager', 'warehouse_keeper'];

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** غلطات منطق الشغل بترجع 400; أي خطأ تاني (داتابيز...) يرجع رسالة عامة */
function fail(res, err) {
  console.error('[api/forecasts]', err.code || '', err.message);
  if (err.code) return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى' });
  return res.status(400).json({ error: err.message || 'طلب غير صالح' });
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

/** قراءة الفلاتر: المندوب مقفول على فوركاستاته، الإدارة تختار مندوب أو الكل */
function readFilters(req) {
  const user = req.session.user;
  const isRep = user.role === 'rep';

  let from = DATE_RE.test(String(req.query.from || '')) ? String(req.query.from) : null;
  let to = DATE_RE.test(String(req.query.to || '')) ? String(req.query.to) : null;
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  const status = forecastModel.STATUSES.includes(req.query.status) ? req.query.status : null;
  const repId = isRep ? user.repId : num(req.query.rep_id);

  return { repId, from, to, status, isRep };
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
  wrap(async (req, res) => {
    const filters = readFilters(req);
    const [rows, stats, reps] = await Promise.all([
      forecastModel.list(filters),
      forecastModel.stats(filters),
      filters.isRep ? Promise.resolve([]) : forecastModel.repOptions(),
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
  requireApiRole(...CREATOR_ROLES),
  wrap(async (req, res) => {
    const user = req.session.user;
    const isRep = user.role === 'rep';

    let reps = [];
    let repId = user.repId || null;

    if (!isRep) {
      reps = await forecastModel.repOptions();
      const activeReps = reps.filter((r) => r.is_active);
      const requested = num(req.query.rep_id);
      repId = requested || (activeReps[0] ? Number(activeReps[0].id) : null);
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
  wrap(async (req, res) => {
    const user = req.session.user;

    if (user.role === 'rep') {
      const own = await forecastModel.findOwnRep(req.params.id);
      if (!own || Number(own.rep_id) !== Number(user.repId)) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذا الفوركاست' });
      }
    }

    const forecast = await forecastModel.findDetail(req.params.id);
    if (!forecast) return res.status(404).json({ error: 'الفوركاست غير موجود' });

    const items = await forecastModel.items(req.params.id);
    const canApprove =
      forecast.status === 'proposed' && APPROVER_ROLES.includes(user.role);
    const canEdit =
      forecast.status === 'proposed' &&
      EDIT_ROLES.includes(user.role) &&
      (user.role !== 'rep' || Number(forecast.rep_id) === Number(user.repId));

    const [stockAvailable, issuedQty] = await Promise.all([
      canApprove
        ? forecastModel.stockMap({ itemIds: items.map((it) => it.item_id) })
        : Promise.resolve({}),
      forecastModel.issuedMap(forecast.id),
    ]);

    res.json({
      role: user.role,
      canApprove,
      canEdit,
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
      })),
      issuedQty,
      stockAvailable: Object.fromEntries(
        Object.entries(stockAvailable).map(([key, value]) => [key, num(value) || 0]),
      ),
    });
  }),
);

// @desc   إنشاء فوركاست (مندوب لنفسه أو إدارة لمندوب)
// @route  POST /api/forecasts
// @access private [ rep, admin, warehouse_manager, sales_manager ]
router.post(
  '/',
  requireApiRole(...CREATOR_ROLES),
  wrap(async (req, res) => {
    const user = req.session.user;
    const isRep = user.role === 'rep';
    const repId = isRep ? user.repId : num(req.body.rep_id);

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
  requireApiRole(...EDIT_ROLES),
  wrap(async (req, res) => {
    const user = req.session.user;

    try {
      await forecastService.update({
        forecastId: req.params.id,
        itemIds: toArray(req.body.item_id),
        proposedQtys: toArray(req.body.proposed_qty),
        role: user.role,
        repId: user.repId,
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
  requireApiRole(...APPROVER_ROLES),
  wrap(async (req, res) => {
    const user = req.session.user;

    try {
      const result = await forecastService.approve({
        forecastId: req.params.id,
        userId: user.id,
        itemIds: toArray(req.body.item_id),
        approvedQtys: toArray(req.body.approved_qty),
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
  requireApiRole(...APPROVER_ROLES),
  wrap(async (req, res) => {
    try {
      await forecastService.reject({ forecastId: req.params.id, userId: req.session.user.id });
      return res.json({ message: 'تم رفض الفوركاست' });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

module.exports = router;
