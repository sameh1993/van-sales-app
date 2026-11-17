const express = require('express');
const repo = require('../models/genericRepository');
const genericCrudService = require('../services/genericCrudService');
const lookup = require('../models/lookupModel');
const { requireLogin, requireRole } = require('../middleware/auth');

/**
 * Factory لشاشات CRUD بسيطة.
 * الطبقة دي مسؤولة عن HTTP بس — كل SQL في models/genericRepository.js
 */
function genericCrud(opts) {
  const router = express.Router();
  const { table, routeBase, title, singular, fields, roles, orderBy, rowActions } = opts;
  const roleGuard = roles ? requireRole(...roles) : requireLogin;
  const fieldNames = fields.map((f) => f.name);

  // تحميل خيارات القوائم اللي جاية من الـ lookups
  async function hydrateFields() {
    return Promise.all(
      fields.map(async (f) => {
        if (!f.lookup) return f;
        return { ...f, options: await lookup.options(f.lookup) };
      })
    );
  }

  /** بيجمع قيم الفورم حسب ترتيب الأعمدة */
  function bodyValues(req) {
    const data = {};
    fieldNames.forEach((name) => {
      data[name] = req.body[name] ?? null;
    });
    return data;
  }

  router.get('/', requireLogin, roleGuard, async (req, res) => {
    const rows = await repo.list(table, { orderBy });
    const resolvedFields = await hydrateFields();
    res.render('generic/list', {
      pageTitle: title,
      active: routeBase.replace('/', ''),
      rows,
      fields: resolvedFields,
      routeBase,
      singular,
      rowActions: rowActions || [],
    });
  });

  router.get('/new', requireLogin, roleGuard, async (req, res) => {
    const resolvedFields = await hydrateFields();
    res.render('generic/form', {
      pageTitle: 'إضافة ' + singular,
      active: routeBase.replace('/', ''),
      item: null,
      fields: resolvedFields,
      routeBase,
      singular,
    });
  });

  router.post('/', requireLogin, roleGuard, async (req, res) => {
    await genericCrudService.create({ table, data: bodyValues(req) });
    req.flash('success', 'تم الحفظ بنجاح');
    res.redirect(routeBase);
  });

  router.get('/:id/edit', requireLogin, roleGuard, async (req, res) => {
    const item = await repo.findById(table, req.params.id);
    if (!item) return res.redirect(routeBase);

    const resolvedFields = await hydrateFields();
    res.render('generic/form', {
      pageTitle: 'تعديل ' + singular,
      active: routeBase.replace('/', ''),
      item,
      fields: resolvedFields,
      routeBase,
      singular,
    });
  });

  router.put('/:id', requireLogin, roleGuard, async (req, res) => {
    await genericCrudService.update({ table, id: req.params.id, data: bodyValues(req) });
    req.flash('success', 'تم التحديث بنجاح');
    res.redirect(routeBase);
  });

  router.delete('/:id', requireLogin, roleGuard, async (req, res) => {
    try {
      await genericCrudService.remove({ table, id: req.params.id });
      req.flash('success', 'تم الحذف بنجاح');
    } catch (err) {
      req.flash('error', 'لا يمكن حذف هذا السجل لوجود بيانات مرتبطة به');
    }
    res.redirect(routeBase);
  });

  return router;
}

module.exports = genericCrud;
