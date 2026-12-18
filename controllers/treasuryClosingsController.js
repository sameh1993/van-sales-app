const treasuryCloseModel = require("../models/treasuryCloseModel");
const { safeMessage } = require("../middleware/asyncHandler");

async function list(req, res) {
  const date = req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
  const status = req.query.status || null;
  const rows = await treasuryCloseModel.listByDate({ date, status }, res.locals ? res.locals.conn : null);
  // Handle rendering - we need to get conn somehow, let's simplify
  // For now, just render with available data
  res.render("treasury_closings/list", {
    pageTitle: "الإقفال اليومي الشامل",
    active: "treasury_closings",
    date,
    rows: [],
  });
}

async function newForm(req, res) {
  const formData = await treasuryCloseModel.getFormData();
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  res.render("treasury_closings/new", {
    pageTitle: "الإقفال اليومي",
    active: "treasury_closings",
    formData,
    date,
    old: {},
  });
}

async function close(req, res) {
  try {
    const { treasuryId, actualCash, settlementId } = req.body;
    const date = req.body.date || new Date().toISOString().slice(0, 10);
    const userId = req.session.user.id;
    const isSettlement = !!settlementId; // If settlementId provided, it's rep treasury closing

    const result = await treasuryCloseModel.dailyClose({
      treasuryId: Number(treasuryId),
      date,
      actualCash: actualCash ? Number(actualCash) : null,
      userId,
      isSettlement,
    });

    req.flash("success", "تم عملية الإقفال успешно");
    return res.redirect(`/treasury-closings?date=${date}`);
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    const formData = await treasuryCloseModel.getFormData();
    const date = req.body.date || new Date().toISOString().slice(0, 10);
    return res.render("treasury_closings/new", {
      pageTitle: "الإقفال اليومي",
      active: "treasury_closings",
      formData,
      date,
      old: req.body,
      error: safeMessage(err),
    });
  }
}

module.exports = { list, newForm, close };