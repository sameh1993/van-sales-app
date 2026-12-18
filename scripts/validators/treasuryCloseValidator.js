const { body } = require("express-validator");

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [y, m, d] = String(value).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

exports.dailyClose = [
  body("treasury_id").isInt({ min: 1 }).withMessage("الخزنة مطلوبة").toInt(),
  body("date").trim().notEmpty().withMessage("التاريخ مطلوب").bail().custom(isValidDate).withMessage("التاريخ غير صالح"),
  body("actual_cash").optional({ checkFalsy: true }).isDecimal({ decimal_digits: "0,4" }).withMessage("القيمة النقدية غير صالحة"),
  body("settlement_id").optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage("معرف التسوية"),
];