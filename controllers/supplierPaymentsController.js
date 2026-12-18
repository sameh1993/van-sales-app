const supplierPaymentModel = require("../models/supplierPaymentModel");
const { safeMessage } = require("../middleware/asyncHandler");

async function list(req, res) {
  const status = req.query.status || null;
  const supplierId = req.query.supplierId ? Number(req.query.supplierId) : null;
  const rows = await supplierPaymentModel.listByStatus({ status, supplierId });
  res.render("supplier_payments/list", { pageTitle: "طلبات سداد الموردين", active: "supplier_payments", rows });
}

async function newForm(req, res) {
  const formData = await supplierPaymentModel.getFormData();
  res.render("supplier_payments/new", { pageTitle: "طلب سداد مورد جديد", active: "supplier_payments", formData, old: {} });
}

async function create(req, res) {
  try {
    const result = await supplierPaymentModel.create({
      supplierId: req.body.supplier_id,
      treasuryId: req.body.treasury_id,
      amount: req.body.amount,
      requestDate: req.body.request_date,
      reason: req.body.reason,
      clientUuid: req.body.client_uuid,
      userId: req.session.user.id,
    });
    req.flash("success", result.duplicated
      ? `تم استلام الطلب مسبقًا (طلب ${result.request_no}).`
      : `تم إنشاء طلب السداد ${result.request_no} كمسودة.`);
    return res.redirect("/supplier-payments");
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    return res.redirect("/supplier-payments/new");
  }
}

async function show(req, res) {
  const request = await supplierPaymentModel.findById(req.params.id);
  if (!request) { req.flash("error", "طلب السداد غير موجود"); return res.redirect("/supplier-payments"); }
  res.render("supplier_payments/show", { pageTitle: `طلب سداد ${request.request_no}`, active: "supplier_payments", request });
}

async function approve(req, res) {
  try {
    const result = await supplierPaymentModel.approve({ requestId: req.params.id, userId: req.session.user.id });
    if (result.code === "LIMIT_NOT_SET") {
      req.flash("error", "لا يمكن الاعتماد: حد الاعتماد للمستخدم غير مُدرَج أو صفر. يرجى تعيين الحد في ملف المستخدم.");
    } else if (result.code === "LIMIT_EXCEEDED") {
      req.flash("error", "لا يمكن الاعتماد: المبلغ exceeds حد الاعتماد الخاص بالمستخدم.");
    } else {
      req.flash("success", "تم اعتماد طلب السداد بنجاح.");
    }
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
  }
  return res.redirect("/supplier-payments/" + req.params.id);
}

async function reject(req, res) {
  try {
    await supplierPaymentModel.approve2({ requestId: req.params.id, userId: req.session.user.id, rejectReason: req.body.reject_reason });
    req.flash("success", "تم رفض طلب السداد.");
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
  }
  return res.redirect("/supplier-payments/" + req.params.id);
}

async function execute(req, res) {
  try {
    const result = await supplierPaymentModel.execute({ requestId: req.params.id, userId: req.session.user.id });
    if (result.code === "LIMIT_NOT_SET") {
      req.flash("error", "لا يمكن التنفيذ: حد الاعتماد للمستخدم غير مُدرَج أو صفر.");
    } else if (result.code === "NOT_APPROVED") {
      req.flash("error", "لا يمكن التنفيذ: الطلب غير معتمد.");
    } else {
      req.flash("success", `تم تنفيذ سداد المورد ${result.request_no} بنجاح. تم خصم الخزنة وإنشاء القيد المحاسبي Dr 2101 / Cr الخزنة.`);
    }
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
  }
  return res.redirect("/supplier-payments/" + req.params.id);
}

module.exports = { list, newForm, create, show, approve, reject, execute };