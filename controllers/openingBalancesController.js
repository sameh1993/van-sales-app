/**
 * Controller الأرصدة الافتتاحية.
 */
const openingBalanceModel = require('../models/openingBalanceModel');
const { safeMessage } = require('../middleware/asyncHandler');

function toArray(v) {
  if (Array.isArray(v)) return v;
  if (v === undefined || v === null) return [];
  return [v];
}

function collectLines(body) {
  const accountIds = toArray(body.account_id);
  const partyTypes = toArray(body.party_type);
  const partyIds = toArray(body.party_id);
  const debits = toArray(body.debit);
  const credits = toArray(body.credit);
  const notes = toArray(body.line_note);
  const len = Math.max(accountIds.length, partyTypes.length, partyIds.length, debits.length, credits.length, notes.length);
  const lines = [];
  for (let i = 0; i < len; i++) {
    const accountId = accountIds[i];
    const debit = debits[i];
    const credit = credits[i];
    const partyType = partyTypes[i];
    const partyId = partyIds[i];
    const lineNote = notes[i];
    if (!accountId && !debit && !credit && !partyType && !partyId && !lineNote) continue;
    lines.push({ account_id: accountId, party_type: partyType, party_id: partyId, debit, credit, line_note: lineNote });
  }
  return lines;
}

async function index(req, res) {
  const rows = await openingBalanceModel.list();
  const hasPosted = rows.some((r) => r.status === 'posted');
  res.render('opening_balances/list', {
    pageTitle: 'الأرصدة الافتتاحية',
    active: 'opening_balances',
    rows,
    hasPosted,
  });
}

async function newForm(req, res) {
  const [formData, hasPostedBatch, hasPostedJournals] = await Promise.all([
    openingBalanceModel.getFormData(),
    openingBalanceModel.hasPostedOpeningBatch(),
    openingBalanceModel.hasPostedJournalEntries(),
  ]);
  res.render('opening_balances/new', {
    pageTitle: 'إدخال أرصدة افتتاحية',
    active: 'opening_balances',
    formData,
    blocked: hasPostedBatch || hasPostedJournals,
    blockedReason: hasPostedBatch
      ? 'تم ترحيل أرصدة افتتاحية من قبل.'
      : (hasPostedJournals ? 'لا يمكن إضافة أرصدة افتتاحية بعد وجود قيود مرحّلة.' : null),
    old: {},
  });
}

async function create(req, res) {
  try {
    const lines = collectLines(req.body);
    const result = await openingBalanceModel.createDraft({
      openingDate: req.body.opening_date,
      notes: req.body.notes,
      lines,
      userId: req.session.user.id,
    });
    req.flash('success', `تم حفظ دفعة الأرصدة الافتتاحية ${result.batch_no} كمسودة.`);
    return res.redirect(`/opening-balances/${result.id}`);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    return res.redirect('/opening-balances/new');
  }
}

async function show(req, res) {
  const batch = await openingBalanceModel.findById(req.params.id);
  if (!batch) {
    req.flash('error', 'دفعة الأرصدة الافتتاحية غير موجودة');
    return res.redirect('/opening-balances');
  }
  const lines = await openingBalanceModel.findLines(req.params.id);
  res.render('opening_balances/show', {
    pageTitle: `أرصدة افتتاحية ${batch.batch_no}`,
    active: 'opening_balances',
    batch,
    lines,
  });
}

async function post(req, res) {
  try {
    const result = await openingBalanceModel.postBatch(req.params.id, req.session.user.id);
    if (result.alreadyPosted) req.flash('success', 'تم ترحيل هذه الدفعة من قبل.');
    else req.flash('success', 'تم اعتماد وترحيل الأرصدة الافتتاحية بنجاح.');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  return res.redirect(`/opening-balances/${req.params.id}`);
}

module.exports = { index, newForm, create, show, post };
