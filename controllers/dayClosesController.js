/**
 * Controller إقفال يوم المندوب (ملخص + تثبيت فقط).
 * HTTP فقط — كل SQL في models/dayCloseModel.js.
 */
const dayCloseModel = require('../models/dayCloseModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

function fail(res, err) {
  if (err.isOperational) return res.status(err.status || 400).json({ error: err.message, code: err.code });
  if (err.sql || err.fatal || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(String(err.code || ''))) {
    console.error('[api/day-close]', err.code || '', err.message);
    return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  }
  return res.status(400).json({ error: safeMessage(err), code: 'REQUEST_INVALID' });
}

/** المندوب يرى نفسه فقط؛ ومن عنده صلاحية المراجعة يرى حسب نطاقه. */
function resolveRepId(req) {
  const own = Number(req.session.user.repId || 0) || null;
  const requested = Number(req.params.repId || req.query.rep_id || own || 0) || null;
  if (!requested) {
    const err = new Error('بيانات المندوب غير موجودة');
    err.status = 400; err.code = 'REP_REQUIRED'; err.isOperational = true;
    throw err;
  }
  if (own && own !== requested) {
    const err = new Error('ليس لديك صلاحية لعرض إقفال مندوب آخر');
    err.status = 403; err.code = 'FORBIDDEN_SCOPE'; err.isOperational = true;
    throw err;
  }
  const scope = authorizationModel.allowedRepIdsForAny(
    req.authorization,
    ['day_close.create', 'rep_stocktake.review', 'cash_transfer.confirm'],
  );
  if (scope !== null && !scope.includes(requested)) {
    const err = new Error('ليس لديك صلاحية لهذا المندوب');
    err.status = 403; err.code = 'FORBIDDEN_SCOPE'; err.isOperational = true;
    throw err;
  }
  return requested;
}

async function get(req, res) {
  try {
    const repId = resolveRepId(req);
    const date = req.query.date ? dayCloseModel.normalizeDate(req.query.date) : await dayCloseModel.currentDate();
    const dayClose = await dayCloseModel.summary(repId, date);
    if (!dayClose) return res.status(404).json({ error: 'بيانات المندوب غير موجودة', code: 'REP_NOT_FOUND' });
    return res.json({ success: true, day_close: dayClose });
  } catch (err) {
    return fail(res, err);
  }
}

async function close(req, res) {
  try {
    const repId = resolveRepId(req);
    // إقفال اليوم للمندوب نفسه فقط، حتى لو كان الأدمن يملك كل الصلاحيات (1.13.9).
    const ownRepId = Number(req.session.user.repId || 0);
    if (!ownRepId || ownRepId !== repId) {
      return res.status(403).json({ error: 'إقفال اليوم للمندوب نفسه فقط', code: 'FORBIDDEN_SCOPE' });
    }
    const date = req.body && req.body.date
      ? dayCloseModel.normalizeDate(req.body.date)
      : await dayCloseModel.currentDate();
    const today = await dayCloseModel.currentDate();
    if (date !== today) {
      return res.status(400).json({ error: 'يمكن إقفال اليوم الحالي فقط', code: 'INVALID_DATE' });
    }
    const result = await dayCloseModel.close({
      repId,
      date,
      userId: req.session.user.id,
    });
    return res.json({
      success: true,
      duplicated: result.duplicated,
      day_close: result.day_close,
      message: result.duplicated
        ? 'تم إقفال هذا اليوم بالفعل'
        : 'تم إقفال اليوم — لا يمكن إنشاء أو تعديل حركات هذا اليوم',
    });
  } catch (err) {
    return fail(res, err);
  }
}

module.exports = { get, close };
