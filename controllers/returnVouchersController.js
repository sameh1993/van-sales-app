/**
 * Controller مرتجعات المشتريات / المرتجعات للمخزن.
 */

const returnVoucherModel = require('../models/returnVoucherModel');
const supplierModel = require('../models/supplierModel');
const warehouseModel = require('../models/warehouseModel');
const itemModel = require('../models/itemModel');
const returnService = require('../services/returnService');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await returnVoucherModel.list();
  res.render('return_vouchers/list', { pageTitle: 'المرتجعات', active: 'return_vouchers', rows });
}

async function newForm(req, res) {
  const [warehouses, items, suppliers] = await Promise.all([
    warehouseModel.findActive(),
    itemModel.findActive(),
    supplierModel.findActive(),
  ]);

  res.render('return_vouchers/new', {
    pageTitle: 'مرتجع جديد',
    active: 'return_vouchers',
    warehouses,
    items,
    suppliers,
  });
}

async function create(req, res) {
  const { warehouse_id, return_type, supplier_id, notes } = req.body;

  try {
    const voucherNo = await returnService.create({
      warehouseId: warehouse_id,
      returnType: return_type,
      supplierId: supplier_id,
      notes,
      userId: req.session.user.id,
      lines: returnService.linesFromBody(req.body),
    });

    req.flash('success', `تم تسجيل مرتجع ${voucherNo}`);
    res.redirect('/return-vouchers');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/return-vouchers/new');
  }
}

module.exports = { index, newForm, create };
