/**
 * JSON API لفواتير البيع (تطبيق المندوب /app).
 * HTTP + تحقق فقط — كل المنطق والترحيل في models/invoiceModel.js.
 */
const express = require('express');
const router = express.Router();
const invoiceModel = require('../../models/invoiceModel');
const { can } = require('../../middleware/auth');
const { handleValidation } = require('../../middleware/validation');
const {
  createApiInvoice,
  listApiInvoices,
  invoiceIdParam,
  cancelApiInvoice,
} = require('../../scripts/validators/invoiceValidator');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function fail(res, err) {
  console.error('[api/invoices]', err.code || '', err.message);
  if (err.isOperational) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.sql || err.fatal || /^(ER_|PROTOCOL_|ECONN|ETIMEDOUT)/i.test(String(err.code || ''))) {
    return res.status(500).json({ error: 'تعذر تنفيذ العملية، حاول مرة أخرى', code: 'INTERNAL_ERROR' });
  }
  return res.status(400).json({ error: err.message || 'طلب غير صالح', code: 'REQUEST_INVALID' });
}

/**
 * واجهة /api/invoices مخصصة لتطبيق المندوب فقط.
 * الأدوار الإدارية تستخدم شاشات EJS، وليس هذه الواجهة.
 */
function requireRep(req, res, next) {
  if (!req.session.user.repId) {
    return res.status(403).json({ error: 'هذه الواجهة للمندوب فقط', code: 'FORBIDDEN' });
  }
  return next();
}

router.use(can('invoice.view'), requireRep);

// @desc   بيانات شاشة الفاتورة (مخزون المندوب، العملاء، الشرائح، الأسعار، الزيارات المفتوحة)
// @route  GET /api/invoices/meta
// @access private [rep]
router.get(
  '/meta',
  wrap(async (req, res) => {
    const user = req.session.user;
    if (!user.repId) {
      return res.status(500).json({ error: 'بيانات المندوب غير موجودة' });
    }

    const data = await invoiceModel.formData(user.repId);
    if (!data) {
      return res.status(500).json({ error: 'بيانات المندوب غير موجودة' });
    }
    if (!data.rep.warehouse_id || !data.rep.treasury_id) {
      return res.status(500).json({ error: 'مخزن أو خزنة المندوب غير مهيّأة' });
    }

    return res.json({
      user: {
        repId: Number(user.repId),
        warehouseId: Number(data.rep.warehouse_id),
        treasuryId: Number(data.rep.treasury_id),
      },
      custody: data.custody.map((c) => ({
        item_id: Number(c.item_id),
        qty: String(c.qty),
        name: c.name,
        unit: c.unit,
        sale_price: String(c.sale_price),
      })),
      customers: data.customers.map((c) => ({
        id: Number(c.id),
        name: c.name,
        price_list_id: c.price_list_id ? Number(c.price_list_id) : null,
        credit_limit:
          c.credit_limit !== null && c.credit_limit !== undefined
            ? String(c.credit_limit)
            : null,
        balance: String(c.balance ?? '0.0000'),
      })),
      priceLists: data.priceLists.map((p) => ({
        id: Number(p.id),
        name: p.name,
        code: p.code,
        is_default: Number(p.is_default),
      })),
      prices: data.prices,
      defaultPriceListId: data.defaultPriceListId
        ? Number(data.defaultPriceListId)
        : null,
      openVisits: data.openVisits.map((v) => ({
        id: Number(v.id),
        visit_no: v.visit_no,
        customer_id: Number(v.customer_id),
        customer_name: v.customer_name,
        visit_date: String(v.visit_date).slice(0, 10),
      })),
    });
  }),
);

// @desc   بحث في فواتير المندوب حسب اليوم واسم العميل (افتراضي اليوم)
// @route  GET /api/invoices
// @access private [rep]
router.get(
  '/',
  listApiInvoices,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    const { date, rows } = await invoiceModel.listByDate(
      user.repId,
      req.query.date || null,
      undefined,
      { customer: req.query.customer || '' },
    );

    return res.json({
      date,
      customer: String(req.query.customer || '').trim(),
      rows: rows.map((r) => ({
        id: Number(r.id),
        invoice_no: r.invoice_no,
        invoice_date: String(r.invoice_date).slice(0, 10),
        customer_name: r.customer_name,
        payment_type: r.payment_type,
        subtotal: String(r.subtotal),
        discount_total: String(r.discount_total),
        tax_total: String(r.tax_total),
        grand_total: String(r.grand_total),
        status: r.status,
      })),
    });
  }),
);

