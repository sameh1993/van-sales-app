const visitModel = require('../models/visitModel');
const collectionModel = require('../models/collectionModel');
const settingsModel = require('../models/settingsModel');
const authorizationModel = require('../models/authorizationModel');
const money = require('../lib/money');
const { safeMessage } = require('../middleware/asyncHandler');
const crypto = require('crypto');

exports.list = async (req, res) => {
  const scope = authorizationModel.allowedRepIdsForAny(req.authorization, ['visit.create', 'visit.schedule']);
  const rows = await visitModel.list({ repIds: scope });
  res.render('visits/list', {
    pageTitle: 'زيارات العملاء', active: 'visits', rows, role: req.session.user.role,
    canSchedule: res.locals.can('visit.schedule'),
  });
};

exports.newSchedule = async (req, res) => {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'visit.schedule');
  const [options, visitModes] = await Promise.all([
    visitModel.scheduleOptions(allowedRepIds), settingsModel.getSetting(null, 'visit_modes'),
  ]);
  res.render('visits/schedule_new', {
    pageTitle: 'جدولة زيارة', active: 'visits', ...options,
    visitModes: visitModes || 'both', clientUuid: crypto.randomUUID(),
  });
};

exports.createSchedule = async (req, res) => {
  try {
    const result = await visitModel.createScheduled({
      repId: req.body.rep_id, customerId: req.body.customer_id, scheduledFor: req.body.scheduled_for,
      notes: req.body.notes, userId: req.session.user.id,
      allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'visit.schedule'),
      clientUuid: req.body.client_uuid,
    });
    req.flash('success', `تمت جدولة الزيارة ${result.visitNo || ''}`);
    res.redirect(`/visits/${result.id}`);
  } catch (err) {
    req.flash('error', safeMessage(err));
    res.redirect('/visits/schedule/new');
  }
};

exports.reschedule = async (req, res) => {
  try {
    await visitModel.reschedule({
      visitId: req.params.id, scheduledFor: req.body.scheduled_for,
      allowedRepIds: authorizationModel.allowedRepIds(req.authorization, 'visit.schedule'),
    });
    req.flash('success', 'تم تعديل موعد الزيارة');
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect(`/visits/${req.params.id}`);
};

exports.start = async (req, res) => {
  try {
    await visitModel.startScheduled({ visitId: req.params.id, repId: req.session.user.repId, userId: req.session.user.id });
    req.flash('success', 'بدأت الزيارة وتم تسجيل تاريخ التنفيذ');
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect(`/visits/${req.params.id}`);
};

exports.createCollection = async (req, res) => {
  const visitUrl = `/visits/${req.params.id || ''}`;
  try {
    const invoiceIds = Array.isArray(req.body.alloc_invoice_id) ? req.body.alloc_invoice_id : [req.body.alloc_invoice_id];
    const amounts = Array.isArray(req.body.alloc_amount) ? req.body.alloc_amount : [req.body.alloc_amount];
    const allocations = [];
    let amount = '0.0000';
    for (let i = 0; i < invoiceIds.length; i++) {
      const invoiceId = Number(invoiceIds[i]);
      const rawAmount = amounts[i];
      if (!invoiceId || rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === '') continue;
      if (money.lt(rawAmount, 0)) throw new Error('مبلغ التحصيل يجب أن يكون أكبر من صفر');
      if (!money.gt(rawAmount, 0)) continue;
      allocations.push({ invoiceId, amount: String(rawAmount).trim() });
      amount = money.add(amount, rawAmount);
    }
    const result = await collectionModel.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      customerId: req.body.customer_id,
      visitId: req.params.id,
      amount,
      allocations,
      notes: req.body.notes,
    });
    req.flash('success', `تم تسجيل التحصيل ${result.receiptNo}`);
  } catch (err) {
    req.flash('error', safeMessage(err));
  }
  res.redirect(visitUrl);
};
