const crypto = require('crypto');
const { httpError } = require('./asyncHandler');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function tokenFor(req) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

const PUBLIC_API_POST_PATHS = new Set(['/api/auth/login']);

function csrf(req, res, next) {
  const shouldIssueToken = req.session.user || req.path === '/login' || req.path === '/api/csrf';
  const token = req.session.csrfToken || (shouldIssueToken ? tokenFor(req) : null);
  res.locals.csrfToken = token;
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.path.startsWith('/api/') && !req.session.user && !PUBLIC_API_POST_PATHS.has(req.path)) {
    return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد', code: 'AUTH_REQUIRED' });
  }

  const expected = token || tokenFor(req);

  const supplied = req.body?._csrf || req.get('x-csrf-token');
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(String(supplied || ''));
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return next(httpError(403, 'CSRF_INVALID', 'انتهت صلاحية الحماية، حدّث الصفحة وحاول مرة أخرى'));
  }
  return next();
}

module.exports = csrf;
