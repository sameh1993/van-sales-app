const express = require('express');
const router = express.Router();
const pricingModel = require('../models/pricingModel');
const pricingAdmin = require('../services/pricingAdminService');
const { requireLogin, requireRole } = require('../middleware/auth');

const adminOnly = [requireLogin, requireRole('admin')];

/** القوائم المنسدلة في فورم العرض */
async function loadLookups() {
  const [priceLists, items] = await Promise.all([
    pricingModel.listPriceLists(),
    pricingModel.activeItemsLite(),
  ]);
  return { priceLists, items };
}

// ============================================================
// شرائح الأسعار
// ============================================================

router.get('/price-lists', ...adminOnly, async (req, res) => {
  const rows = await pricingModel.listPriceListsWithCounts();
  res.render('pricing/price_lists', {
    pageTitle: 'شرائح الأسعار',
    active: 'price_lists',
    rows,
  });
});

router.get('/price-lists/new', ...adminOnly, async (req, res) => {
  res.render('pricing/price_list_form', {
    pageTitle: 'إضافة شريحة سعر',
    active: 'price_lists',
    priceList: null,
    items: [],
    prices: {},
  });
});

router.post('/price-lists', ...adminOnly, async (req, res) => {
  const { name, code, is_default } = req.body;

  try {
    const id = await pricingAdmin.createPriceList({ name, code, isDefault: is_default });
    req.flash('success', 'تم إضافة شريحة السعر');
    res.redirect('/price-lists/' + id + '/edit');
  } catch (err) {
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/price-lists/new');
  }
});

router.get('/price-lists/:id/edit', ...adminOnly, async (req, res) => {
  const priceList = await pricingModel.findPriceList(req.params.id);
  if (!priceList) return res.redirect('/price-lists');

  const [items, rows] = await Promise.all([
    pricingModel.activeItemsLite(),
    pricingModel.listItemPrices(req.params.id),
  ]);

  const prices = {};
  for (const row of rows) prices[row.item_id] = String(row.price);

  res.render('pricing/price_list_form', {
    pageTitle: 'تعديل شريحة ' + priceList.name,
    active: 'price_lists',
    priceList,
    items,
    prices,
  });
});

router.post('/price-lists/:id', ...adminOnly, async (req, res) => {
  const { name, code, is_default, is_active } = req.body;

  try {
    await pricingAdmin.updatePriceList(req.params.id, {
      name,
      code,
      isDefault: is_default,
      isActive: is_active,
    });

    req.flash('success', 'تم تحديث شريحة السعر');
  } catch (err) {
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/price-lists/' + req.params.id + '/edit');
});

// حفظ أسعار كل الأصناف في الشريحة
router.post('/price-lists/:id/prices', ...adminOnly, async (req, res) => {
  try {
    await pricingAdmin.savePrices(req.params.id, req.body, req.session.user.id);
    req.flash('success', 'تم حفظ أسعار الشريحة');
  } catch (err) {
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/price-lists/' + req.params.id + '/edit');
});

// ============================================================
// العروض
// ============================================================

router.get('/promotions', ...adminOnly, async (req, res) => {
  const rows = await pricingModel.listPromotions();
  res.render('pricing/promotions', {
    pageTitle: 'العروض',
    active: 'promotions',
    rows,
    today: new Date().toISOString().slice(0, 10),
  });
});

router.get('/promotions/new', ...adminOnly, async (req, res) => {
  const lookups = await loadLookups();
  res.render('pricing/promotion_form', {
    pageTitle: 'إضافة عرض',
    active: 'promotions',
    promotion: null,
    ...lookups,
  });
});

router.post('/promotions', ...adminOnly, async (req, res) => {
  try {
    const id = await pricingAdmin.createPromotion(req.body, req.session.user.id);
    req.flash('success', 'تم إضافة العرض');
    res.redirect('/promotions/' + id + '/edit');
  } catch (err) {
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/promotions/new');
  }
});

router.get('/promotions/:id/edit', ...adminOnly, async (req, res) => {
  const promotion = await pricingModel.findPromotion(req.params.id);
  if (!promotion) return res.redirect('/promotions');

  const lookups = await loadLookups();
  res.render('pricing/promotion_form', {
    pageTitle: 'تعديل عرض ' + promotion.name,
    active: 'promotions',
    promotion,
    ...lookups,
  });
});

router.post('/promotions/:id', ...adminOnly, async (req, res) => {
  try {
    await pricingAdmin.updatePromotion(req.params.id, req.body);
    req.flash('success', 'تم تحديث العرض');
  } catch (err) {
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/promotions/' + req.params.id + '/edit');
});

router.post('/promotions/:id/toggle', ...adminOnly, async (req, res) => {
  await pricingAdmin.togglePromotion(req.params.id);
  req.flash('success', 'تم تغيير حالة العرض');
  res.redirect('/promotions');
});

module.exports = router;
