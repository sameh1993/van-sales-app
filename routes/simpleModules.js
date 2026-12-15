const express = require('express');
const genericCrud = require('./genericCrud');
const warehouseModel = require('../models/warehouseModel');
const { requireLogin, can } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const warehousesRouter = express.Router();
const itemsRouter = express.Router();
const customersRouter = express.Router();
const suppliersRouter = express.Router();

warehousesRouter.get('/:id/items', requireLogin, can('warehouse.view'), asyncHandler(async (req, res) => {
  const warehouse = await warehouseModel.findById(req.params.id);
  if (!warehouse) {
    req.flash('error', 'المخزن غير موجود');
    return res.redirect('/warehouses');
  }

  const items = await warehouseModel.stockItems(req.params.id);
  res.render('warehouses/items', {
    pageTitle: `أصناف ${warehouse.name}`,
    active: 'warehouses',
    warehouse,
    items
  });
}));

warehousesRouter.use('/', genericCrud({
  table: 'warehouses', routeBase: '/warehouses', title: 'المخازن', singular: 'مخزن',
  permission: 'warehouse.manage', orderBy: 'id', rowActions: ['items'],
  fields: [
    { name: 'name', label: 'اسم المخزن', type: 'text', required: true },
    { name: 'code', label: 'الكود', type: 'text', required: true },
    { name: 'type', label: 'النوع', type: 'select', options: [{value:'main',label:'رئيسي'},{value:'branch',label:'فرع'}] },
    { name: 'address', label: 'العنوان', type: 'text' }
  ]
}));

itemsRouter.use('/', genericCrud({
  table: 'items', routeBase: '/items', title: 'الأصناف', singular: 'صنف',
  permission: 'warehouse.manage', orderBy: 'name',
  fields: [
    { name: 'sku', label: 'الكود (SKU)', type: 'text', required: true },
    { name: 'name', label: 'اسم الصنف', type: 'text', required: true },
    { name: 'unit', label: 'وحدة الأساس للبيع والجرد', type: 'text', default: 'قطعة', required: true },
    { name: 'package_unit', label: 'وحدة الشراء (اختياري)', type: 'text' },
    { name: 'units_per_package', label: 'وحدات الأساس داخل العبوة', type: 'number', step: '0.0001', numeric: true, default: 1, required: true },
    { name: 'purchase_price', label: 'سعر الشراء', type: 'number', step: '0.01', numeric: true, required: true },
    { name: 'sale_price', label: 'سعر البيع', type: 'number', step: '0.01', numeric: true, required: true }
  ]
}));

customersRouter.use('/', genericCrud({
  table: 'customers', routeBase: '/customers', title: 'العملاء', singular: 'عميل',
  permission: 'customer.manage', orderBy: 'name',
  fields: [
    { name: 'name', label: 'اسم العميل', type: 'text', required: true },
    { name: 'phone', label: 'الموبايل', type: 'text' },
    { name: 'address', label: 'العنوان', type: 'text' },
    { name: 'latitude', label: 'خط العرض (اختياري)', type: 'number', step: '0.0000001', showInList: false, helper: 'يُستخدم لإثبات وجود المندوب عند العميل. اتركه فارغًا لو مش عايز تفرض الموقع على الزيارة.' },
    { name: 'longitude', label: 'خط الطول (اختياري)', type: 'number', step: '0.0000001', showInList: false, helper: 'مثال: 30.044420 و 31.235712 من خرائط جوجل على الموبايل.' },
    { name: 'credit_limit', label: 'حد الائتمان', type: 'number', step: '0.01', numeric: true },
    { name: 'route_id', label: 'خط السير', type: 'select', lookup: 'activeRoutes' },
    { name: 'default_rep_id', label: 'المندوب (الافتراضي/الحالي)', type: 'select', lookup: 'activeReps', showInList: false },
    { name: 'price_list_id', label: 'شريحة السعر', type: 'select', lookup: 'activePriceLists' }
  ]
}));

suppliersRouter.use('/', genericCrud({
  table: 'suppliers', routeBase: '/suppliers', title: 'الموردين', singular: 'مورد',
  permission: 'supplier.manage', orderBy: 'name',
  fields: [
    { name: 'name', label: 'اسم المورد', type: 'text', required: true },
    { name: 'phone', label: 'الموبايل', type: 'text' },
    { name: 'address', label: 'العنوان', type: 'text' },
  ]
}));

module.exports = {
  warehouses: warehousesRouter,
  items: itemsRouter,
  customers: customersRouter,
  suppliers: suppliersRouter,
};
