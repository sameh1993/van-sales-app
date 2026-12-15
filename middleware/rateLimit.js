const asyncHandler = require('./asyncHandler');
const { httpError } = asyncHandler;
const loginAttemptModel = require('../models/loginAttemptModel');

function loginRateLimit({ windowMs = 15 * 60 * 1000, max = 10 } = {}) {
  return asyncHandler(async (req, res, next) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const attempt = await loginAttemptModel.record(req.ip, username, windowMs);
    if (attempt.count > max) {
      res.setHeader('Retry-After', attempt.retryAfter);
      return next(httpError(429, 'LOGIN_RATE_LIMITED', 'محاولات دخول كثيرة، حاول لاحقًا'));
    }
    next();
  });
}

module.exports = { loginRateLimit };
