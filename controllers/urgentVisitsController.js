const visitModel = require('../models/visitModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'urgent_visit.assign');
  const reps = await visitModel.urgentAssignmentReps(allowedRepIds);
  const requestedRepId = Number.parseInt(req.query.rep_id, 10);
  const selectedRepId = reps.some((rep) => Number(rep.rep_id) === requestedRepId)
    ? requestedRepId
    : (reps[0] ? Number(reps[0].rep_id) : null);
  const [customers, rows] = await Promise.all([
    selectedRepId ? visitModel.urgentAssignmentCustomers(selectedRepId) : Promise.resolve([]),
    visitModel.urgentManagedList(allowedRepIds),
  ]);

  res.render('urgent_visits/index', {
    pageTitle: 'الزيارات العاجلة',
    active: 'urgent_visits',
    reps,
    customers,
    rows,
    selectedRepId,
  });
}

async function create(req, res) {
  try {
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'urgent_visit.assign');
    const visit = await visitModel.createUrgent({
      repId: req.body.rep_id,
      customerId: req.body.customer_id,
      notes: req.body.notes,
      userId: req.session.user.id,
      allowedRepIds,
    });
    req.flash('success', `تم تكليف المندوب بالزيارة العاجلة ${visit.visitNo}`);
  } catch (error) {
    console.error('[urgent-visits:create]', error.code || '', error.message);
    req.flash('error', safeMessage(error));
  }
  res.redirect('/urgent-visits');
}

module.exports = { index, create };
