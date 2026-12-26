/**
 * JSON API لتطبيق /app (Vue + Quasar).
 * HTTP فقط — كل البيانات من models/ وservices/، وصفر SQL هنا.
 */
const express = require('express');
const router = express.Router();
const { requireApiLogin, can, canAny } = require('../../middleware/auth');
const itemModel = require('../../models/itemModel');
const dashboardController = require('../../controllers/dashboardController');
const { handleValidation } = require('../../middleware/validation');
const { listApiCustomerDebts } = require('../../scripts/validators/invoiceValidator');
const authorizationModel = require('../../models/authorizationModel');
const settingsModel = require('../../models/settingsModel');
const bcrypt = require('bcryptjs');
const csrf = require('../../middleware/csrf');
const userModel = require('../../models/userModel');
const asyncHandler = require('../../middleware/asyncHandler');
const { loginRateLimit } = require('../../middleware/rateLimit');

// تسجيل دخول خاص بتطبيق المبيعات (جلسة وكوكي مستقلين عن الباك أوفيس)
router.post('/auth/login', loginRateLimit(), asyncHandler(async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان', code: 'VALIDATION_ERROR' });
  }

  const user = await userModel.findActiveByUsername(username);
  const match = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!user || !match) {
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة', code: 'INVALID_CREDENTIALS' });
  }

  const rep = await userModel.findRepAssetsByUserId(user.id);
  const authz = await authorizationModel.getUserAuthorization(user.id);
  const permissions = Object.keys(authz.grants);

  await new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
  const csrfToken = csrf.issueCsrfToken(req);
  req.session.user = {
    id: user.id, name: user.name, username: user.username, role: user.role,
    repId: rep ? rep.id : null,
    warehouseId: rep ? rep.warehouse_id : null,
    treasuryId: rep ? rep.treasury_id : null,
    permissions,
  };
  await new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });

  return res.json({
    csrfToken,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      permissions,
      permissionGrants: authorizationModel.listPermissionGrants(authz),
      repId: rep ? rep.id : null,
      warehouseId: rep ? rep.warehouse_id : null,
      treasuryId: rep ? rep.treasury_id : null,
      visitScheduleScopes: (authz.grants['visit.schedule'] || []).map((grant) => grant.scope),
    },
  });
}));

router.get('/csrf', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ csrfToken: req.session.csrfToken });
});

router.get('/offline/config', async (req, res, next) => {
  try { res.json({ enabled: (await settingsModel.getSetting(null, 'offline_mode_enabled') || '0') === '1' }); }
  catch (err) { next(err); }
});

router.use(requireApiLogin);

router.post('/logout', (req, res, next) => {
  const cookieName = req.app.get('sessionCookieName') || 'connect.sid';
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie(cookieName, { path: '/' });
    return res.status(204).end();
  });
});

// بيانات المستخدم الحالي + صلاحيته — نبض التطبيق بعد كل تحميل
router.get('/me', async (req, res, next) => {
  try {
  const user = req.session.user;
  const authorization = await authorizationModel.getUserAuthorization(user.id);
  res.json({
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      permissions: Object.keys(authorization.grants),
      permissionGrants: authorizationModel.listPermissionGrants(authorization),
      repId: user.repId || null,
      warehouseId: user.warehouseId || null,
      treasuryId: user.treasuryId || null,
      visitScheduleScopes: (authorization.grants['visit.schedule'] || []).map((grant) => grant.scope),
    },
  });
  } catch (error) { next(error); }
});

router.get(
  '/home',
  can('car_balance.view'),
  can('treasury.view'),
  can('invoice.view'),
  dashboardController.fieldHome,
);
router.get(
  '/customer-debts',
  can('customer_debt.view'),
  listApiCustomerDebts,
  handleValidation(),
  dashboardController.fieldCustomerDebts,
);

router.use('/forecasts', require('./forecasts'));
router.use('/visits', require('./visits'));
router.use('/treasury', require('./treasury'));
router.use('/invoices', require('./invoices'));
router.use('/urgent-visits', require('./urgentVisits'));
router.use('/settlements', require('./settlements'));
router.use('/day-close', require('./dayCloses'));
router.use('/cash-remittances', require('./cashRemittances'));
router.use('/supervisor', require('./supervisor'));
router.use('/targets', require('./targets'));
router.use('/batches', require('./batches'));
router.use('/routes', require('./routes'));

// ---- تحويل بين المناديب (U5) لنطبيق /app — نفس نموذج الواجهة الإدارية ----
const pool = require('../../config/db');
const repTransferModel = require('../../models/repTransferModel');

router.get('/reps', canAny('rep_transfer.create', 'sales_stats.view', 'target.set'), async (req, res, next) => {
  try {
    res.json({ reps: await repTransferModel.listActiveReps() });
  } catch (err) { next(err); }
});

