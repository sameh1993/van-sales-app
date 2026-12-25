const reportModel = require("../models/reportModel");
const authorizationModel = require("../models/authorizationModel");
const { safeMessage } = require("../middleware/asyncHandler");

async function customerStatement(req, res) {
  try {
    const customerId = Number(req.params.customerId || req.query.customerId || 0);
    const { from, to, repId } = req.query;
    if (!customerId) {
      req.flash("error", "معرف العميل مطلوب");
      return res.redirect("/reports");
    }
    let rows = await reportModel.customerStatement(customerId, { from, to, repId }, res.locals?.conn);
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
    const rows = await reportModel.supplierStatement(supplierId, { from, to, repId }, res.locals?.conn);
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

async function lostSales(req, res) {
  try {
    const user = req.session.user;
    const { repId, rep_id } = req.query;
    const today = new Date().toISOString().slice(0, 10);
    const from = req.query.from || `${today.slice(0, 8)}01`;
    const to = req.query.to || today;

    // تحديد نطاق المندوبين المسموح للمستخدم برؤيتهم
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'lost_sales.view');
    const isRep = Array.isArray(allowedRepIds) && allowedRepIds.length === 1
      && Number(allowedRepIds[0]) === Number(user.repId);

    // إذا المستخدم مندوب، يقيد على نفسه فقط
    let effectiveRepIds = null;
    if (isRep) {
      effectiveRepIds = [Number(user.repId)];
    } else if (Array.isArray(allowedRepIds) && allowedRepIds.length > 0) {
      effectiveRepIds = allowedRepIds;
    }

    // التحقق من أن repId المطلوب within النطاق المسموح
    let requestedRepId = null;
    const rawRepId = repId || rep_id;
    if (rawRepId) {
      const rid = Number(rawRepId);
      if (effectiveRepIds === null || effectiveRepIds.includes(rid)) {
        requestedRepId = rid;
      }
    } else if (isRep) {
      requestedRepId = Number(user.repId);
    }

    const conn = res.locals?.conn;
    const matrixRepIds = requestedRepId ? [requestedRepId] : effectiveRepIds;
    const matrix = await reportModel.lostSalesMatrix(from, to, conn, { repIds: matrixRepIds });
    const types = [
      { value: "lost_sales", label: "فاقد البيع" },
      { value: "sales_by_rep", label: "المبيعات لكل مندوب" },
      { value: "sales_by_item", label: "المبيعات لكل صنف" },
      { value: "sales_by_customer", label: "المبيعات لكل عميل" },
      { value: "customer_balances", label: "رصيد العملاء" },
      { value: "rep_performance", label: "أداء المناديب" },
      { value: "inventory_variance", label: "تفاوت المخزون" },
      { value: "top_items", label: "الأصناف الأكثر مبيعًا" },
      { value: "warehouse_ledger", label: "دفتر المخزن" },
      { value: "rep_stock", label: "رصيد مندوب" },
      { value: "treasury_balances", label: "أرصدة الخزن" },
      { value: "treasury_ledger", label: "دفتر الخزنة" },
      { value: "sales_discounts", label: "خصومات وعروض الفواتير" },
      { value: "promotion_usage", label: "استخدام العروض" },
    ];
    // جلب قائمة المناديب النشطة لفلتر التقرير (مقيّدة بالنطاق)
    const reps = await reportModel.activeReps(effectiveRepIds, conn);
    res.render("reports/lost-sales", {
      pageTitle: "تقرير فاقد البيع",
      active: "reports",
      type: "lost_sales",
      from,
      to,
      repId: requestedRepId || "",
      reps,
      types,
      matrix,
    });
  } catch (err) {
    console.error(err);
    req.flash("error", safeMessage(err));
    res.redirect("/reports");
  }
}

async function treasuryStats(req, res) {
  try {
    const { from, to } = req.query;
    const stats = await reportModel.treasuryStats({ from, to }, res.locals?.conn);
    res.render("reports/treasury_stats", {
      pageTitle: "إحصائيات الخزينة",
      active: "reports",
      from: from || "",
      to: to || "",
      stats,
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
  lostSales,
  treasuryStats,
  list,
};