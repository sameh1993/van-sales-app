/**
 * Controller مرتجعات العملاء.
 * HTTP فقط — التسجيل والترحيل في services/invoiceReturnService.js
 */

const invoiceReturnModel = require('../models/invoiceReturnModel');
const invoiceReturnService = require('../services/invoiceReturnService');

// قائمة مرتجعات العملاء: المندوب يشوف مرتجعاته بس
async function index(req, res) {
  const user = req.session.user;
  const rows = await invoiceReturnModel.list({
    repId: user.role === 'rep' ? user.repId : null,
  });

  res.render('invoice_returns/list', {
    pageTitle: 'مرتجعات العملاء',
    active: 'invoice_returns',
    rows,
    role: user.role,
  });
}

// مرتجع جديد (مندوب) — ممكن تيجي الفاتورة أو الزيارة من الرابط
async function newForm(req, res) {
  const form = await invoiceReturnService.formData(req.session.user.repId, {
    invoiceId: req.query.invoice_id || null,
    visitId: req.query.visit_id || null,
  });

  res.render('invoice_returns/new', {
    pageTitle: 'مرتجع عميل جديد',
    active: 'invoice_returns',
    ...form,
  });
}

async function create(req, res) {
  try {
    const { returnNo, returnId } = await invoiceReturnService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      invoiceId: req.body.invoice_id,
      visitId: req.body.visit_id || null,
      itemIds: req.body.invoice_item_id,
      qtys: req.body.qty,
      notes: req.body.notes,
    });

    req.flash('success', `تم تسجيل المرتجع ${returnNo} وإرجاع البضاعة لمخزنك`);
    res.redirect('/invoice-returns/' + returnId);
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    const back = req.body.invoice_id
      ? '/invoice-returns/new?invoice_id=' + req.body.invoice_id
      : '/invoice-returns/new';
    res.redirect(back);
  }
}

// تفاصيل إشعار المرتجع
async function view(req, res) {
  const user = req.session.user;
  const data = await invoiceReturnService.detail(req.params.id);
  if (!data) return res.redirect('/invoice-returns');

  if (user.role === 'rep' && data.doc.rep_id !== user.repId) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذا المرتجع');
    return res.redirect('/invoice-returns');
  }

  res.render('invoice_returns/view', {
    pageTitle: 'مرتجع ' + data.doc.return_no,
    active: 'invoice_returns',
    doc: data.doc,
    items: data.items,
  });
}

module.exports = { index, newForm, create, view };