router.get('/items/active', canAny('sales_stats.view', 'target.set'), async (req, res, next) => {
  try {
    const items = await itemModel.findActive();
    res.json({ items: items.map((item) => ({ id: Number(item.id), name: item.name, sku: item.sku })) });
  } catch (err) { next(err); }
});

router.get('/reps/:repId/stock', can('rep_transfer.create'), async (req, res, next) => {
  try {
    const stock = await repTransferModel.getRepStock(req.params.repId);
    res.json(stock);
  } catch (err) { next(err); }
});

router.get('/rep-transfers', can('rep_transfer.view'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const scope = req.session.user.repId ? { repId: req.session.user.repId } : {};
    const rows = await repTransferModel.list(scope, conn);
    // لا نُرسل الكود السري ولا تجزئته في القائمة
    const transfers = rows.map((r) => ({
      id: r.id,
      transfer_no: r.transfer_no,
      from_rep_id: r.from_rep_id,
      to_rep_id: r.to_rep_id,
      from_rep_name: r.from_rep_name,
      to_rep_name: r.to_rep_name,
      status: r.status,
      notes: r.notes,
      created_at: r.created_at,
      completed_at: r.completed_at,
      cancelled_at: r.cancelled_at,
    }));
    res.json({ transfers });
  } catch (err) { next(err); }
  finally { conn.release(); }
});

router.get('/rep-transfers/:id', can('rep_transfer.view'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) return res.status(404).json({ error: 'التحويل غير موجود' });
    const userRepId = Number(req.session.user.repId || 0);
    if (userRepId && Number(transfer.from_rep_id) !== userRepId && Number(transfer.to_rep_id) !== userRepId) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذا التحويل' });
    }
    const showSecretCode = transfer.status === 'pending' && Number(transfer.from_rep_id) === userRepId;
    const canConfirm = transfer.status === 'pending' && Number(transfer.to_rep_id) === userRepId;
    const canReject = transfer.status === 'pending' && Number(transfer.from_rep_id) === userRepId;
    return res.json({
      transfer,
      canConfirm,
      canCancel: transfer.status === 'pending' && Number(transfer.from_rep_id) === userRepId,
    });
  } catch (err) { next(err); }
  finally { conn.release(); }
});

router.post('/rep-transfers', can('rep_transfer.create'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const userRepId = Number(req.session.user.repId || 0);
    const fromRepId = Number(req.body.fromRepId || userRepId);
    if (userRepId && fromRepId !== userRepId) {
      return res.status(403).json({ error: 'لا يمكنك التحويل من مخزن مندوب آخر' });
    }
    const toRepId = Number(req.body.toRepId);
    const items = (Array.isArray(req.body.items) ? req.body.items : [])
      .map((it) => ({ itemId: Number(it.itemId || it.id), qty: Number(it.qty) }))
      .filter((it) => it.itemId > 0 && it.qty > 0);
    if (!toRepId || !items.length) {
      return res.status(400).json({ error: 'يجب اختيار المندوب المستلم وصنف واحد على الأقل بكمية صحيحة' });
    }
    const result = await repTransferModel.create({
      fromRepId,
      toRepId,
      items,
      userId: req.session.user.id,
      notes: req.body.notes || null,
      clientUuid: req.body.clientUuid || null,
    }, conn);
    return res.status(201).json({ transfer: result });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  } finally { conn.release(); }
});

router.post('/rep-transfers/:id/confirm', can('rep_transfer.confirm'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) return res.status(404).json({ error: 'التحويل غير موجود' });
    if (Number(transfer.to_rep_id) !== Number(req.session.user.repId || 0)) {
      return res.status(403).json({ error: 'هذا التحويل ليس لك' });
    }
    const result = await repTransferModel.confirm({
      transferId: Number(req.params.id),
      userId: req.session.user.id,
    }, conn);
    return res.json({ transfer: result, message: 'تم تأكيد التحويل ونقل الأصناف لمخزنك' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  } finally { conn.release(); }
});

router.post('/rep-transfers/:id/cancel', can('rep_transfer.cancel'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) return res.status(404).json({ error: 'التحويل غير موجود' });
    if (Number(transfer.from_rep_id) !== Number(req.session.user.repId || 0)) {
      return res.status(403).json({ error: 'هذا التحويل ليس لك' });
    }
    const result = await repTransferModel.cancel({
      transferId: Number(req.params.id),
      userId: req.session.user.id,
      reason: req.body.reason || null,
    }, conn);
    return res.json({ transfer: result, message: 'تم إلغاء التحويل' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  } finally { conn.release(); }
});

module.exports = router;
