const supervisorModel = require('../models/supervisorModel');
const authorizationModel = require('../models/authorizationModel');

function scope(req, code = 'rep_daily_followup.view') {
  return authorizationModel.allowedRepIds(req.authorization, code);
}

function dateRange(req) {
  const today = new Date().toISOString().slice(0, 10);
  return { from: req.query.from || today.slice(0, 8) + '01', to: req.query.to || today };
}

async function apiFollowup(req, res) {
  res.json({ rows: await supervisorModel.dailyFollowup({ repIds: scope(req), date: req.query.date }) });
}

async function apiStats(req, res) {
  const range = dateRange(req);
  res.json({ rows: await supervisorModel.salesStats({ repIds: scope(req, 'sales_stats.view'), ...range }) });
}

async function apiRepStatement(req, res) {
  const repId = Number(req.params.repId);
  const allowed = scope(req, 'rep_statement.view');
  if (allowed !== null && !allowed.includes(repId)) return res.status(403).json({ error: 'خارج نطاق الفريق', code: 'FORBIDDEN_SCOPE' });
  const range = dateRange(req);
  res.json({ statement: await supervisorModel.repStatement({ repId, ...range }) });
}

async function apiCustomerStatement(req, res) {
  const repIds = scope(req, 'customer_statement.view');
  const customers = await supervisorModel.customerIds({ repIds });
  if (!customers.some((customer) => Number(customer.id) === Number(req.params.customerId))) {
    return res.status(403).json({ error: 'العميل خارج نطاق الفريق', code: 'FORBIDDEN_SCOPE' });
  }
  res.json({ rows: await supervisorModel.customerStatement({ customerId: req.params.customerId, repIds }) });
}

async function page(req, res) {
  const rows = await supervisorModel.dailyFollowup({ repIds: scope(req), date: req.query.date });
  res.render('supervisor/followup', { pageTitle: 'متابعة الفريق', active: 'supervisor', rows });
}

module.exports = { apiFollowup, apiStats, apiRepStatement, apiCustomerStatement, page };
