const visitModel = require('../models/visitModel');
const invoiceModel = require('../models/invoiceModel');
const authorizationModel = require('../models/authorizationModel');
const collectionModel = require('../models/collectionModel');
const invoiceReturnModel = require('../models/invoiceReturnModel');
const settingsModel = require('../models/settingsModel');

function error(res, err) {
  if (err.isOperational) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.sql || err.fatal || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(String(err.code || ''))) {
    console.error('[api/visits]', err.code || '', err.message);
    return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  }
  const message = err.message || '';
  if (/خارج نطاق|ليس لديك صلاحية|ليس لك|لا تتبع هذا/.test(message)) {
    return res.status(403).json({ error: message, code: 'FORBIDDEN' });
  }
  if (/الفاتورة غير موجودة|الفاتورة الأصلية غير موجودة|الزيارة غير موجودة|المرتجع غير موجود/.test(message)) {
    return res.status(404).json({ error: message, code: 'NOT_FOUND' });
  }
  return res.status(400).json({ error: message || 'تعذر تنفيذ العملية', code: 'REQUEST_INVALID' });
}

exports.list = async (req, res) => {
  const repIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
  const { rows } = { rows: await visitModel.list({ repIds, ...req.query, limit: 100 }) };
  res.json({ rows });
};

exports.options = async (req, res) => {
  const scopePermission = authorizationModel.hasPermission(req.authorization, 'visit.schedule')
    ? 'visit.schedule' : 'visit.create';
  const [options, visitModes, geofence] = await Promise.all([
    visitModel.scheduleOptions(authorizationModel.allowedRepIds(req.authorization, scopePermission)),
    settingsModel.getSetting(null, 'visit_modes'),
    visitModel.geofencePolicy(null),
  ]);
  res.json({
    visitModes: visitModes || 'both',
    geofence,
    reps: options.reps.map((r) => ({ id: Number(r.rep_id), name: r.rep_name })),
    customers: options.customers.map((c) => ({
      id: Number(c.id),
      name: c.name,
      default_rep_id: c.default_rep_id ? Number(c.default_rep_id) : null,
      route_id: c.route_id ? Number(c.route_id) : null,
      has_location: !!Number(c.has_location),
    })),
  });
};

exports.createUnscheduled = async (req, res) => {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return res.status(403).json({ error: 'تسجيل الزيارة غير المجدولة متاح للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const result = await visitModel.create({
      repId, userId: req.session.user.id, customerId: req.body.customer_id,
      notes: req.body.notes, clientUuid: req.body.client_uuid,
      location: { latitude: req.body.latitude, longitude: req.body.longitude, accuracy: req.body.accuracy },
      requireLocation: true,
    });
    res.status(result.created === false ? 200 : 201).json(result);
  } catch (err) { error(res, err); }
};

exports.schedule = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
    const result = await visitModel.createScheduled({
      repId: req.body.rep_id, customerId: req.body.customer_id, scheduledFor: req.body.scheduled_for,
      notes: req.body.notes, userId: req.session.user.id, allowedRepIds, clientUuid: req.body.client_uuid,
    });
    res.status(result.replay ? 200 : 201).json(result);
  } catch (err) { error(res, err); }
};

exports.reschedule = async (req, res) => {
  try {
    const result = await visitModel.reschedule({
      visitId: req.params.id, scheduledFor: req.body.scheduled_for,
      allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'visit.schedule'),
    });
    res.json(result);
  } catch (err) { error(res, err); }
};

exports.detail = async (req, res) => {
  const data = await visitModel.detail(req.params.id);
  const allowed = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
  if (!data || (allowed !== null && !allowed.includes(Number(data.visit.rep_id)))) {
    return res.status(404).json({ error: 'الزيارة غير موجودة', code: 'NOT_FOUND' });
  }
  res.json(data);
};

exports.start = async (req, res) => {
  try {
    res.json(await visitModel.startScheduled({
      visitId: req.params.id, repId: req.session.user.repId, userId: req.session.user.id,
      location: { latitude: req.body.latitude, longitude: req.body.longitude, accuracy: req.body.accuracy },
      requireLocation: true,
    }));
  } catch (err) { error(res, err); }
};

