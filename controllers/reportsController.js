const reportModel = require("../models/reportModel");
const { safeMessage } = require("../middleware/asyncHandler");

async function customerStatement(req, res) {
  try {
    const customerId = Number(req.params.customerId || req.query.customerId || 0);
    const { from, to, repId } = req.query;
    if (!customerId) {
      req.flash("error", "معرف العميل مطلوب");
      return res.redirect("/reports");
    }
    const conn = res.locals?.conn; // will be provided by route middleware
    // If no conn available, we'll render with empty data or ask for session
    let rows;
    if (conn) {
      rows = await reportModel.customerStatement(customerId, { from, to, repId }, conn);
    } else {
      rows = [];
    }
    res.render("reports/customer_statement", {
      pageTitle: "كشف حساب العميل",
      active: "reports",
      customerId,
      from: from || "",
      to: to || "",
      repId: repId || "",
      rows,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function supplierStatement(req, res) {
  try {
    const supplierId = Number(req.params.supplierId || req.query.supplierId || 0);
    const { from, to, repId } = req.query;
    if (!supplierId) {
      req.flash("error", "معرف المورد مطلوب");
      return res.redirect("/reports");
    }
    let rows;
    if (res.locals?.conn) {
      rows = await reportModel.supplierStatement(supplierId, { from, to, repId }, res.locals.conn);
    } else {
      rows = [];
    }
    res.render("reports/supplier_statement", {
      pageTitle: "كشف حساب المورد",
      active: "reports",
      supplierId,
      from: from || "",
      to: to || "",
      repId: repId || "",
      rows,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function arAging(req, res) {
  try {
    const { from, to, repId, asOf } = req.query;
    let conn;
    if (res.locals?.conn) {
      conn = res.locals.conn;
    }
    const rows = await reportModel.arAging({ from, to, repId, asOf }, conn);
    res.render("reports/ar_aging", {
      pageTitle: "أر-age ديون العملاء",
      active: "reports",
      from: from || "",
      to: to || "",
      repId: repId || "",
      asOf: asOf || new Date().toISOString().slice(0, 10),
      rows,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function incomeStatementDetailed(req, res) {
  try {
    const { from, to } = req.query;
    let conn;
    if (res.locals?.conn) {
      conn = res.locals.conn;
    }
    const rows = await reportModel.incomeStatementDetailed({ from, to }, conn);
    res.render("reports/income_statement", {
      pageTitle: "إجمالي الربح والخسارة",
      active: "reports",
      from: from || "",
      to: to || "",
      rows,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function trialBalance(req, res) {
  try {
    const { from, to } = req.query;
    let conn;
    if (res.locals?.conn) {
      conn = res.locals.conn;
    }
    const { rows, totalDebit, totalCredit } = await reportModel.trialBalance({ from, to }, conn);
    res.render("reports/trial_balance", {
      pageTitle: "رصيد الحسابات",
      active: "reports",
      from: from || "",
      to: to || "",
      rows,
      totalDebit,
      totalCredit,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function list(req, res) {
  // Simple dashboard-style report list
  res.render("reports/list", {
    pageTitle: "التقارير",
    active: "reports",
  });
}

module.exports = {
  customerStatement,
  supplierStatement,
  arAging,
  incomeStatementDetailed,
  trialBalance,
  list,
};