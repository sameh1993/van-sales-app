/**
 * Controller مرتجعات العملاء.
 * HTTP فقط — التسجيل والترحيل في services/invoiceReturnService.js
 */

const invoiceReturnModel = require('../models/invoiceReturnModel');
const invoiceModel = require('../models/invoiceModel');
const invoiceReturnService = require('../services/invoiceReturnService');
const { safeMessage } = require('../middleware/asyncHandler');
const authorizationModel = require('../models/authorizationModel');

function returnScope(req) {
  return authorizationModel.allowedRepIds(req.authorization, 'invoice_return.view');
}

function canAccessRep(scope, repId) {
  return scope === null || (Array.isArray(scope) && scope.includes(Number(repId)));
}

function canSeeReturn(req, repId) {
  return canAccessRep(returnScope(req), repId);
}

// قائمة مرتجعات العملاء: المندوب يشوف مرتجعاته بس
async function index(req, res) {
  const user = req.session.user;
  const scope = returnScope(req);
  const rows = await invoiceReturnModel.list(scope === null ? {} : { repIds: scope });

  res.render('invoice_returns/list', {
    pageTitle: 'مرتجعات العملاء',
    active: 'invoice_returns',
    rows,
    role: user.role,
    isRep: Boolean(user.repId && authorizationModel.hasPermission(req.authorization, 'invoice_return.create')),
  });
}

// مرتجع جديد (مندوب) — ممكن تيجي الفاتورة أو الزيارة من الرابط
async function newForm(req, res) {
  const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.create');
  if (Array.isArray(scope) && !scope.length) {
    req.flash('error', 'ليس لديك صلاحية لتسجيل مرتجع');
    return res.redirect('/invoice-returns');
  }
  const form = await invoiceReturnService.formData(scope, {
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
    const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.create');
    const invoiceId = Number(req.body.invoice_id);
    const invoice = Number.isInteger(invoiceId) && invoiceId > 0
      ? await invoiceModel.findForReturn(invoiceId, null, false)
      : null;
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    if (!canAccessRep(scope, invoice.rep_id)) throw new Error('ليس لديك صلاحية على هذه الفاتورة');

    const result = await invoiceReturnService.create({
      repId: invoice.rep_id,
      userId: req.session.user.id,
      invoiceId: invoice.id,
      visitId: req.body.visit_id || null,
      itemIds: req.body.invoice_item_id,
      qtys: req.body.qty,
      notes: req.body.notes,
    });

    req.flash('success', `تم تسجيل المرتجع ${result.returnNo} وإرجاع البضاعة لمخزنك`);
    const targetVisitId = req.body.visit_id || result.visitId;
    res.redirect(targetVisitId ? `/visits/${targetVisitId}` : '/invoice-returns/' + result.returnId);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    const params = new URLSearchParams();
    if (req.body.invoice_id) params.set('invoice_id', req.body.invoice_id);
    if (req.body.visit_id) params.set('visit_id', req.body.visit_id);
    const qs = params.toString();
    res.redirect('/invoice-returns/new' + (qs ? `?${qs}` : ''));
  }
}

// تفاصيل إشعار المرتجع
async function view(req, res) {
  const user = req.session.user;
  const data = await invoiceReturnService.detail(req.params.id);
  if (!data) return res.redirect('/invoice-returns');

  if (!canSeeReturn(req, data.doc.rep_id)) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذا المرتجع');
    return res.redirect('/invoice-returns');
  }

  res.render('invoice_returns/view', {
    pageTitle: 'مرتجع ' + data.doc.return_no,
    active: 'invoice_returns',
    doc: data.doc,
    items: data.items,
    docItems: data.items,
    canEdit: ['draft', 'active'].includes(data.doc.status) && canEditReturn(req, data.doc.rep_id),
    canCancel: data.doc.status !== 'cancelled' && canSeeReturn(req, data.doc.rep_id),
  });
}

function canEditReturn(req, repId) {
  const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.update');
  return canAccessRep(scope, repId);
}

// نموذج تعديل المرتجع (مسودة أو مرحّل — المرحّل يُعكس ثم يُعاد ترحيله)
async function editForm(req, res) {
  const ret = await invoiceReturnModel.findDetail(req.params.id);
  if (!ret) {
    req.flash('error', 'المرتجع غير موجود');
    return res.redirect('/invoice-returns');
  }
  if (!['draft', 'active'].includes(ret.status)) {
    req.flash('error', 'لا يمكن تعديل مرتجع ملغى');
    return res.redirect('/invoice-returns/' + req.params.id);
  }
  if (!canEditReturn(req, ret.rep_id)) {
    req.flash('error', 'ليس لديك صلاحية تعديل هذا المرتجع');
    return res.redirect('/invoice-returns/' + req.params.id);
  }
  const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.update');
  const form = await invoiceReturnService.formData(scope, {
    invoiceId: ret.invoice_id,
    visitId: ret.visit_id,
  });
  const returnItems = await invoiceReturnModel.items(req.params.id);

  res.render('invoice_returns/edit', {
    pageTitle: 'تعديل المرتجع ' + ret.return_no,
    active: 'invoice_returns',
    doc: ret,
    ...form,
    docItems: returnItems,
  });
}

// تعديل المرتجع (معاملة ذرية: عكس القديم ثم تسجيل الجديد)
async function update(req, res) {
  try {
    const detail = await invoiceReturnModel.findDetail(req.params.id);
    if (!detail) throw new Error('المرتجع غير موجود');
    const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.update');
    if (!canAccessRep(scope, detail.rep_id)) throw new Error('ليس لديك صلاحية تعديل هذا المرتجع');
    if (!['draft', 'active'].includes(detail.status)) throw new Error('لا يمكن تعديل مرتجع ملغى');

    const visitId = Number(req.body.visit_id) || Number(detail.visit_id);
    if (!visitId) throw new Error('الزيارة غير محددة');

    const result = await invoiceReturnService.updateInVisit({
      visitId,
      returnId: Number(req.params.id),
      repId: detail.rep_id,
      userId: req.session.user.id,
      itemIds: req.body.invoice_item_id,
      qtys: req.body.qty,
      notes: req.body.notes,
    });

    req.flash('success', `تم تعديل المرتجع ${result.returnNo} بنجاح`);
    res.redirect('/invoice-returns/' + req.params.id);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect('/invoice-returns/' + req.params.id + '/edit');
  }
}

async function cancel(req, res) {
  try {
    const detail = await invoiceReturnModel.findDetail(req.params.id);
    const scope = authorizationModel.allowedRepIds(req.authorization, 'invoice_return.create');
    if (!detail || !canAccessRep(scope, detail.rep_id)) {
      req.flash('error', 'ليس لديك صلاحية على هذا المرتجع');
      return res.redirect('/invoice-returns');
    }
    await invoiceReturnModel.cancel({ id: req.params.id, userId: req.session.user.id, reason: req.body.reason });
    req.flash('success', 'تم إلغاء المرتجع وعكس أثره');
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect('/invoice-returns');
}

module.exports = { index, newForm, create, view, editForm, update, cancel };
