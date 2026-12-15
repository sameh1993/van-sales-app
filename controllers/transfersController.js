/**
 * Controller التحويلات بين المخازن.
 */

const transferVoucherModel = require('../models/transferVoucherModel');
const warehouseModel = require('../models/warehouseModel');
const itemModel = require('../models/itemModel');
const transferService = require('../services/transferService');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await transferVoucherModel.list();
  res.render('transfers/list', { pageTitle: 'التحويلات بين المخازن', active: 'transfers', rows });
}

async function newForm(req, res) {
  const [warehouses, items] = await Promise.all([
    warehouseModel.findActive(),
    itemModel.findActive(),
  ]);

  res.render('transfers/new', {
    pageTitle: 'تحويل بين مخازن',
    active: 'transfers',
    warehouses,
    items,
  });
}

async function create(req, res) {
  const { from_warehouse_id, to_warehouse_id } = req.body;

  try {
    const voucherNo = await transferService.create({
      fromWarehouseId: from_warehouse_id,
      toWarehouseId: to_warehouse_id,
      userId: req.session.user.id,
      lines: transferService.linesFromBody(req.body),
    });

    req.flash('success', `تم التحويل ${voucherNo} بنجاح`);
    res.redirect('/transfers');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/transfers/new');
  }
}

module.exports = { index, newForm, create };
