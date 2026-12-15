/**
 * Controller أذون الإضافة (مشتريات).
 */

const receiptVoucherModel = require('../models/receiptVoucherModel');
const supplierModel = require('../models/supplierModel');
const warehouseModel = require('../models/warehouseModel');
const itemModel = require('../models/itemModel');
const receiptService = require('../services/receiptService');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await receiptVoucherModel.list();
  res.render('receipt_vouchers/list', { pageTitle: 'أذون الإضافة', active: 'receipt_vouchers', rows });
}

async function newForm(req, res) {
  const [suppliers, warehouses, items] = await Promise.all([
    supplierModel.findActive(),
    warehouseModel.findActive(),
    itemModel.findActive(),
  ]);

  res.render('receipt_vouchers/new', {
    pageTitle: 'إذن إضافة جديد',
    active: 'receipt_vouchers',
    suppliers,
    warehouses,
    items,
  });
}

async function create(req, res) {
  const { warehouse_id, supplier_id, supplier_invoice_no, payment_type } = req.body;

  try {
    const voucherNo = await receiptService.create({
      warehouseId: warehouse_id,
      supplierId: supplier_id,
      supplierInvoiceNo: supplier_invoice_no,
      paymentType: payment_type,
      userId: req.session.user.id,
      lines: receiptService.linesFromBody(req.body),
    });

    req.flash('success', `تم تسجيل إذن الإضافة ${voucherNo} وزيادة المخزون`);
    res.redirect('/receipt-vouchers');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/receipt-vouchers/new');
  }
}

module.exports = { index, newForm, create };
