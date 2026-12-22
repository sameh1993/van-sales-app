const express = require("express");
const router = express.Router();
const forecastModel = require("../models/forecastModel");
const itemModel = require("../models/itemModel");
const forecastService = require("../services/forecastService");
const { requireLogin, can, canAny } = require("../middleware/auth");
const authorizationModel = require('../models/authorizationModel');
const asyncHandler = require('../middleware/asyncHandler');
const { safeMessage } = asyncHandler;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** قراءة فلتر الفوركاست من الـ query: فترة + مندوب + حالة */
function readFilters(req) {
  const user = req.session.user;
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.view');
  const isRep = Array.isArray(allowedRepIds) && allowedRepIds.length === 1
    && Number(allowedRepIds[0]) === Number(user.repId);

  let from = DATE_RE.test(String(req.query.from || "")) ? req.query.from : null;
  let to = DATE_RE.test(String(req.query.to || "")) ? req.query.to : null;
  if (from && to && from > to) [from, to] = [to, from];

  const status = forecastModel.STATUSES.includes(req.query.status)
    ? req.query.status
    : null;

  // المندوب مقفول على فوركاستاته، باقي الأدوار تختار مندوب أو الكل
  const requestedRepId = Number.parseInt(req.query.rep_id, 10) || null;
  const repId = requestedRepId || (isRep ? user.repId : null);
  const repIds = Array.isArray(allowedRepIds)
    ? (repId ? (allowedRepIds.includes(repId) ? null : []) : allowedRepIds)
    : null;

  return { repId, repIds, from, to, status, isRep };
}

// قائمة الفوركاست + إحصائيات نفس الفلتر
router.get("/", requireLogin, can('forecast.view'), async (req, res) => {
  const user = req.session.user;
  const filters = readFilters(req);

  const [rows, stats, reps] = await Promise.all([
    forecastModel.list(filters),
    forecastModel.stats(filters),
    filters.isRep ? Promise.resolve([]) : forecastModel.repOptions(null, req.authorization ? authorizationModel.allowedRepIds(req.authorization, 'forecast.view') : null),
  ]);

  res.render("forecasts/list", {
    pageTitle: "الفوركاست",
    active: "forecasts",
    rows,
    stats,
    reps,
    filters,
    role: user.role,
  });
});

// فورم عمل فوركاست: المندوب لنفسه، والإدارة تختار مندوب
router.get(
  "/new",
  requireLogin,
  can('forecast.propose'),
  async (req, res) => {
    const user = req.session.user;
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.propose');
    const isRep = Array.isArray(allowedRepIds) && allowedRepIds.length === 1 && Number(allowedRepIds[0]) === Number(user.repId);

    let reps = [];
    let repId = user.repId;
    let selectedRep = null;

    if (!isRep) {
      reps = await forecastModel.repOptions(null, allowedRepIds);
      const activeReps = reps.filter((r) => r.is_active);
      const requested = Number.parseInt(req.query.rep_id, 10);
      repId = requested && (!Array.isArray(allowedRepIds) || allowedRepIds.includes(requested))
        ? requested : (activeReps[0] ? activeReps[0].id : null);
      selectedRep = reps.find((r) => Number(r.id) === Number(repId)) || null;
    }

    const [items, carried] = await Promise.all([
      itemModel.findActive(),
      repId ? forecastService.carriedMap(null, repId) : Promise.resolve({}),
    ]);

    res.render("forecasts/new", {
      pageTitle: isRep ? "عمل فوركاست الجولة" : "عمل فوركاست لمندوب",
      active: "forecasts",
      items,
      carried,
      reps,
      repId,
      selectedRep,
      isRep,
    });
  },
);

router.post(
  "/",
  requireLogin,
  can('forecast.propose'),
  async (req, res) => {
    const user = req.session.user;
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.propose');
    const isRep = Array.isArray(allowedRepIds) && allowedRepIds.length === 1 && Number(allowedRepIds[0]) === Number(user.repId);
    const requestedRepId = Number.parseInt(req.body.rep_id, 10);
    const repId = isRep ? user.repId : requestedRepId;
    try {
      if (!repId || (Array.isArray(allowedRepIds) && !allowedRepIds.includes(repId))) {
        throw new Error('ليس لديك صلاحية على هذا المندوب');
      }
      await forecastService.create({
        repId,
        forecastDate: req.body.forecast_date,
        itemIds: req.body.item_id,
        proposedQtys: req.body.proposed_qty,
      });

      req.flash(
        "success",
        isRep
          ? "تم إرسال الفوركاست للمراجعة"
          : "تم إنشاء الفوركاست للمندوب وإرساله للمراجعة",
      );
      res.redirect("/forecasts");
    } catch (err) {
      console.error(err);
      req.flash("error", safeMessage(err));
      const back =
        isRep || !req.body.rep_id
          ? "/forecasts/new"
          : "/forecasts/new?rep_id=" + encodeURIComponent(req.body.rep_id);
      res.redirect(back);
    }
  },
);

