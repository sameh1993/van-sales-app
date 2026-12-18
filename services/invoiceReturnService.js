/** واجهة توافقية قديمة؛ منطق المرتجع ومعاملته موجودان في Model. */
const invoiceReturnModel = require('../models/invoiceReturnModel');
const invoiceModel = require('../models/invoiceModel');
const visitModel = require('../models/visitModel');

async function formData(repId, { invoiceId = null, visitId = null } = {}) {
  const [invoices, openVisits] = await Promise.all([
    invoiceModel.listActiveForRep(repId),
    visitModel.list({ repId, status: 'open' }),
  ]);
  let invoice = null;
  let items = [];
  if (invoiceId) {
    invoice = await invoiceModel.findForReturn(invoiceId, null, false);
    if (invoice && Number(invoice.rep_id) === Number(repId)
      && ['active', 'draft'].includes(invoice.status)) {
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
  return { invoices, openVisits, invoice, items, selectedVisitId };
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
