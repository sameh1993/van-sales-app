const express = require("express");
const router = express.Router();
const forecastModel = require("../models/forecastModel");
const itemModel = require("../models/itemModel");
const forecastService = require("../services/forecastService");
const { requireLogin, requireRole } = require("../middleware/auth");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EDIT_ROLES = ["rep", "admin", "warehouse_manager", "sales_manager"];
// إنشاء فوركاست: المندوب لنفسه، أو الإدارة لأي مندوب
const CREATOR_ROLES = ["rep", "admin", "sales_manager", "warehouse_manager"];
// كمية الصرف من المخزن بيحددها مدير المخزن أو أمين المخزن
const APPROVER_ROLES = ["admin", "warehouse_manager", "warehouse_keeper"];

/** قراءة فلتر الفوركاست من الـ query: فترة + مندوب + حالة */
function readFilters(req) {
  const user = req.session.user;
  const isRep = user.role === "rep";

  let from = DATE_RE.test(String(req.query.from || "")) ? req.query.from : null;
  let to = DATE_RE.test(String(req.query.to || "")) ? req.query.to : null;
  if (from && to && from > to) [from, to] = [to, from];

  const status = forecastModel.STATUSES.includes(req.query.status)
    ? req.query.status
    : null;

  // المندوب مقفول على فوركاستاته، باقي الأدوار تختار مندوب أو الكل
  const repId = isRep
    ? user.repId
    : Number.parseInt(req.query.rep_id, 10) || null;

  return { repId, from, to, status, isRep };
}

// قائمة الفوركاست + إحصائيات نفس الفلتر
router.get("/forecasts", requireLogin, async (req, res) => {
  const user = req.session.user;
  const filters = readFilters(req);

  const [rows, stats, reps] = await Promise.all([
    forecastModel.list(filters),
    forecastModel.stats(filters),
    filters.isRep ? Promise.resolve([]) : forecastModel.repOptions(),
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
  "/forecasts/new",
  requireLogin,
  requireRole(...CREATOR_ROLES),
  async (req, res) => {
    const user = req.session.user;
    const isRep = user.role === "rep";

    let reps = [];
    let repId = user.repId;
    let selectedRep = null;

    if (!isRep) {
      reps = await forecastModel.repOptions();
      const activeReps = reps.filter((r) => r.is_active);
      const requested = Number.parseInt(req.query.rep_id, 10);
      repId = requested || (activeReps[0] ? activeReps[0].id : null);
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
  "/forecasts",
  requireLogin,
  requireRole(...CREATOR_ROLES),
  async (req, res) => {
    const user = req.session.user;
    const isRep = user.role === "rep";
    const repId = isRep ? user.repId : Number.parseInt(req.body.rep_id, 10);

    try {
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
      req.flash("error", "خطأ: " + err.message);
      const back =
        isRep || !req.body.rep_id
          ? "/forecasts/new"
          : "/forecasts/new?rep_id=" + encodeURIComponent(req.body.rep_id);
      res.redirect(back);
    }
  },
);

// عرض تفاصيل فوركاست + اعتماد (مدير)
router.get("/forecasts/:id", requireLogin, async (req, res) => {
  const user = req.session.user;

  if (user.role === "rep") {
    const own = await forecastModel.findOwnRep(req.params.id);
    if (!own || own.rep_id !== user.repId) {
      req.flash("error", "ليس لديك صلاحية لعرض هذا الفوركاست");
      return res.redirect("/forecasts");
    }
  }

  const forecast = await forecastModel.findDetail(req.params.id);
  if (!forecast) return res.redirect("/forecasts");

  const items = await forecastModel.items(req.params.id);
  const canApprove =
    forecast.status === "proposed" && APPROVER_ROLES.includes(user.role);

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
    stockAvailable,
    issuedQty,
  });
});

// فورم تعديل مسودة الفوركاست (إضافة/حذف صنف + تعديل الكمية المقترحة)
router.get(
  "/forecasts/:id/edit",
  requireLogin,
  requireRole(...EDIT_ROLES),
  async (req, res) => {
    const user = req.session.user;
    const forecast = await forecastModel.findDetail(req.params.id);
    if (!forecast) return res.redirect("/forecasts");

    if (forecast.status !== "proposed") {
      req.flash("error", "لا يمكن تعديل فوركاست بعد اعتماده أو رفضه");
      return res.redirect("/forecasts/" + forecast.id);
    }

    if (user.role === "rep" && Number(forecast.rep_id) !== Number(user.repId)) {
      req.flash("error", "ليس لديك صلاحية لتعديل هذا الفوركاست");
      return res.redirect("/forecasts");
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
  "/forecasts/:id",
  requireLogin,
  requireRole(...EDIT_ROLES),
  async (req, res) => {
    try {
      await forecastService.update({
        forecastId: req.params.id,
        itemIds: req.body.item_id,
        proposedQtys: req.body.proposed_qty,
        role: req.session.user.role,
        repId: req.session.user.repId,
      });

      req.flash("success", "تم تحديث الفوركاست");
      res.redirect("/forecasts/" + req.params.id);
    } catch (err) {
      console.error(err);
      req.flash("error", "خطأ: " + err.message);
      res.redirect("/forecasts/" + req.params.id + "/edit");
    }
  },
);

// اعتماد الفوركاست -> تحويله لإذن صرف Draft من الرئيسي لمخزن المندوب
router.post(
  "/forecasts/:id/approve",
  requireLogin,
  requireRole(...APPROVER_ROLES),
  async (req, res) => {
    try {
      const { voucherNo, issueVoucherId } = await forecastService.approve({
        forecastId: req.params.id,
        userId: req.session.user.id,
        itemIds: req.body.item_id,
        approvedQtys: req.body.approved_qty,
      });

      req.flash("success", `تم اعتماد الفوركاست وتحويله لإذن صرف ${voucherNo}`);
      res.redirect("/issue-vouchers/" + issueVoucherId);
    } catch (err) {
      console.error(err);
      req.flash("error", "خطأ: " + err.message);
      res.redirect("/forecasts/" + req.params.id);
    }
  },
);

router.post(
  "/forecasts/:id/reject",
  requireLogin,
  requireRole(...APPROVER_ROLES),
  async (req, res) => {
    await forecastService.reject({
      forecastId: req.params.id,
      userId: req.session.user.id,
    });
    req.flash("success", "تم رفض الفوركاست");
    res.redirect("/forecasts");
  },
);

module.exports = router;
