const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const treasuryClosings = asyncHandler.wrapController(require("../controllers/treasuryClosingsController"));
const { requireLogin, can } = require("../middleware/auth");
const { handleValidation } = require("../middleware/validation");
const { dailyClose } = require("../scripts/validators/treasuryCloseValidator");

router.get("/", requireLogin, can("treasury.close"), treasuryClosings.list);
router.get("/new", requireLogin, can("treasury.close"), treasuryClosings.newForm);
router.post(
  "/",
  requireLogin,
  can("treasury.close"),
  dailyClose,
  handleValidation({ redirectTo: "/treasury-closings/new" }),
  treasuryClosings.close
);

module.exports = router;