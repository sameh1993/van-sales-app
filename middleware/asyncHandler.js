/** يمرر أخطاء async handlers إلى Express 4 error middleware. */
module.exports = function asyncHandler(fn) {
  return function wrappedAsyncHandler(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Keep legacy Express 4 route declarations safe while they are migrated to
 * explicit asyncHandler(...) wrappers. Only async request handlers are wrapped.
 */
module.exports.wrapRouter = function wrapRouter(router) {
  for (const layer of router.stack) {
    if (!layer.route) continue;
    for (const routeLayer of layer.route.stack) {
      if (routeLayer.handle.constructor?.name === 'AsyncFunction') {
        routeLayer.handle = module.exports(routeLayer.handle);
      }
    }
  }
  return router;
};

module.exports.wrapController = function wrapController(controller) {
  for (const [name, handler] of Object.entries(controller)) {
    if (typeof handler === 'function' && handler.constructor?.name === 'AsyncFunction') {
      controller[name] = module.exports(handler);
    }
  }
  return controller;
};

module.exports.httpError = function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.isOperational = true;
  return error;
};

module.exports.safeMessage = function safeMessage(error, fallback = 'تعذر تنفيذ الطلب حاليًا') {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  const isInfrastructureError = Boolean(error?.sql || error?.fatal)
    || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(code)
    || !/[\u0600-\u06FF]/.test(message);
  return isInfrastructureError ? fallback : message;
};