// عرض تفاصيل فوركاست + اعتماد (مدير)
router.get("/:id", requireLogin, can('forecast.view'), async (req, res) => {
  const user = req.session.user;

  const viewRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.view');
  const forecast = await forecastModel.findDetail(req.params.id, null, viewRepIds);
  if (!forecast) return res.redirect("/forecasts");

  const items = await forecastModel.items(req.params.id);
  const approveRepIds = authorizationModel.allowedRepIds(req.authorization, 'forecast.approve');
  const canApprove = forecast.status === "proposed" && (approveRepIds === null || approveRepIds.includes(Number(forecast.rep_id)));
  const editRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['forecast.propose', 'forecast.approve']);
  const canEdit = forecast.status === "proposed" && (editRepIds === null || editRepIds.includes(Number(forecast.rep_id)));

  // المتاح في المخزن الرئيسي — أساس تحديد كمية الصرف
  const stockAvailable = canApprove
    ? await forecastModel.stockMap({ itemIds: items.map((it) => it.item_id) })
    : {};

  // المصروف فعلاً لكل صنف — لحساب المترحّل للفوركاست التالي
  const issuedQty = await forecastModel.issuedMap(forecast.id);

  res.render("forecasts/view", {
    pageTitle: "فوركاست #" + forecast.id,
    active: "forecasts",
    forecast,
    items,
    role: user.role,
    canApprove,
    canEdit,
    stockAvailable,
    issuedQty,
  });
});

// فورم تعديل مسودة الفوركاست (إضافة/حذف صنف + تعديل الكمية المقترحة)
router.get(
  "/:id/edit",
  requireLogin,
  canAny('forecast.propose','forecast.approve'),
  async (req, res) => {
    const user = req.session.user;
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['forecast.propose', 'forecast.approve']);
    const forecast = await forecastModel.findDetail(req.params.id, null, allowedRepIds);
    if (!forecast) return res.redirect("/forecasts");

    if (forecast.status !== "proposed") {
      req.flash("error", "لا يمكن تعديل فوركاست بعد اعتماده أو رفضه");
      return res.redirect("/forecasts/" + forecast.id);
    }

    const [items, catalog] = await Promise.all([
      forecastModel.items(forecast.id),
      itemModel.findActive(),
    ]);

    res.render("forecasts/edit", {
      pageTitle: "تعديل فوركاست #" + forecast.id,
      active: "forecasts",
      forecast,
      items,
      catalog,
      role: user.role,
    });
  },
);

router.put(
  "/:id",
  requireLogin,
  canAny('forecast.propose','forecast.approve'),
  async (req, res) => {
    try {
      await forecastService.update({
        forecastId: req.params.id,
        itemIds: req.body.item_id,
        proposedQtys: req.body.proposed_qty,
        role: req.session.user.role,
        repId: req.session.user.repId,
        allowedRepIds: authorizationModel.allowedRepIdsForAny(req.authorization, ['forecast.propose', 'forecast.approve']),
      });

      req.flash("success", "تم تحديث الفوركاست");
      res.redirect("/forecasts/" + req.params.id);
    } catch (err) {
      console.error(err);
      req.flash("error", safeMessage(err));
      res.redirect("/forecasts/" + req.params.id + "/edit");
    }
  },
);

// اعتماد الفوركاست -> تحويله لإذن صرف Draft من الرئيسي لمخزن المندوب
router.post(
  "/:id/approve",
  requireLogin,
  can('forecast.approve'),
  async (req, res) => {
    try {
      const { voucherNo, issueVoucherId } = await forecastService.approve({
        forecastId: req.params.id,
        userId: req.session.user.id,
        itemIds: req.body.item_id,
        approvedQtys: req.body.approved_qty,
        allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'forecast.approve'),
      });

      req.flash("success", `تم اعتماد الفوركاست وتحويله لإذن صرف ${voucherNo}`);
      res.redirect("/issue-vouchers/" + issueVoucherId);
    } catch (err) {
      console.error(err);
      req.flash("error", safeMessage(err));
      res.redirect("/forecasts/" + req.params.id);
    }
  },
);

router.post(
  "/:id/reject",
  requireLogin,
  can('forecast.approve'),
  async (req, res) => {
    await forecastService.reject({
      forecastId: req.params.id,
      userId: req.session.user.id,
        allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'forecast.approve'),
    });
    req.flash("success", "تم رفض الفوركاست");
    res.redirect("/forecasts");
  },
);

module.exports = asyncHandler.wrapRouter(router);
