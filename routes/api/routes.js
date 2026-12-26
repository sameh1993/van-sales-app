/**
 * API خطوط السير وخطوط التوزيع لتطبيق المبيعات (/app).
 * نفس نماذج وصلاحيات الواجهة الإدارية، مع فرض النطاق (all / team / own) داخل النموذج.
 */
const express = require('express');
const router = express.Router();
const { can, canAny } = require('../../middleware/auth');
const asyncHandler = require('../../middleware/asyncHandler');
const authorizationModel = require('../../models/authorizationModel');
const routeModel = require('../../models/routeModel');

function scopedRepIds(req, permission = 'visit.schedule') {
  let code = permission;
  if (permission === 'visit.schedule'
    && !authorizationModel.hasPermission(req.authorization, 'visit.schedule')
    && authorizationModel.hasPermission(req.authorization, 'collection.review')) {
    code = 'collection.review';
  }
  return authorizationModel.allowedRepIds(req.authorization, code);
}

router.get('/', canAny('visit.schedule', 'collection.review'), asyncHandler(async (req, res) => {
  const allowedRepIds = scopedRepIds(req);
  const routes = await routeModel.list({ allowedRepIds });
  res.json({
    routes,
    dayNames: routeModel.DAY_NAMES,
    canManage: authorizationModel.hasPermission(req.authorization, 'visit.schedule'),
  });
}));

router.get('/reps', can('visit.schedule'), asyncHandler(async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  res.json({ reps: await routeModel.listRepOptions(allowedRepIds) });
}));

router.get('/distribution', canAny('visit.schedule', 'collection.review'), asyncHandler(async (req, res) => {
  const allowedRepIds = scopedRepIds(req);
  const routes = await routeModel.list({ allowedRepIds });
  const routeId = Number(req.query.route_id) || (routes[0] && Number(routes[0].id)) || null;
  const rows = routeId
    ? await routeModel.listDistributionRoutes({ routeId, allowedRepIds })
    : [];
  res.json({
    routes,
    rows,
    selectedRouteId: routeId,
    dayNames: routeModel.DAY_NAMES,
    canManage: authorizationModel.hasPermission(req.authorization, 'visit.schedule'),
  });
}));

router.get('/distribution/customers', can('visit.schedule'), asyncHandler(async (req, res) => {
  const routeId = Number(req.query.route_id);
  if (!routeId) return res.status(400).json({ error: 'اختر خط السير أولًا' });
  const customers = await routeModel.customerOptions(routeId);
  res.json({ customers });
}));

router.get('/distribution/:id/customers', canAny('visit.schedule', 'collection.review'), asyncHandler(async (req, res) => {
  const allowedRepIds = scopedRepIds(req);
  const item = await routeModel.getDistributionRoute(Number(req.params.id));
  if (!item) return res.status(404).json({ error: 'خط التوزيع غير موجود' });
  if (Array.isArray(allowedRepIds) && (!item.rep_id || !allowedRepIds.includes(Number(item.rep_id)))) {
    return res.status(403).json({ error: 'ليس لديك صلاحية على هذا الخط' });
  }
  const customers = await routeModel.listDistributionRouteCustomers(item.id);
  return res.json({ customers });
}));

router.post('/', can('visit.schedule'), asyncHandler(async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  try {
    const id = await routeModel.create({
      name: req.body.name,
      code: req.body.code,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    return res.status(201).json({ id, message: 'تم إنشاء خط السير بنجاح' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}));

router.put('/:id', can('visit.schedule'), asyncHandler(async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  try {
    await routeModel.update({
      id: Number(req.params.id),
      name: req.body.name,
      code: req.body.code,
      repId: req.body.rep_id || null,
      actorId: req.session.user.id,
      allowedRepIds,
    });
    return res.json({ message: 'تم تحديث خط السير بنجاح' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}));

router.post('/distribution', can('visit.schedule'), asyncHandler(async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  try {
    const id = await routeModel.saveDistributionRoute({
      routeId: req.body.route_id,
      name: req.body.name,
      weekday: req.body.weekday,
      customerIds: [].concat(req.body.customer_ids || []),
      createdBy: req.session.user.id,
      allowedRepIds,
    });
    return res.status(201).json({ id, message: 'تم إنشاء خط التوزيع بنجاح' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}));

router.put('/distribution/:id', can('visit.schedule'), asyncHandler(async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  try {
    const id = await routeModel.saveDistributionRoute({
      id: Number(req.params.id),
      routeId: req.body.route_id,
      name: req.body.name,
      weekday: req.body.weekday,
      customerIds: [].concat(req.body.customer_ids || []),
      createdBy: req.session.user.id,
      allowedRepIds,
    });
    return res.json({ id, message: 'تم تحديث خط التوزيع بنجاح' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}));

module.exports = router;
