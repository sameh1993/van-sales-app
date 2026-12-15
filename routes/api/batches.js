const express = require('express');
const router = express.Router();
const { can } = require('../../middleware/auth');
const batchModel = require('../../models/batchModel');

router.get('/expiring', can('warehouse.view'), async (req, res, next) => {
  try {
    res.json({ rows: await batchModel.list({ warehouseId: req.query.warehouse_id, itemId: req.query.item_id, days: req.query.days }) });
  } catch (err) { next(err); }
});

module.exports = router;
