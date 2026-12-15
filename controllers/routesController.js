const routeModel = require('../models/routeModel');
const collectionModel = require('../models/collectionModel');
const authorizationModel = require('../models/authorizationModel');

function repScope(req) {
  // sales manager/supervisor scope by visit.schedule; admin gets all
  return authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
}

/**
 * GET /routes
 * List routes with permission filtering.
 */
exports.index = async (req, res) => {
  const allowedRepIds = repScope(req);
  const routes = await routeModel.list({ allowedRepIds });
  res.render('routes/index', { pageTitle: 'خطوط السير', active: 'routes', routes });
};

/**
 * GET /routes/new
 * Show new route form.
 */
exports.newForm = async (req, res) => {
  const allowedRepIds = repScope(req);
  const reps = await routeModel.repOptions(allowedRepIds);
  res.render('routes/form', { pageTitle: 'خط سير جديد', active: 'routes', route: null, reps, error: null });
};

/**
 * POST /routes
 * Create a new route.
 */
exports.create = async (req, res) => {
  const allowedRepIds = repScope(req);
  try {
    await routeModel.create({
      name: req.body.name,
      code: req.body.code,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم إنشاء خط السير');
    res.redirect('/routes');
  } catch (err) {
    const reps = await routeModel.repOptions(allowedRepIds);
    res.status(400).render('routes/form', { pageTitle: 'خط سير جديد', active: 'routes', route: { ...req.body, rep_id: req.body.rep_id }, reps, error: err.message });
  }
};

/**
 * GET /routes/:id/edit
 * Show edit route form.
 */
exports.editForm = async (req, res) => {
  const allowedRepIds = repScope(req);
  const route = await routeModel.findById(req.params.id);
  if (!route) { req.flash('error', 'خط السير غير موجود'); return res.redirect('/routes'); }
  if (Array.isArray(allowedRepIds) && route.rep_id && !allowedRepIds.includes(Number(route.rep_id))) {
    req.flash('error', 'غير مصرح'); return res.redirect('/routes');
  }
  const reps = await routeModel.repOptions(allowedRepIds);
  if (route.rep_id && !reps.find(r => Number(r.id) === Number(route.rep_id))) {
    // ignore; scope block above handles
  }
  res.render('routes/form', { pageTitle: 'تعديل خط السير', active: 'routes', route, reps, error: null });
};

/**
 * PUT /routes/:id
 * Update a route. Critical rule: when rep changes, invoices.rep_id stays fixed
 * to the old rep. Only the displayed name changes, and the new rep only sees
 * his own invoices.
 */
exports.update = async (req, res) => {
  const allowedRepIds = repScope(req);
  try {
    await routeModel.update({
      id: req.params.id,
      name: req.body.name,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', 'تم تحديث خط السير');
    res.redirect('/routes');
  } catch (err) {
    const route = await routeModel.findById(req.params.id);
    const reps = await routeModel.repOptions(allowedRepIds);
    res.status(400).render('routes/form', { pageTitle: 'تعديل خط السير', active: 'routes', route: { ...(route||{}), name: req.body.name, rep_id: req.body.rep_id }, reps, error: err.message });
  }
};

/**
 * GET /routes/distribution-routes
 * List weekly distribution routes.
 */
exports.distributionIndex = async (req, res) => {
  const allowedRepIds = repScope(req);
  const routeId = req.query.route_id || null;
  const routes = await routeModel.list({ allowedRepIds });
  const rows = await routeModel.listDistributionRoutes({ routeId, allowedRepIds });
  res.render('routes/distribution-index', { pageTitle: 'خطوط التوزيع الأسبوعية', active: 'distribution-routes', routes, rows, selectedRouteId: routeId, dayNames: routeModel.DAY_NAMES });
};

/**
 * GET /distribution-routes/new
 * Show new distribution route form.
 */
exports.distributionNewForm = async (req, res) => {
  const allowedRepIds = repScope(req);
  const routes = await routeModel.list({ allowedRepIds });
  const selectedRouteId = req.query.route_id || (routes[0] && routes[0].id) || null;
  const customers = selectedRouteId ? await routeModel.customerOptions(selectedRouteId) : [];
  res.render('routes/distribution-form', { pageTitle: 'خط توزيع جديد', active: 'distribution-routes', routes, item: null, selectedRouteId, customers, selectedCustomerIds: [], dayNames: routeModel.DAY_NAMES, error: null });
};

/**
 * GET /distribution-routes/:id/edit
 * Show edit distribution route form.
 */
exports.distributionEditForm = async (req, res) => {
  const allowedRepIds = repScope(req);
  const item = await routeModel.getDistributionRoute(req.params.id);
  if (!item) { req.flash('error', 'خط التوزيع غير موجود'); return res.redirect('/distribution-routes'); }
  if (Array.isArray(allowedRepIds) && item.rep_id && !allowedRepIds.includes(Number(item.rep_id))) { req.flash('error', 'غير مصرح'); return res.redirect('/distribution-routes'); }
  const routes = await routeModel.list({ allowedRepIds });
  const customers = await routeModel.customerOptions(item.route_id);
  const selected = await routeModel.listDistributionRouteCustomers(item.id);
  res.render('routes/distribution-form', { pageTitle: 'تعديل خط توزيع', active: 'distribution-routes', routes, item, selectedRouteId: item.route_id, customers, selectedCustomerIds: selected.map(c=>Number(c.id)), dayNames: routeModel.DAY_NAMES, error: null });
};

/**
 * PUT /distribution-routes/:id
 * Save distribution route with customer assignments.
 */
exports.distributionSave = async (req, res) => {
  const allowedRepIds = repScope(req);
  const id = req.params.id || null;
  try {
    const customerIds = [].concat(req.body.customer_ids || []).filter(Boolean);
    await routeModel.saveDistributionRoute({
      id,
      routeId: req.body.route_id,
      code: req.body.code,
      name: req.body.name,
      weekday: req.body.weekday,
      customerIds,
      allowedRepIds,
    });
    req.flash('success', id ? 'تم تحديث خط التوزيع' : 'تم إنشاء خط التوزيع');
    res.redirect('/distribution-routes?route_id=' + encodeURIComponent(req.body.route_id || ''));
  } catch (err) {
    const routes = await routeModel.list({ allowedRepIds });
    const selectedRouteId = req.body.route_id || (routes[0] && routes[0].id) || null;
    const customers = selectedRouteId ? await routeModel.customerOptions(selectedRouteId) : [];
    const selectedCustomerIds = [].concat(req.body.customer_ids || []).filter(Boolean).map(Number);
    res.status(400).render('routes/distribution-form', {
      pageTitle: id ? 'تعديل خط توزيع' : 'خط توزيع جديد', active: 'distribution-routes', routes,
      item: { id, route_id: req.body.route_id, code: req.body.code, name: req.body.name, weekday: req.body.weekday },
      selectedRouteId, customers, selectedCustomerIds, dayNames: routeModel.DAY_NAMES, error: err.message,
    });
  }
};

/**
 * GET /routes/:id/debt
 * شاشة المحاسب: مديونية المناديب السابقين على خط السير.
 * الفواتير تفضل منسوبة للمندوب القديم، والتحصيل يدخل الخزنة الرئيسية.
 */
exports.debtIndex = async (req, res) => {
  const routeId = Number(req.params.id);
  const route = await routeModel.findById(routeId);
  if (!route) { req.flash('error', 'خط السير غير موجود'); return res.redirect('/routes'); }

  const currentRepId = route.rep_id ? Number(route.rep_id) : null;
  const assignments = await routeModel.listAssignments(routeId);
  const previousRepIds = [...new Set(assignments.map((row) => Number(row.rep_id)))]
    .filter((id) => id && id !== currentRepId);
  const invoices = await routeModel.outstandingInvoicesForReps(previousRepIds);

  res.render('routes/debt', {
    pageTitle: 'تحصيل مديونية خط السير',
    active: 'routes',
    route,
    currentRepId,
    assignments,
    invoices,
    clientUuid: require('crypto').randomUUID(),
    error: null,
  });
};

/**
 * POST /routes/:id/debt
 * تسجيل تحصيل مكتبي على فواتير مندوب سابق.
 */
exports.debtCollect = async (req, res) => {
  const routeId = Number(req.params.id);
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
    });
    const message = result.replayed
      ? 'التحصيل مسجل بالفعل لنفس الطلب ولم يتكرر'
      : `تم تسجيل التحصيل المكتبي ${result.total} في الخزنة الرئيسية`;
    req.flash('success', message);
  } catch (err) {
    req.flash('error', err.message);
  }
  res.redirect('/routes/' + routeId + '/debt');
};