exports.close = async (req, res) => {
  try {
    const result = await visitModel.close({
      visitId: req.params.id, repId: req.session.user.repId, userId: req.session.user.id,
      allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'visit.create'),
    });
    res.json(result);
  } catch (err) { error(res, err); }
};

exports.cancel = async (req, res) => {
  try {
    await visitModel.cancel({
      visitId: req.params.id, repId: req.session.user.repId,
      allowedRepIds: authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']),
    });
    res.json({ id: Number(req.params.id), status: 'cancelled' });
  } catch (err) { error(res, err); }
};

exports.createCollection = async (req, res) => {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return res.status(403).json({ error: 'تسجيل التحصيل متاح للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const result = await collectionModel.create({
      repId, userId: req.session.user.id, customerId: req.body.customer_id,
      visitId: req.params.id, amount: req.body.amount,
      allocations: req.body.allocations.map((line) => ({ invoiceId: line.invoice_id, amount: line.amount })),
      notes: req.body.notes, clientUuid: req.body.client_uuid,
    });
    res.status(result.status === 'draft' ? 201 : 200).json(result);
  } catch (err) { error(res, err); }
};

exports.createReturn = async (req, res) => {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return res.status(403).json({ error: 'تسجيل المرتجع متاح للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const result = await invoiceReturnModel.createDraft({
      repId, userId: req.session.user.id, invoiceId: req.body.invoice_id,
      visitId: Number(req.params.id),
      itemIds: items.map((line) => line.invoice_item_id),
      qtys: items.map((line) => line.qty), notes: req.body.notes,
      clientUuid: req.body.client_uuid,
    });
    const payload = {
      returnId: result.returnId, returnNo: result.returnNo,
      grandTotal: result.grandTotal, status: result.status,
    };
    res.status(result.replay ? 200 : 201).json(payload);
  } catch (err) { error(res, err); }
};

// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)
exports.modifyInvoiceLine = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
    const result = await invoiceModel.modifyInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      qty: req.body.qty,
      discount: req.body.discount,
      repId: req.session.user.repId,
      userId: req.session.user.id,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    error(res, err);
  }
};

// 1.12.3/2.2: إلغاء سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)
exports.cancelInvoiceLine = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
    const result = await invoiceModel.cancelInvoiceLine({
      invoiceId: Number(req.body.invoice_id),
      lineId: Number(req.params.lineId),
      repId: req.session.user.repId,
      userId: req.session.user.id,
      reason: req.body.reason,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    error(res, err);
  }
};


// 1.12.3/2.2: تعديل سطر المرتجع داخل زيارة ouverte (فواتير المسودة فقط)
exports.modifyReturnLine = async (req, res) => {
  try {
    const allowedRepIds = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create','visit.schedule']);
    const result = await invoiceReturnModel.modifyReturnLine({
      returnId: Number(req.params.returnId),
      lineId: Number(req.params.lineId),
      newQty: Number(req.body.newQty),
      repId: req.session.user.repId,
      userId: req.session.user.id,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    error(res, err);
  }
};

exports.updateCollection = async (req, res) => {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return res.status(403).json({ error: 'تعديل التحصيل متاح للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const result = await collectionModel.updateInVisit({
      visitId: Number(req.params.id),
      collectionId: Number(req.params.collectionId),
      repId,
      userId: req.session.user.id,
      amount: req.body.amount,
      allocations: req.body.allocations.map((line) => ({ invoiceId: line.invoice_id, amount: line.amount })),
      notes: req.body.notes,
    });
    res.json(result);
  } catch (err) { error(res, err); }
};

exports.updateReturn = async (req, res) => {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return res.status(403).json({ error: 'تعديل المرتجع متاح للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const result = await invoiceReturnModel.updateInVisit({
      visitId: Number(req.params.id),
      returnId: Number(req.params.returnId),
      repId,
      userId: req.session.user.id,
      itemIds: items.map((line) => line.invoice_item_id),
      qtys: items.map((line) => line.qty),
      notes: req.body.notes,
    });
    res.json({
      returnId: result.returnId, returnNo: result.returnNo,
      grandTotal: result.grandTotal, status: result.status,
    });
  } catch (err) { error(res, err); }
};
