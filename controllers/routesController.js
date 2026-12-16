/**
 * Routes / Distribution routes controller (Phase 4 - 1.12.9 / 1.12.10).
 */
const routeModel = require('../models/routeModel');
const collectionModel = require('../models/collectionModel');
const authorizationModel = require('../models/authorizationModel');
const crypto = require('crypto');

function scopedRepIds(req, permission = 'visit.schedule') {
  let code = permission;
  if (permission === 'visit.schedule' && !authorizationModel.hasPermission(req.authorization, 'visit.schedule')
    && authorizationModel.hasPermission(req.authorization, 'collection.review')) {
    code = 'collection.review';
  }
  return authorizationModel.allowedRepIds(req.authorization, code);
}

function resolveRouteId(routes, requestedId, fallbackId = null) {
  const id = requestedId ? Number(requestedId) : null;
  if (id && routes.some((r) => Number(r.id) === id)) return id;
  const fallback = fallbackId ? Number(fallbackId) : null;
  if (fallback && routes.some((r) => Number(r.id) === fallback)) return fallback;
  return (routes[0] && routes[0].id) || null;
}

function routeInScope(route, allowedRepIds) {
  if (!Array.isArray(allowedRepIds)) return true;
  return Boolean(route && route.rep_id && allowedRepIds.includes(Number(route.rep_id)));
}

exports.index = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const routes = await routeModel.list({ allowedRepIds });
  res.render('routes/index', { pageTitle: 'خطوط السير', active: 'routes', routes });
};

exports.newForm = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const reps = await routeModel.listRepOptions(allowedRepIds);
  res.render('routes/form', { pageTitle: 'إضافة خط سير', active: 'routes', item: null, reps, codeLocked: false, error: null });
};

exports.create = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  try {
    await routeModel.create({
      name: req.body.name,
      code: req.body.code,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم إنشاء خط السير بنجاح');
    res.redirect('/routes');
  } catch (err) {
    const reps = await routeModel.listRepOptions(allowedRepIds);
    res.status(400).render('routes/form', {
      pageTitle: 'إضافة خط سير',
      active: 'routes',
      item: req.body,
      reps,
      codeLocked: false,
      error: err.message,
    });
  }
};

exports.editForm = async (req, res) => {
  const route = await routeModel.findById(req.params.id);
  if (!route) { req.flash('error', 'خط السير غير موجود'); return res.redirect('/routes'); }
  const allowedRepIds = await scopedRepIds(req);
  if (Array.isArray(allowedRepIds) && (!route.rep_id || !allowedRepIds.includes(Number(route.rep_id)))) {
    req.flash('error', 'لا تملك صلاحية على هذا الخط');
    return res.redirect('/routes');
  }
  const reps = await routeModel.listRepOptions(allowedRepIds);
  const codeLocked = await routeModel.hasMovements(route);
  res.render('routes/form', { pageTitle: 'تعديل خط السير', active: 'routes', item: route, reps, codeLocked, error: null });
};

exports.update = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  try {
    await routeModel.update({
      id: Number(req.params.id),
      name: req.body.name,
      code: req.body.code,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم تحديث خط السير بنجاح');
    res.redirect('/routes');
  } catch (err) {
    const reps = await routeModel.listRepOptions(allowedRepIds);
    const route = await routeModel.findById(req.params.id);
    const codeLocked = await routeModel.hasMovements(route || {});
    res.status(400).render('routes/form', {
      pageTitle: 'تعديل خط السير',
      active: 'routes',
      item: { ...req.body, id: req.params.id },
      reps,
      codeLocked,
      error: err.message,
    });
  }
};

exports.debtIndex = async (req, res) => {
  const allowedRepIds = scopedRepIds(req, 'collection.review');
  if (Array.isArray(allowedRepIds) && !allowedRepIds.length) { req.flash('error', 'لا تملك صلاحية عرض هذه الصفحة'); return res.redirect('/routes'); }
  const routeId = Number(req.params.id);
  const route = await routeModel.findById(routeId);
  if (!route) { req.flash('error', 'خط السير غير موجود'); return res.redirect('/routes'); }
  if (Array.isArray(allowedRepIds) && (!route.rep_id || !allowedRepIds.includes(Number(route.rep_id)))) { req.flash('error', 'غير مصرح'); return res.redirect('/routes'); }

  const currentRepId = route.rep_id ? Number(route.rep_id) : null;
  const assignments = await routeModel.listAssignments(routeId);
  const previousRepIds = [...new Set(assignments.map((row) => Number(row.rep_id)))]
    .filter((id) => id && id !== currentRepId && (!Array.isArray(allowedRepIds) || allowedRepIds.includes(id)));
  const invoices = await routeModel.outstandingInvoicesForReps(previousRepIds);

  res.render('routes/debt', {
    pageTitle: 'تحصيل مديونية مندوب سابق',
    active: 'routes',
    route,
    currentRepId,
    assignments,
    invoices,
    clientUuid: crypto.randomUUID(),
    error: null,
  });
};

exports.debtCollect = async (req, res) => {
  const allowedRepIds = scopedRepIds(req, 'collection.review');
  if (Array.isArray(allowedRepIds) && !allowedRepIds.length) { req.flash('error', 'لا تملك صلاحية تنفيذ هذا الإجراء'); return res.redirect('/routes'); }
  const routeId = Number(req.params.id);
  const route = await routeModel.findById(routeId);
  if (!route) { req.flash('error', 'خط السير غير موجود'); return res.redirect('/routes'); }
  if (Array.isArray(allowedRepIds) && (!route.rep_id || !allowedRepIds.includes(Number(route.rep_id)))) { req.flash('error', 'غير مصرح'); return res.redirect('/routes'); }

  const rawInvoiceIds = [].concat(req.body.invoice_id || []);
  const rawAmounts = [].concat(req.body.amount || []);
  const items = rawInvoiceIds
    .map((invoiceId, index) => ({ invoiceId, amount: rawAmounts[index] }))
    .filter((item) => item.invoiceId && item.amount && !Number.isNaN(Number(item.amount)));

  try {
    const result = await collectionModel.collectOfficeDebt({
      routeId,
      userId: req.session.user.id,
      items,
      notes: req.body.notes,
      clientUuid: req.body.client_uuid,
      allowedRepIds,
    });
    const message = result.replayed
      ? 'تم تسجيل نفس التحصيل سابقًا (طلب مكرر)'
      : `تم تسجيل التحصيل بمبلغ ${result.total} على الخزنة الرئيسية`;
    req.flash('success', message);
  } catch (err) {
    req.flash('error', err.message);
  }
  res.redirect('/routes/' + routeId + '/debt');
};

exports.distributionIndex = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const routes = await routeModel.list({ allowedRepIds });
  const routeId = resolveRouteId(routes, req.query.route_id);
  const items = await routeModel.listDistributionRoutes({ routeId, allowedRepIds });
  res.render('routes/distribution-index', {
    pageTitle: 'خطوط التوزيع',
    active: 'distribution-routes',
    routes,
    rows: items,
    selectedRouteId: routeId,
    dayNames: routeModel.DAY_NAMES,
  });
};

exports.distributionNewForm = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const routes = await routeModel.list({ allowedRepIds });
  const selectedRouteId = resolveRouteId(routes, req.query.route_id);
  const customers = selectedRouteId ? await routeModel.customerOptions(selectedRouteId) : [];
  res.render('routes/distribution-form', {
    pageTitle: 'إضافة خط توزيع',
    active: 'distribution-routes',
    routes,
    item: null,
    selectedRouteId,
    customers,
    selectedCustomerIds: [],
    dayNames: routeModel.DAY_NAMES,
    error: null,
  });
};

