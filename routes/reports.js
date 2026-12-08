const express = require('express');
const router = express.Router();
const report = require('../models/reportModel');
const { requireLogin, requireRole } = require('../middleware/auth');

const REPORT_TYPES = [
  { value: 'sales_by_rep', label: 'مبيعات حسب المندوب' },
  { value: 'sales_by_item', label: 'مبيعات حسب الصنف' },
  { value: 'sales_by_customer', label: 'مبيعات حسب العميل' },
  { value: 'customer_balances', label: 'أرصدة العملاء' },
  { value: 'rep_performance', label: 'أداء المناديب (فعلي مقابل فوركاست)' },
  { value: 'inventory_variance', label: 'فروق الجرد (التسويات)' },
  { value: 'top_items', label: 'الأصناف الأكثر مبيعاً' },
  { value: 'warehouse_ledger', label: 'كشف حساب مخزن' },
  { value: 'rep_stock', label: 'بضاعة مخازن المناديب' },
  { value: 'treasury_balances', label: 'أرصدة الخزائن' },
  { value: 'treasury_ledger', label: 'كشف حساب خزنة' },
  { value: 'sales_discounts', label: 'خصومات وعروض الفواتير' },
  { value: 'promotion_usage', label: 'استخدام العروض' },
  { value: 'lost_sales', label: 'فاقد البيع (فوركاست − المنصرف)' }
];

router.get('/reports', requireLogin, requireRole('admin','warehouse_manager','warehouse_keeper','sales_manager','accountant'), async (req, res) => {
  const type = req.query.type || 'sales_by_rep';
  const from = req.query.from || new Date(new Date().setDate(1)).toISOString().slice(0,10);
  const to = req.query.to || new Date().toISOString().slice(0,10);
  let columns = [];
  let rows = [];

  try {
    // فاقد البيع: تقرير مصفوفة (أصناف × مناديب) — له عرض مختلف
    if (type === 'lost_sales') {
      const matrix = await report.lostSalesMatrix(from, to);
      return res.render('reports/lost-sales', {
        pageTitle: 'تقرير فاقد البيع',
        active: 'reports',
        types: REPORT_TYPES,
        type,
        from,
        to,
        matrix,
      });
    }

    if (type === 'sales_by_rep') {
      columns = [{k:'rep_name',l:'المندوب'},{k:'invoice_count',l:'عدد الفواتير'},{k:'total_qty',l:'الكمية'},{k:'total_value',l:'القيمة'}];
      rows = await report.salesByRep(from, to);
    }
    else if (type === 'sales_by_item') {
      columns = [{k:'item_name',l:'الصنف'},{k:'total_qty',l:'الكمية'},{k:'total_value',l:'القيمة'}];
      rows = await report.salesByItem(from, to);
    }
    else if (type === 'sales_by_customer') {
      columns = [{k:'customer_name',l:'العميل'},{k:'total_qty',l:'الكمية'},{k:'total_value',l:'القيمة'}];
      rows = await report.salesByCustomer(from, to);
    }
    else if (type === 'customer_balances') {
      columns = [{k:'name',l:'العميل'},{k:'phone',l:'الموبايل'},{k:'balance',l:'الرصيد المستحق'}];
      rows = await report.customerBalances();
    }
    else if (type === 'rep_performance') {
      columns = [{k:'rep_name',l:'المندوب'},{k:'forecast_date',l:'تاريخ الجولة'},{k:'item_name',l:'الصنف'},{k:'proposed_qty',l:'المقترح'},{k:'carried_qty',l:'المترحّل'},{k:'requested_qty',l:'إجمالي الطلب'},{k:'actual_sold',l:'الفعلي المباع'}];
      rows = await report.repPerformance(from, to);
    }
    else if (type === 'inventory_variance') {
      columns = [{k:'rep_name',l:'المندوب'},{k:'settlement_date',l:'التاريخ'},{k:'item_name',l:'الصنف'},{k:'expected_qty',l:'متوقع'},{k:'actual_qty',l:'فعلي'},{k:'variance_qty',l:'الفرق'}];
      rows = await report.inventoryVariance(from, to);
    }
    else if (type === 'top_items') {
      columns = [{k:'item_name',l:'الصنف'},{k:'total_qty',l:'إجمالي الكمية المباعة'}];
      rows = await report.topItems(from, to);
    }
    else if (type === 'warehouse_ledger') {
      columns = [{k:'transaction_date',l:'التاريخ'},{k:'item_name',l:'الصنف'},{k:'transaction_type',l:'نوع الحركة'},{k:'direction',l:'الاتجاه'},{k:'qty',l:'الكمية'}];
      const warehouseId = req.query.warehouse_id || 1;
      rows = await report.warehouseLedger(warehouseId, from, to);
    }
    else if (type === 'rep_stock') {
      columns = [{k:'rep_name',l:'المندوب'},{k:'warehouse_name',l:'المخزن'},{k:'item_name',l:'الصنف'},{k:'qty',l:'الرصيد'}];
      rows = await report.repStock();
    }
    else if (type === 'treasury_balances') {
      columns = [{k:'name',l:'الخزنة'},{k:'type',l:'النوع'},{k:'rep_name',l:'المندوب'},{k:'balance',l:'الرصيد'}];
      rows = await report.treasuryBalances();
    }
    else if (type === 'treasury_ledger') {
      columns = [{k:'transaction_date',l:'التاريخ'},{k:'transaction_type',l:'النوع'},{k:'from_name',l:'من'},{k:'to_name',l:'إلى'},{k:'amount',l:'المبلغ'},{k:'description',l:'البيان'}];
      const treasuryId = req.query.treasury_id || 1;
      rows = await report.treasuryLedger(treasuryId, from, to);
    }
    else if (type === 'sales_discounts') {
      columns = [
        {k:'invoice_no',l:'الفاتورة'},{k:'invoice_date',l:'التاريخ'},
        {k:'customer_name',l:'العميل'},{k:'rep_name',l:'المندوب'},
        {k:'subtotal',l:'الإجمالي قبل'},{k:'discount_total',l:'الخصم'},
        {k:'grand_total',l:'الصافي'},{k:'promotion_name',l:'العرض'}
      ];
      rows = await report.salesDiscounts(from, to);
    }
    else if (type === 'promotion_usage') {
      columns = [
        {k:'promotion_name',l:'العرض'},{k:'promotion_type',l:'النوع'},
        {k:'invoice_count',l:'عدد الفواتير'},{k:'total_discount',l:'إجمالي الخصم'},
        {k:'bonus_qty',l:'كمية مجانية'}
      ];
      rows = await report.promotionUsage(from, to);
    }

    const { warehouses, treasuries } = await report.filterOptions();
    res.render('reports/index', {
      pageTitle: 'التقارير', active: 'reports', types: REPORT_TYPES, type, from, to,
      columns, rows, warehouses, treasuries
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('خطأ في التقرير: ' + err.message);
  }
});

module.exports = router;