// @desc   معاينة حساب الفاتورة على السيرفر بدون حفظ
// @route  POST /api/invoices/preview
// @access private [rep]
router.post(
  '/preview',
  createApiInvoice,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const items = req.body.items || [];
      const result = await invoiceModel.preview({
        repId: user.repId,
        customerId: req.body.customer_id,
        visitId: req.body.visit_id || null,
        paymentType: req.body.payment_type,
        itemIds: items.map((i) => i.item_id),
        qtys: items.map((i) => i.qty),
        categoryIds: items.map((i) => i.category_id || null),
      });
      return res.json(result);
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   إنشاء فاتورة بيع (كاش/آجل) كمسودة؛ الترحيل المحاسبي عند إقفال الزيارة
// @route  POST /api/invoices
// @access private [rep]
router.post(
  '/',
  can('invoice.create'),
  createApiInvoice,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const items = req.body.items || [];
      const created = await invoiceModel.create({
        repId: user.repId,
        userId: user.id,
        customerId: req.body.customer_id,
        visitId: req.body.visit_id || null,
        paymentType: req.body.payment_type || 'credit',
        itemIds: items.map((i) => i.item_id),
        qtys: items.map((i) => i.qty),
        clientUuid: req.body.client_uuid,
        categoryIds: items.map((i) => i.category_id || null),
      });

      return res.status(201).json({
        invoice: {
          id: Number(created.invoiceId),
          invoice_no: created.invoiceNo,
          payment_type: req.body.payment_type || 'credit',
          subtotal: created.totals.subtotal,
          discount_total: created.totals.discount_total,
          tax_total: created.totals.tax_total,
          grand_total: created.totals.grand_total,
          status: created.status,
          visit_id: created.visitId || null,
        },
      });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   جلب فاتورة للعرض/الإيصال (قراءة فقط — أي حالة)
// @route  GET /api/invoices/:id/receipt
// @access private [rep]
router.get(
  '/:id/receipt',
  invoiceIdParam,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const invoice = await invoiceModel.findReceiptForRep({
        id: req.params.id,
        repId: user.repId,
      });
      return res.json({ invoice });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   جلب بيانات فاتورة مسودة لتعديلها
// @route  GET /api/invoices/:id
// @access private [rep]
router.get(
  '/:id',
  can('invoice.create'),
  invoiceIdParam,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const invoice = await invoiceModel.findDraftForEdit({
        id: req.params.id,
        repId: user.repId,
      });
      return res.json({ invoice });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   تعديل فاتورة مسودة داخل زيارة مفتوحة
// @route  PUT /api/invoices/:id
// @access private [rep]
router.put(
  '/:id',
  can('invoice.create'),
  invoiceIdParam,
  createApiInvoice,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const items = req.body.items || [];
      const updated = await invoiceModel.updateDraft({
        id: req.params.id,
        repId: user.repId,
        userId: user.id,
        customerId: req.body.customer_id,
        visitId: req.body.visit_id || null,
        paymentType: req.body.payment_type || 'credit',
        itemIds: items.map((i) => i.item_id),
        qtys: items.map((i) => i.qty),
      });
      return res.json({
        invoice: {
          id: Number(updated.invoiceId),
          invoice_no: updated.invoiceNo,
          payment_type: req.body.payment_type || 'credit',
          subtotal: updated.totals.subtotal,
          discount_total: updated.totals.discount_total,
          tax_total: updated.totals.tax_total,
          grand_total: updated.totals.grand_total,
          status: updated.status,
          visit_id: updated.visitId || null,
        },
      });
    } catch (err) {
      return fail(res, err);
    }
  }),
);

// @desc   إلغاء (حذف) فاتورة مسودة داخل زيارة مفتوحة
// @route  POST /api/invoices/:id/cancel
// @access private [rep]
router.post(
  '/:id/cancel',
  can('invoice.create'),
  cancelApiInvoice,
  handleValidation(),
  wrap(async (req, res) => {
    const user = req.session.user;
    try {
      const result = await invoiceModel.cancelDraft({
        id: req.params.id,
        repId: user.repId,
        userId: user.id,
        reason: req.body.reason,
      });
      return res.json(result);
    } catch (err) {
      return fail(res, err);
    }
  }),
);


  // @desc   Debug: فحص فواتير عميل مع تفاصيل الزيارة
  // @route  GET /api/invoices/debug/customer/:customerId/invoices
  // @access private [rep]
  router.get(
    '/debug/customer/:customerId/invoices',
    can('invoice.view'),
    wrap(async (req, res) => {
      const user = req.session.user;
      const customerId = Number(req.params.customerId);
      if (!customerId) {
        return res.status(400).json({ error: 'معرف العميل مطلوب' });
      }
      const [rows] = await db().query(
        `SELECT id, invoice_no, invoice_date, grand_total, remaining_amount, payment_status, status, visit_id, payment_type, rep_id
         FROM invoices
         WHERE customer_id = ? AND rep_id = ? AND payment_type = 'credit'
         ORDER BY invoice_date DESC, id DESC`,
        [customerId, user.repId]
      );
      return res.json({ rows });
    }),
  );

module.exports = router;
