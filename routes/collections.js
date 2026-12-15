const express = require('express');
const router = express.Router();
const collectionModel = require('../models/collectionModel');
const { requireLogin, can } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const { safeMessage } = asyncHandler;

/**
 * POST /visits/:id/collections
 * تسجيل تحصيل على فواتير المندوب الحالي فقط.
 * التقييد بـ rep_id داخل الموديل، فلا تظهر فواتير مندوب سابق.
 */
router.post('/:id/collections', requireLogin, can('visit.create'), async (req, res) => {
  try {
    const invoiceIds = Array.isArray(req.body.alloc_invoice_id) ? req.body.alloc_invoice_id : [req.body.alloc_invoice_id];
    const amounts = Array.isArray(req.body.alloc_amount) ? req.body.alloc_amount : [req.body.alloc_amount];
    const allocations = invoiceIds.map((invoiceId, i) => ({ invoiceId: Number(invoiceId), amount: amounts[i] })).filter((x) => x.invoiceId && x.amount);
    const result = await collectionModel.create({ repId: req.session.user.repId, userId: req.session.user.id, customerId: req.body.customer_id, visitId: req.params.id, amount: req.body.amount, allocations, notes: req.body.notes });
    req.flash('success', `تم تسجيل التحصيل ${result.receiptNo}`);
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect('/visits/' + req.params.id);
});

module.exports = asyncHandler.wrapRouter(router);
