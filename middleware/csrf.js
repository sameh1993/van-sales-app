const crypto = require('crypto');
const { httpError } = require('./asyncHandler');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function tokenFor(req) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

/** إصدار توكن جديد بعد تجديد الجلسة (تسجيل الدخول) لمنع إعادة استخدام التوكن القديم. */
function issueCsrfToken(req) {
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

// نقطتا تسجيل الدخول عامتان وتُجدَّد الجلسة فور نجاحهما، لذا لا يُشترط توكن CSRF قبلهما
const PUBLIC_LOGIN_PATHS = new Set(['/api/auth/login', '/login']);

function csrf(req, res, next) {
  const shouldIssueToken = req.session.user || req.path === '/login' || req.path === '/api/csrf';
  const token = req.session.csrfToken || (shouldIssueToken ? tokenFor(req) : null);
  res.locals.csrfToken = token;
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.path.startsWith('/api/') && !req.session.user && !PUBLIC_LOGIN_PATHS.has(req.path)) {
    return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد', code: 'AUTH_REQUIRED' });
  }
  if (PUBLIC_LOGIN_PATHS.has(req.path) && !req.session.user) return next();

  const expected = token || tokenFor(req);

  const supplied = req.body?._csrf || req.get('x-csrf-token');
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(String(supplied || ''));
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return next(httpError(403, 'CSRF_INVALID', 'انتهت صلاحية الحماية، حدّث الصفحة وحاول مرة أخرى'));
  }
  return next();
}

csrf.issueCsrfToken = issueCsrfToken;
module.exports = csrf;
