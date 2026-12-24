/** واجهة توافقية قديمة؛ منطق المرتجع ومعاملته موجودان في Model. */
const invoiceReturnModel = require('../models/invoiceReturnModel');
const invoiceModel = require('../models/invoiceModel');
const visitModel = require('../models/visitModel');

/**
 * بيانات نموذج المرتجع لنطاق الصلاحية الممرر (null = all، مصفوفة = own/team).
 * يعيد فقط الفواتير والزيارات المفتوحة داخل نفس النطاق.
 */
async function formData(scope, { invoiceId = null, visitId = null } = {}) {
  const repIds = Array.isArray(scope)
    ? scope.map(Number).filter(Boolean)
    : (scope === null || scope === undefined ? null : [Number(scope)]);

  const visitWhere = { status: 'open' };
  if (repIds !== null) visitWhere.repIds = repIds;
  const [invoices, openVisits] = await Promise.all([
    invoiceModel.listActiveForRep(repIds),
    visitModel.list(visitWhere),
  ]);

  let invoice = null;
  let items = [];
  if (invoiceId) {
    invoice = await invoiceModel.findForReturn(invoiceId, null, false);
    const inScope = repIds === null || (invoice && repIds.includes(Number(invoice.rep_id)));
    if (invoice && inScope && ['active', 'draft'].includes(invoice.status)) {
      items = await invoiceModel.itemsWithReturned(invoice.id);
    } else {
      invoice = null;
    }
  }

  const selectedVisitId = visitId
    ? Number(visitId)
    : (invoice && invoice.visit_id
      && openVisits.some((v) => Number(v.id) === Number(invoice.visit_id))
      ? Number(invoice.visit_id) : null);

  return { invoices, openVisits, invoice, items, selectedVisitId, scopeRepIds: repIds };
}

async function detail(id) {
  const doc = await invoiceReturnModel.findDetail(id);
  if (!doc) return null;
  return { doc, items: await invoiceReturnModel.items(id) };
}

module.exports = {
  create: invoiceReturnModel.createDraft,
  formData,
  detail,
  async updateInVisit(data) {
    return invoiceReturnModel.updateInVisit(data);
  },
};
