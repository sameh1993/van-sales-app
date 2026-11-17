/**
 * Controller فواتير البيع (المندوب).
 * HTTP فقط — الحساب والترحيل في services/invoiceService.js
 */

const invoiceModel = require('../models/invoiceModel');
const invoiceService = require('../services/invoiceService');

async function index(req, res) {
  const rows = await invoiceModel.listToday(req.session.user.repId);
  res.render('invoices/list', { pageTitle: 'فواتير اليوم', active: 'invoices', rows });
}

async function newForm(req, res) {
  const form = await invoiceService.formData(req.session.user.repId);
  if (!form) {
    req.flash('error', 'بيانات المندوب غير موجودة');
    return res.redirect('/dashboard');
  }

  res.render('invoices/new', {
    pageTitle: 'فاتورة بيع جديدة',
    active: 'invoices',
    ...form,
  });
}

async function create(req, res) {
  const { customer_id, payment_type } = req.body;

  try {
    const { invoiceNo, promoNote } = await invoiceService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      customerId: customer_id,
      visitId: req.body.visit_id || null,
      paymentType: payment_type,
      itemIds: req.body.item_id,
      qtys: req.body.qty,
    });

    req.flash('success', `تم حفظ الفاتورة ${invoiceNo} بنجاح${promoNote}`);
    res.redirect('/invoices');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/invoices/new');
  }
}

module.exports = { index, newForm, create };
