const { body } = require("express-validator");

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [y, m, d] = String(value).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

exports.createSupplierPaymentRequest = [
  body("supplier_id").isInt({ min: 1 }).withMessage("المورد مطلوب").toInt(),
  body("treasury_id").isInt({ min: 1 }).withMessage("الخزنة مطلوبة").toInt(),
  body("amount").trim().notEmpty().withMessage("المبلغ مطلوب").bail().isDecimal({ decimal_digits: "0,4" }).withMessage("المبلغ غير صالح").bail().custom((v) => Number(v) > 0).withMessage("المبلغ يجب أن يكون أكبر من صفر"),
  body("request_date").trim().optional({ checkFalsy: true }).custom(isValidDate).withMessage("تاريخ الطلب غير صالح"),
  body("reason").trim().optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("سبب الطلب طويل جدًا"),
  body("client_uuid").optional({ checkFalsy: true }).isUUID().withMessage("معرف الطلب غير صالح"),
];

exports.approveSupplierPaymentRequest = [
  body("reject_reason").optional({ checkFalsy: true }).isString().trim().isLength({ max: 255 }).withMessage("سبب الرفض طويل جدًا"),
];

exports.executeSupplierPaymentRequest = [
  body("confirm").optional({ checkFalsy: true }).isString().trim().isLength({ max: 50 }).withMessage(),
];