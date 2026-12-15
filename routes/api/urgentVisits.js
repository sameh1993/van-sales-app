/** واجهة تنفيذ الزيارات العاجلة للمندوب — نطاقها من الموديل والصلاحية. */
const express = require('express');
const router = express.Router();
const visitModel = require('../../models/visitModel');
const { can } = require('../../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requireRep(req, res, next) {
  if (!req.session.user.repId) {
    return res.status(403).json({ error: 'تنفيذ الزيارة العاجلة متاح للمندوب المكلف فقط', code: 'FORBIDDEN' });
  }
  return next();
}

router.use(can('visit.create'), requireRep);

router.get('/', wrap(async (req, res) => {
  const rows = await visitModel.urgentForRep(req.session.user.repId);
  res.json({ rows: rows.map((row) => ({
    id: Number(row.id),
    visit_no: row.visit_no,
    visit_date: String(row.visit_date).slice(0, 10),
    customer_id: Number(row.customer_id),
    customer_name: row.customer_name,
    notes: row.notes,
    status: row.status,
  })) });
}));

router.post('/:id/complete', wrap(async (req, res) => {
  try {
    const result = await visitModel.completeUrgent({
      visitId: req.params.id,
      repId: req.session.user.repId,
      userId: req.session.user.id,
    });
    return res.json(result);
  } catch (error) {
    if (/مخصصة لمندوب آخر/.test(error.message)) {
      return res.status(403).json({ error: error.message, code: 'FORBIDDEN' });
    }
    if (/الزيارة العاجلة غير موجودة|تم تنفيذها أو إلغاؤها بالفعل/.test(error.message)) {
      return res.status(400).json({ error: error.message, code: 'REQUEST_INVALID' });
    }
    return next(error);
  }
}));

module.exports = router;
