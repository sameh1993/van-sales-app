/**
 * Controller فواتير البيع (المندوب).
 * HTTP فقط — الحساب والترحيل في models/invoiceModel.js
 */

const invoiceModel = require('../models/invoiceModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await invoiceModel.listToday(req.session.user.repId);
  res.render('invoices/list', { pageTitle: 'فواتير اليوم', active: 'invoices', rows });
}

async function newForm(req, res) {
  const form = await invoiceModel.formData(req.session.user.repId);
  if (!form) {
    req.flash('error', 'بيانات المندوب غير موجودة');
    return res.redirect('/dashboard');
  }

  res.render('invoices/new', {
    pageTitle: 'فاتورة بيع جديدة',
    active: 'invoices',
    visitId: req.query.visit_id || null,
    ...form,
  });
}

async function create(req, res) {
  const { customer_id, payment_type } = req.body;

  try {
    const { invoiceNo, promoNote, visitId } = await invoiceModel.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      customerId: customer_id,
      visitId: req.body.visit_id || null,
      paymentType: payment_type,
      itemIds: req.body.item_id,
      qtys: req.body.qty,
    });

    req.flash('success', `تم حفظ الفاتورة ${invoiceNo} بنجاح${promoNote}`);
    const targetVisitId = visitId || req.body.visit_id;
    res.redirect(targetVisitId ? `/visits/${targetVisitId}` : '/invoices');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    const back = req.body.visit_id ? `/invoices/new?visit_id=${encodeURIComponent(req.body.visit_id)}` : '/invoices/new';
    res.redirect(back);
  }
}

async function cancel(req, res) {
  try {
    await invoiceModel.cancel({ id: req.params.id, userId: req.session.user.id, reason: req.body.reason });
    req.flash('success', 'تم إلغاء الفاتورة وعكس أثرها');
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect('/invoices');
}

module.exports = { index, newForm, create, cancel };
