const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const reportsCtrl = asyncHandler.wrapController(require("../controllers/reportsController"));
const { requireLogin, can } = require("../middleware/auth");
const { body, param } = require("express-validator");
const { handleValidation } = require("../middleware/validation");

router.get(
  "/",
  requireLogin,
  can("report.view"),
  reportsCtrl.list
);

router.get(
  "/customer-statement/:customerId",
  requireLogin,
  can("report.view"),
  [
    param("customerId").optional().isInt({ min: 1 }).withMessage("معرف العميل غير صالح").toInt(),
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
    body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.customerStatement
);

router.get(
  "/supplier-statement/:supplierId",
  requireLogin,
  can("report.view"),
  [
    param("supplierId").optional().isInt({ min: 1 }).withMessage("معرف المورد غير صالح").toInt(),
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
    body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.supplierStatement
);

router.get(
  "/ar-aging",
  requireLogin,
  can("report.view"),
  [
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
    body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
    body("asOf").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("تاريخ المقارنة غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.arAging
);

router.get(
  "/income-statement",
  requireLogin,
  can("report.view"),
  [
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.incomeStatementDetailed
);

router.get(
  "/trial-balance",
  requireLogin,
  can("report.view"),
  [
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.trialBalance
);

router.get(
  "/treasury-stats",
  requireLogin,
  can("report.view"),
  [
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.treasuryStats
);

router.get(
  "/lost-sales",
  requireLogin,
  can("report.view"),
  [
    body("from").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("من التاريخ غير صالح"),
    body("to").optional({ checkFalsy: true }).custom((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage("إلى التاريخ غير صالح"),
    body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
  ],
  handleValidation({ redirectTo: "/reports" }),
  reportsCtrl.lostSales
);

module.exports = router;