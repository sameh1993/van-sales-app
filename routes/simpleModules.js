const express = require('express');
const genericCrud = require('./genericCrud');
const warehouseModel = require('../models/warehouseModel');
const { requireLogin, requireRole } = require('../middleware/auth');
const router = express.Router();

router.get('/warehouses/:id/items', requireLogin, requireRole('admin'), async (req, res) => {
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
});

router.use('/warehouses', genericCrud({
  table: 'warehouses', routeBase: '/warehouses', title: 'المخازن', singular: 'مخزن',
  roles: ['admin'], orderBy: 'id', rowActions: ['items'],
  fields: [
    { name: 'name', label: 'اسم المخزن', type: 'text', required: true },
    { name: 'code', label: 'الكود', type: 'text', required: true },
    { name: 'type', label: 'النوع', type: 'select', options: [{value:'main',label:'رئيسي'},{value:'branch',label:'فرع'}] },
    { name: 'address', label: 'العنوان', type: 'text' }
  ]
}));

router.use('/items', genericCrud({
  table: 'items', routeBase: '/items', title: 'الأصناف', singular: 'صنف',
  roles: ['admin','warehouse_manager','warehouse_keeper'], orderBy: 'name',
  fields: [
    { name: 'sku', label: 'الكود (SKU)', type: 'text', required: true },
    { name: 'name', label: 'اسم الصنف', type: 'text', required: true },
    { name: 'unit', label: 'الوحدة', type: 'text', default: 'كرتونة' },
    { name: 'purchase_price', label: 'سعر الشراء', type: 'number', step: '0.01', numeric: true, required: true },
    { name: 'sale_price', label: 'سعر البيع', type: 'number', step: '0.01', numeric: true, required: true }
  ]
}));

router.use('/customers', genericCrud({
  table: 'customers', routeBase: '/customers', title: 'العملاء', singular: 'عميل',
  roles: ['admin','accountant','sales_manager'], orderBy: 'name',
  fields: [
    { name: 'name', label: 'اسم العميل', type: 'text', required: true },
    { name: 'phone', label: 'الموبايل', type: 'text' },
    { name: 'address', label: 'العنوان', type: 'text' },
    { name: 'credit_limit', label: 'حد الائتمان', type: 'number', step: '0.01', numeric: true },
    { name: 'balance', label: 'الرصيد الحالي (آجل)', type: 'number', step: '0.01', numeric: true, default: 0 },
    {
      name: 'price_list_id', label: 'شريحة السعر', type: 'select',
      lookup: 'activePriceLists'
    }
  ]
}));

router.use('/suppliers', genericCrud({
  table: 'suppliers', routeBase: '/suppliers', title: 'الموردين', singular: 'مورد',
  roles: ['admin','accountant','warehouse_manager'], orderBy: 'name',
  fields: [
    { name: 'name', label: 'اسم المورد', type: 'text', required: true },
    { name: 'phone', label: 'الموبايل', type: 'text' },
    { name: 'address', label: 'العنوان', type: 'text' },
    { name: 'balance', label: 'الرصيد المستحق', type: 'number', step: '0.01', numeric: true, default: 0 }
  ]
}));

module.exports = router;
