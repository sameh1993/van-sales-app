const { body, param } = require("express-validator");

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [y, m, d] = String(value).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**validator for customer statement: customer_id + optional from/to/repid */
exports.customerStatementValidator = [
  param("customerId").isInt({ min: 1 }).withMessage("معرف العميل مطلوب").toInt(),
  body("from").optional({ checkFalsy: true }).custom(isValidDate).withMessage("من التاريخ غير صالح"),
  body("to").optional({ checkFalsy: true }).custom(isValidDate).withMessage("إلى التاريخ غير صالح"),
  body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
];

/**validator for supplier statement: supplier_id + optional from/to/repid */
exports.supplierStatementValidator = [
  param("supplierId").isInt({ min: 1 }).withMessage("معرف المورد مطلوب").toInt(),
  body("from").optional({ checkFalsy: true }).custom(isValidDate).withMessage("من التاريخ غير صالح"),
  body("to").optional({ checkFalsy: true }).custom(isValidDate).withMessage("إلى التاريخ غير صالح"),
  body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
];

/**validator for AR aging: optional from/to/repid/asOf */
exports.arAgingValidator = [
  body("from").optional({ checkFalsy: true }).custom(isValidDate).withMessage("من التاريخ غير صالح"),
  body("to").optional({ checkFalsy: true }).custom(isValidDate).withMessage("إلى التاريخ غير صالح"),
  body("repId").optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage("معرف المندوب غير صالح"),
  body("asOf").optional({ checkFalsy: true }).custom(isValidDate).withMessage("تاريخ المقارنة غير صالح"),
];

/**validator for income statement: optional from/to */
exports.incomeStatementValidator = [
  body("from").optional({ checkFalsy: true }).custom(isValidDate).withMessage("من التاريخ غير صالح"),
  body("to").optional({ checkFalsy: true }).custom(isValidDate).withMessage("إلى التاريخ غير صالح"),
];