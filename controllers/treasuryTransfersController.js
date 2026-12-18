const treasuryTransferModel = require("../models/treasuryTransferModel");
const { safeMessage } = require("../middleware/asyncHandler");

async function list(req, res) {
  const status = req.query.status || null;
  const fromTreasuryId = req.query.fromTreasuryId ? Number(req.query.fromTreasuryId) : null;
  const toTreasuryId = req.query.toTreasuryId ? Number(req.query.toTreasuryId) : null;
  const rows = await treasuryTransferModel.list({ status, fromTreasuryId, toTreasuryId });
  res.render("treasury_transfers/list", { pageTitle: "تحويلات بين الخزائن", active: "treasury_transfers", rows });
}

async function newForm(req, res) {
  const formData = await treasuryTransferModel.getFormData();
  res.render("treasury_transfers/new", { pageTitle: "تحويل خزينة جديد", active: "treasury_transfers", formData, old: {} });
}

async function create(req, res) {
  try {
    const result = await treasuryTransferModel.create({
      fromTreasuryId: req.body.from_treasury_id,
      toTreasuryId: req.body.to_treasury_id,
      amount: req.body.amount,
      requestDate: req.body.request_date,
      reason: req.body.reason,
      clientUuid: req.body.client_uuid,
      userId: req.session.user.id,
    });
    req.flash("success", result.duplicated
      ? `تم استلام الطلب مسبقًا (تحويل ${result.transfer_no}).`
      : `تم إنشاء طلب تحويل ${result.transfer_no} كمسودة.`);
    return res.redirect("/treasury-transfers");
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    return res.redirect("/treasury-transfers/new");
  }
}

async function show(req, res) {
  const transfer = await treasuryTransferModel.findById(req.params.id);
  if (!transfer) { req.flash("error", "طلب التحويل غير موجود"); return res.redirect("/treasury-transfers"); }
  res.render("treasury_transfers/show", { pageTitle: `تحويل ${transfer.transfer_no}`, active: "treasury_transfers", transfer });
}

async function confirm(req, res) {
  try {
    const result = await treasuryTransferModel.confirm({ transferId: req.params.id, userId: req.session.user.id });
    if (result.code === "INVALID_STATUS") {
      req.flash("error", "لا يمكن تأكيد هذا التحويل; الحالة الحالية " + result.transfer.status);
    } else {
      req.flash("success", "تم تأكيد طلب التحويل بنجاح.");
    }
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
  }
  return res.redirect("/treasury-transfers/" + req.params.id);
}

async function reject(req, res) {
  try {
    await treasuryTransferModel.reject({ transferId: req.params.id, userId: req.session.user.id, rejectReason: req.body.reject_reason });
    req.flash("success", "تم رفض طلب التحويل.");
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
  }
  return res.redirect("/treasury-transfers/" + req.params.id);
}

module.exports = { list, newForm, create, show, confirm, reject };