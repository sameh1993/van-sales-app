const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const supplierPayments = asyncHandler.wrapController(require("../controllers/supplierPaymentsController"));
const { requireLogin, can } = require("../middleware/auth");
const { handleValidation } = require("../middleware/validation");
const { createSupplierPaymentRequest, approveSupplierPaymentRequest, executeSupplierPaymentRequest } = require("../scripts/validators/supplierPaymentValidator");

router.get("/", requireLogin, can("supplier_payment.view"), supplierPayments.list);
router.get("/new", requireLogin, can("supplier_payment.request"), supplierPayments.newForm);
router.post("/", requireLogin, can("supplier_payment.request"), createSupplierPaymentRequest, handleValidation({ redirectTo: "/supplier-payments/new" }), supplierPayments.create);
router.get("/:id", requireLogin, can("supplier_payment.view"), supplierPayments.show);
router.post("/:id/approve", requireLogin, can("supplier_payment.approve"), approveSupplierPaymentRequest, handleValidation({ redirectTo: (req) => `/supplier-payments/${req.params.id}` }), supplierPayments.approve);
router.post("/:id/reject", requireLogin, can("supplier_payment.approve"), supplierPayments.reject);
router.post("/:id/execute", requireLogin, can("supplier_payment.execute"), executeSupplierPaymentRequest, handleValidation({ redirectTo: (req) => `/supplier-payments/${req.params.id}` }), supplierPayments.execute);

module.exports = router;