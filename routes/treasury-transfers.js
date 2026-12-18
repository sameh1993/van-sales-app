const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const treasuryTransfers = asyncHandler.wrapController(require("../controllers/treasuryTransfersController"));
const { requireLogin, can } = require("../middleware/auth");
const { handleValidation } = require("../middleware/validation");
const { createTreasuryTransfer, confirmTreasuryTransfer } = require("../scripts/validators/treasuryTransferValidator");

router.get("/", requireLogin, can("treasury_transfer.view"), treasuryTransfers.list);
router.get("/new", requireLogin, can("treasury_transfer.request"), treasuryTransfers.newForm);
router.post("/", requireLogin, can("treasury_transfer.request"), createTreasuryTransfer, handleValidation({ redirectTo: "/treasury-transfers/new" }), treasuryTransfers.create);
router.get("/:id", requireLogin, can("treasury_transfer.view"), treasuryTransfers.show);
router.post("/:id/confirm", requireLogin, can("treasury_transfer.confirm"), confirmTreasuryTransfer, handleValidation({ redirectTo: (req) => `/treasury-transfers/${req.params.id}` }), treasuryTransfers.confirm);
router.post("/:id/reject", requireLogin, can("treasury_transfer.confirm"), treasuryTransfers.reject);

module.exports = router;