exports.distributionCreate = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  try {
    await routeModel.saveDistributionRoute({
      routeId: req.body.route_id,
      code: req.body.code,
      name: req.body.name,
      weekday: req.body.weekday,
      customerIds: [].concat(req.body.customer_ids || []),
      createdBy: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم إنشاء خط التوزيع بنجاح');
    res.redirect('/distribution-routes?route_id=' + encodeURIComponent(req.body.route_id || ''));
  } catch (err) {
    const routes = await routeModel.list({ allowedRepIds });
    const selectedRouteId = resolveRouteId(routes, req.body.route_id);
    const customers = selectedRouteId ? await routeModel.customerOptions(selectedRouteId) : [];
    const selectedCustomerIds = [].concat(req.body.customer_ids || []).filter(Boolean).map(Number);
    res.status(400).render('routes/distribution-form', {
      pageTitle: 'إضافة خط توزيع',
      active: 'distribution-routes',
      routes,
      item: req.body,
      selectedRouteId,
      customers,
      selectedCustomerIds,
      dayNames: routeModel.DAY_NAMES,
      error: err.message,
    });
  }
};

exports.distributionEditForm = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const item = await routeModel.getDistributionRoute(req.params.id);
  if (!item) { req.flash('error', 'خط التوزيع غير موجود'); return res.redirect('/distribution-routes'); }
  if (!routeInScope(item, allowedRepIds)) {
    req.flash('error', 'لا تملك صلاحية على هذا الخط');
    return res.redirect('/distribution-routes');
  }
  const routes = await routeModel.list({ allowedRepIds });
  const selectedRouteId = resolveRouteId(routes, req.query.route_id, item.route_id);
  const changedRoute = Number(selectedRouteId) !== Number(item.route_id);
  const [customers, selected] = await Promise.all([
    routeModel.customerOptions(selectedRouteId),
    changedRoute ? Promise.resolve([]) : routeModel.listDistributionRouteCustomers(item.id),
  ]);
  res.render('routes/distribution-form', {
    pageTitle: 'تعديل خط التوزيع',
    active: 'distribution-routes',
    routes,
    item,
    selectedRouteId,
    customers,
    selectedCustomerIds: selected.map((c) => Number(c.id)),
    dayNames: routeModel.DAY_NAMES,
    error: null,
  });
};

exports.distributionUpdate = async (req, res) => {
  const allowedRepIds = await scopedRepIds(req);
  const id = Number(req.params.id);
  try {
    await routeModel.saveDistributionRoute({
      id,
      routeId: req.body.route_id,
      code: req.body.code,
      name: req.body.name,
      weekday: req.body.weekday,
      customerIds: [].concat(req.body.customer_ids || []),
      createdBy: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم تحديث خط التوزيع بنجاح');
    res.redirect('/distribution-routes?route_id=' + encodeURIComponent(req.body.route_id || ''));
  } catch (err) {
    const routes = await routeModel.list({ allowedRepIds });
    const existing = await routeModel.getDistributionRoute(id);
    const fallbackRouteId = routeInScope(existing, allowedRepIds) ? existing.route_id : null;
    const selectedRouteId = resolveRouteId(routes, req.body.route_id, fallbackRouteId);
    const customers = selectedRouteId ? await routeModel.customerOptions(selectedRouteId) : [];
    const selectedCustomerIds = [].concat(req.body.customer_ids || []).filter(Boolean).map(Number);
    res.status(400).render('routes/distribution-form', {
      pageTitle: 'تعديل خط التوزيع',
      active: 'distribution-routes',
      routes,
      item: { id, route_id: req.body.route_id, code: req.body.code, name: req.body.name, weekday: req.body.weekday },
      selectedRouteId,
      customers,
      selectedCustomerIds,
      dayNames: routeModel.DAY_NAMES,
      error: err.message,
    });
  }
};
