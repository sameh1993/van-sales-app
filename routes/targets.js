const express = require('express');
const router = express.Router();
const targetModel = require('../models/targetModel');
const authorizationModel = require('../models/authorizationModel');
const { requireLogin, can } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');

router.get('/', requireLogin, can('target.set'), asyncHandler(async (req, res) => {
  const rows = await targetModel.list({ month: req.query.month || null });
  res.json({ data: rows });
}));

router.post('/', requireLogin, can('target.set'), asyncHandler(async (req, res) => {
  try {
    await targetModel.upsert({ repId: Number(req.body.rep_id), month: req.body.month, type: req.body.type, itemId: req.body.item_id || null, value: req.body.value, userId: req.session.user.id });
    res.json({ success: true });
  } catch (err) {
    if (err.isOperational) return res.status(err.status).json({ error: err.message, code: err.code });
    if (err.sql || err.fatal || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(String(err.code || ''))) {
      return res.status(500).json({ error: 'تعذر تنفيذ الطلب حاليًا', code: 'INTERNAL_ERROR' });
    }
    res.status(400).json({ error: err.message, code: 'REQUEST_INVALID' });
  }
}));

router.get('/my-achievement', requireLogin, can('sales_stats.view'), asyncHandler(async (req, res) => {
  const repIds = authorizationModel.allowedRepIds(req.authorization, 'sales_stats.view');
  const repId = req.query.rep_id ? Number(req.query.rep_id) : req.session.user.repId;
  if (repIds !== null && !repIds.includes(repId)) return res.status(403).json({ error: 'ليس لديك نطاق على هذا المندوب', code: 'FORBIDDEN' });
  res.json({ data: await targetModel.achievement(repId, req.query.month, null) });
}));

router.get('/team-achievement', requireLogin, can('sales_stats.view'), asyncHandler(async (req, res) => {
  const repIds = authorizationModel.allowedRepIds(req.authorization, 'sales_stats.view');
  const requested = req.query.rep_id ? Number(req.query.rep_id) : null;
  if (Array.isArray(repIds) && requested && !repIds.includes(requested)) {
    return res.status(403).json({ error: 'ليس لديك نطاق على هذا المندوب', code: 'FORBIDDEN' });
  }
  const ids = requested ? [requested] : (repIds === null ? null : repIds);
  if (ids === null) return res.status(400).json({ error: 'يلزم تحديد المندوب لهذا النطاق', code: 'REQUEST_INVALID' });
  res.json({ data: await targetModel.achievements(ids, req.query.month, null) });
}));

module.exports = router;
