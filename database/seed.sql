USE van_sales_system;

-- ============================================================
-- المخازن: رئيسي + مخزن لكل مندوب (قسم 1.5)
-- ============================================================
INSERT INTO warehouses (name, code, type, address) VALUES
('المخزن الرئيسي - القاهرة', 'WH-001', 'main', 'المنطقة الصناعية - مدينة نصر'),
('مخزن سيد أحمد', 'REP-1', 'rep', NULL),
('مخزن محمود علي', 'REP-2', 'rep', NULL);

-- مستخدمين (كلمة المرور لكل الحسابات: 123456)
INSERT INTO users (name, phone, username, password_hash, role) VALUES
('أدمن النظام', '01000000001', 'admin', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'admin'),
('كريم مدير المخزن', '01000000002', 'karim.wm', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'warehouse_manager'),
('حسام أمين المخزن', '01000000003', 'hossam.wk', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'warehouse_keeper'),
('منى مدير المبيعات', '01000000004', 'mona.sm', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'sales_manager'),
('أحمد المحاسب', '01000000005', 'ahmed.acc', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'accountant'),
('مدير مالي', '01000000008', 'finance.manager', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'finance_manager'),
('سيد أحمد - مندوب', '01000000006', 'sayed.rep', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'rep'),
('محمود علي - مندوب', '01000000007', 'mahmoud.rep', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'rep');

-- ربط المناديب بمخازنهم الخاصة (type=rep)
INSERT INTO reps (user_id, warehouse_id, region) VALUES
((SELECT id FROM users WHERE username='sayed.rep'), 2, 'المعادي والبساتين'),
((SELECT id FROM users WHERE username='mahmoud.rep'), 3, 'مدينة نصر والنزهة');

-- دليل الصلاحيات الثابت والأدوار الجاهزة (الأدوار الفعلية قابلة للتعديل عبر RBAC)
INSERT INTO permissions (code,module,description) VALUES
('settings.manage','settings','إدارة إعدادات النظام'),('users.manage','users','إدارة المستخدمين وإسناد الأدوار'),('roles.manage','users','إدارة الأدوار والصلاحيات'),('price.manage','pricing','إدارة شرائح الأسعار'),('promotion.manage','pricing','إدارة العروض'),('offline.toggle','settings','تفعيل أو إيقاف العمل دون اتصال'),('audit.view','audit','عرض سجل التدقيق'),
('visit.schedule','visits','إدارة جدول الزيارات المجدولة'),
('target.set','sales','تحديد مستهدفات المناديب'),('forecast.propose','sales','إنشاء أو تعديل فوركاست المندوب'),('forecast.approve','sales','اعتماد أو رفض الفوركاست'),('forecast.view','sales','عرض الفوركاست'),('visit.create','sales','إنشاء وإقفال الزيارة'),('urgent_visit.assign','sales','إنشاء وتكليف زيارة عاجلة'),('invoice.create','sales','إنشاء فاتورة بيع'),('invoice.view','sales','عرض فواتير البيع'),('invoice_return.create','sales','إنشاء مرتجع عميل'),('invoice_return.view','sales','عرض مرتجعات العملاء'),('sales_stats.view','sales','عرض إحصائيات المبيعات'),('lost_sales.view','sales','عرض تقرير فاقد البيع'),('rep_daily_followup.view','sales','متابعة المناديب اليومية'),('day_close.create','sales','إقفال يوم المندوب (ملخص وتثبيت فقط)'),
('warehouse.view','warehouse','عرض المخازن والأرصدة'),('warehouse.manage','warehouse','إدارة المخازن والأصناف'),('issue_voucher.view','warehouse','عرض أذون الصرف'),('issue_voucher.create','warehouse','إنشاء إذن صرف'),('issue_voucher.edit','warehouse','تعديل إذن الصرف'),('issue_voucher.approve','warehouse','اعتماد أذون الصرف'),('issue_voucher.accept','warehouse','قبول إذن الصرف واستلام البضاعة'),('issue_voucher.reject','warehouse','رفض إذن الصرف وإرجاع البضاعة'),('receipt_voucher.view','warehouse','عرض أذون الإضافة'),('receipt_voucher.create','warehouse','إنشاء أذون الإضافة'),('return_voucher.view','warehouse','عرض أذون المرتجع'),('return_voucher.create','warehouse','إنشاء أذون المرتجع'),('transfer.view','warehouse','عرض التحويلات'),('transfer.create','warehouse','إنشاء التحويلات'),('rep_stocktake.review','warehouse','مراجعة جرد مخزن المندوب'),('car_balance.view','warehouse','عرض رصيد سيارة المندوب'),('warehouse_ledger.view','warehouse','عرض حركة المخزون'),
('cash_transfer.request','finance','طلب توريد نقدية'),('cash_transfer.confirm','finance','تأكيد استلام التوريد النقدي'),('collection.review','finance','مراجعة توزيع التحصيل'),('supplier_payment.request','finance','طلب سداد مورد'),('supplier_payment.approve','finance','اعتماد سداد مورد'),('supplier_payment.execute','finance','تنفيذ سداد مورد'),('expense.create','finance','تسجيل مصروف'),('treasury.view','finance','عرض الخزائن وحركاتها'),('customer_statement.view','finance','عرض كشف حساب العميل'),('customer_debt.view','finance','عرض مديونية العملاء'),('aging.view','finance','عرض أعمار الديون'),('supplier_statement.view','finance','عرض كشف حساب المورد'),('rep_statement.view','finance','عرض كشف حساب المندوب'),
('customer.manage','customers','إدارة العملاء'),('supplier.manage','suppliers','إدارة الموردين'),('report.view','reports','عرض التقارير'),('invoice_return.review','sales','مراجعة مرتجعات العملاء')
ON DUPLICATE KEY UPDATE module=VALUES(module),description=VALUES(description),is_active=1;

INSERT INTO roles (name,is_preset,is_active) VALUES
('أدمن',1,1),('مدير مبيعات',1,1),('مشرف',1,1),('مدير مخزن',1,1),('أمين مخزن',1,1),
('محاسب الخزينة',1,1),('محاسب العملاء',1,1),('محاسب الموردين',1,1),('مدير مالي',1,1),('مندوب',1,1),('مراجع',1,1)
ON DUPLICATE KEY UPDATE is_preset=1,is_active=1;

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.name='أدمن';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('target.set','forecast.view','sales_stats.view','lost_sales.view','rep_daily_followup.view','invoice.view','urgent_visit.assign','report.view')
WHERE r.name='مدير مبيعات';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='visit.schedule'
WHERE r.name IN ('مدير مبيعات','مشرف');
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('forecast.approve','forecast.view','rep_daily_followup.view','customer_statement.view','rep_statement.view','sales_stats.view','invoice.view','urgent_visit.assign','lost_sales.view','visit.schedule')
WHERE r.name='مشرف';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('forecast.view','forecast.approve','lost_sales.view','warehouse_ledger.view','car_balance.view','warehouse.view','issue_voucher.view','issue_voucher.create','issue_voucher.edit','issue_voucher.approve','receipt_voucher.view','return_voucher.view','transfer.view','report.view')
WHERE r.name='مدير مخزن';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('forecast.view','forecast.approve','issue_voucher.view','issue_voucher.create','issue_voucher.edit','issue_voucher.approve','receipt_voucher.view','receipt_voucher.create','return_voucher.view','return_voucher.create','transfer.view','transfer.create','rep_stocktake.review','warehouse.view','warehouse.manage','car_balance.view')
WHERE r.name='أمين مخزن';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('cash_transfer.confirm','supplier_payment.execute','expense.create','treasury.view','supplier_payment.approve','report.view')
WHERE r.name='محاسب الخزينة';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('customer_statement.view','customer_debt.view','aging.view','collection.review','invoice.view','rep_statement.view','invoice_return.review','report.view')
WHERE r.name='محاسب العملاء';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('supplier_statement.view','supplier_payment.request','supplier.manage','receipt_voucher.view','report.view')
WHERE r.name='محاسب الموردين';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN ('price.manage','report.view')
WHERE r.name='مدير مالي';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code IN
('visit.create','forecast.propose','forecast.view','cash_transfer.request','treasury.view','day_close.create','car_balance.view','customer_debt.view','invoice.view','invoice.create','invoice_return.view','invoice_return.create','issue_voucher.view','issue_voucher.accept','issue_voucher.reject')
WHERE r.name='مندوب';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code LIKE '%.view' OR p.code='audit.view'
WHERE r.name='مراجع';

INSERT IGNORE INTO user_roles (user_id,role_id,scope)
SELECT u.id,r.id,IF(u.role='rep','own','all') FROM users u JOIN roles r ON r.name=CASE u.role
  WHEN 'admin' THEN 'أدمن' WHEN 'sales_manager' THEN 'مدير مبيعات'
  WHEN 'warehouse_manager' THEN 'مدير مخزن' WHEN 'warehouse_keeper' THEN 'أمين مخزن'
  WHEN 'accountant' THEN 'محاسب الخزينة' WHEN 'finance_manager' THEN 'مدير مالي'
  WHEN 'rep' THEN 'مندوب' ELSE '' END;

-- ============================================================
-- الخزائن: رئيسية + خزنة لكل مندوب (بعد المناديب بسبب FK)
-- ============================================================
INSERT INTO treasuries (name, code, type, rep_id, balance) VALUES
('الخزنة الرئيسية - المحاسب', 'TR-MAIN', 'main', NULL, 0),
('خزنة سيد أحمد', 'TR-1', 'rep', 1, 0),
('خزنة محمود علي', 'TR-2', 'rep', 2, 0);

-- ============================================================
-- شرائح الأسعار (قسم 1.6): جملة، تجزئة، توريدات، هايبر
-- ============================================================
INSERT INTO price_lists (name, code, is_default, is_active) VALUES
('جملة', 'wholesale', 1, 1),
('تجزئة', 'retail', 0, 1),
('توريدات', 'supplies', 0, 1),
('هايبر', 'hyper', 0, 1),
('نصف جملة', 'half_wholesale', 0, 1);

-- أصناف
INSERT INTO items (sku, name, unit, package_unit, units_per_package, purchase_price, sale_price, avg_cost) VALUES
('SKU-001', 'زيت عباد الشمس 1 لتر', 'قطعة', 'كرتونة', 12, 65, 65, 65),
('SKU-002', 'أرز أبو كاس 5 كيلو', 'كيس', 'كرتونة', 8, 145, 145, 145),
('SKU-003', 'سكر ناعم كيلو', 'كيس', NULL, 1, 30, 32, 30),
('SKU-004', 'معجون طماطم 400 جم', 'علبة', 'كرتونة', 12, 14, 14, 14),
('SKU-005', 'شاي العروسة 250 جم', 'علبة', 'كرتونة', 12, 52, 52, 52),
('SKU-006', 'مياه معدنية 1.5 لتر', 'زجاجة', 'كرتونة', 12, 7, 7, 7);

-- سعر كل صنف في كل شريحة (items.sale_price يبقى السعر الافتراضي)
INSERT INTO item_prices (item_id, price_list_id, price, sale_unit, units_per_sale) VALUES
-- جملة = سعر الكرتونة
(1, 1, 780.0000, 'كرتونة', 12), (2, 1, 1160.0000, 'كرتونة', 8), (3, 1, 32.0000, 'كيس', 1), (4, 1, 168.0000, 'كرتونة', 12), (5, 1, 624.0000, 'كرتونة', 12), (6, 1, 84.0000, 'كرتونة', 12),
-- تجزئة = +10%
(1, 2, 71.5000, 'قطعة', 1), (2, 2, 159.5000, 'كيس', 1), (3, 2, 35.2000, 'كيس', 1), (4, 2, 15.4000, 'علبة', 1), (5, 2, 57.2000, 'علبة', 1), (6, 2, 7.7000, 'زجاجة', 1),
-- توريدات = -5%
(1, 3, 61.7500, 'قطعة', 1), (2, 3, 137.7500, 'كيس', 1), (3, 3, 30.4000, 'كيس', 1), (4, 3, 13.3000, 'علبة', 1), (5, 3, 49.4000, 'علبة', 1), (6, 3, 6.6500, 'زجاجة', 1),
-- هايبر = +5%
(1, 4, 68.2500, 'قطعة', 1), (2, 4, 152.2500, 'كيس', 1), (3, 4, 33.6000, 'كيس', 1), (4, 4, 14.7000, 'علبة', 1), (5, 4, 54.6000, 'علبة', 1), (6, 4, 7.3500, 'زجاجة', 1),
-- نصف جملة = +5%
(1, 5, 68.2500, 'قطعة', 1), (2, 5, 152.2500, 'كيس', 1), (3, 5, 33.6000, 'كيس', 1), (4, 5, 14.7000, 'علبة', 1), (5, 5, 54.6000, 'علبة', 1), (6, 5, 7.3500, 'زجاجة', 1);

-- عروض تجريبية
INSERT INTO promotions
  (name, code, promotion_type, price_list_id, item_id, discount_percent,
   min_invoice_total, buy_qty, bonus_qty, start_date, end_date, priority, is_active)
VALUES
('خصم الهايبر 10%', 'HYPER10', 'percent_invoice', 4, NULL, 10.00,
 200.0000, NULL, NULL, CURDATE(), NULL, 10, 1),
('عرض الشاي - اشتري 5 وخد 1', 'TEA5+1', 'quantity_offer', NULL, 5, NULL,
 0.0000, 5.00, 1.00, CURDATE(), NULL, 5, 1),
('خصم التجزئة 5%', 'RETAIL5', 'percent_invoice', 2, NULL, 5.00,
 0.0000, NULL, NULL, CURDATE(), NULL, 0, 1);

-- موردين
INSERT INTO suppliers (name, phone, address) VALUES
('شركة الأهرام للزيوت', '0223456789', 'العاشر من رمضان'),
('مطاحن مصر العليا للأرز', '0223456790', 'المنيا'),
('شركة النيل للمواد الغذائية', '0223456791', 'العبور');

-- عملاء (1 و2 جملة، 3 تجزئة، 4 هايبر، 5 توريدات)
INSERT INTO customers (name, phone, address, credit_limit, balance, default_rep_id, price_list_id) VALUES
('سوبر ماركت الأمل - المعادي', '01111111111', 'شارع 9 - المعادي', 5000, 1200, 1, 1),
('بقالة الرحمة - البساتين', '01111111112', 'البساتين', 3000, 0, 1, 1),
('مينى ماركت النور - المعصرة', '01111111113', 'المعصرة', 4000, 850, 1, 2),
('سوبر ماركت السلام - مدينة نصر', '01111111114', 'مدينة نصر', 6000, 0, 2, 4),
('بقالة الخير - النزهة', '01111111115', 'النزهة', 2500, 300, 2, 3);

-- رصيد أولي في المخزن الرئيسي (عن طريق إذن إضافة تجريبي)
INSERT INTO receipt_vouchers (voucher_no, warehouse_id, supplier_id, supplier_invoice_no, payment_type, voucher_date, created_by) VALUES
('REC-2026-000001', 1, 1, 'SUP-INV-9001', 'credit', CURDATE(), (SELECT id FROM users WHERE username='hossam.wk'));

INSERT INTO receipt_voucher_items (receipt_voucher_id, item_id, qty, unit_cost) VALUES
(1, 1, 200, 780), (1, 2, 150, 1160), (1, 3, 300, 30), (1, 4, 250, 168), (1, 5, 180, 624), (1, 6, 400, 84);

INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES
(1, 1, 200), (1, 2, 150), (1, 3, 300), (1, 4, 250), (1, 5, 180), (1, 6, 400);

INSERT INTO warehouse_transactions (warehouse_id, item_id, direction, qty, transaction_type, reference_table, reference_id, transaction_date) VALUES
(1, 1, 'in', 200, 'receipt', 'receipt_vouchers', 1, CURDATE()),
(1, 2, 'in', 150, 'receipt', 'receipt_vouchers', 1, CURDATE()),
(1, 3, 'in', 300, 'receipt', 'receipt_vouchers', 1, CURDATE()),
(1, 4, 'in', 250, 'receipt', 'receipt_vouchers', 1, CURDATE()),
(1, 5, 'in', 180, 'receipt', 'receipt_vouchers', 1, CURDATE()),
(1, 6, 'in', 400, 'receipt', 'receipt_vouchers', 1, CURDATE());

-- تحديث رصيد المورد (شراء آجل)
UPDATE suppliers SET balance = balance + (200*780 + 150*1160 + 300*30 + 250*168 + 180*624 + 400*84) WHERE id = 1;

-- عدّاد أرقام الأذون: آخر إذن إضافة مستخدم هو 000001
INSERT INTO document_sequences (prefix, year, last_no) VALUES
('REC', YEAR(CURDATE()), 1)
ON DUPLICATE KEY UPDATE last_no = GREATEST(last_no, VALUES(last_no));

-- ============================================================
-- دليل الحسابات (002): الآباء غير قابلة للترحيل، والحسابات الورقية فقط قابلة للترحيل
-- ============================================================
INSERT INTO accounts (code, name, name_en, parent_id, account_type, normal_balance, is_postable) VALUES
('1',  'الأصول',                    'Assets',                    NULL, 'asset',     'debit',  0),
('11', 'الأصول المتداولة',          'Current assets',            NULL, 'asset',     'debit',  0),
('12', 'الأصول غير المتداولة',      'Non-current assets',        NULL, 'asset',     'debit',  0),
('2',  'الالتزامات',                'Liabilities',               NULL, 'liability', 'credit', 0),
('21', 'الالتزامات المتداولة',      'Current liabilities',       NULL, 'liability', 'credit', 0),
('22', 'الالتزامات غير المتداولة',  'Non-current liabilities',   NULL, 'liability', 'credit', 0),
('3',  'حقوق الملكية',              'Equity',                    NULL, 'equity',    'credit', 0),
('4',  'الإيرادات',                 'Revenue',                   NULL, 'revenue',   'credit', 0),
('5',  'المصروفات',                 'Expenses',                  NULL, 'expense',   'debit',  0);

INSERT INTO accounts (code, name, name_en, parent_id, account_type, normal_balance, is_postable)
SELECT v.code, v.name, v.name_en, p.id, v.account_type, v.normal_balance, 1
FROM (
    SELECT '1101' AS code, 'النقدية - الخزنة الرئيسية' AS name, 'Cash on hand - main treasury' AS name_en, '11' AS parent_code, 'asset' AS account_type, 'debit' AS normal_balance
    UNION ALL SELECT '1102', 'النقدية بالبنك', 'Cash at bank', '11', 'asset', 'debit'
    UNION ALL SELECT '1103', 'العملاء (مدينون)', 'Accounts receivable - customers', '11', 'asset', 'debit'
    UNION ALL SELECT '1104', 'المخزون - المخزن الرئيسي', 'Inventory - main warehouse', '11', 'asset', 'debit'
    UNION ALL SELECT '1105', 'المخزون - مخازن المناديب', 'Inventory - rep warehouses', '11', 'asset', 'debit'
    UNION ALL SELECT '1106', 'ضريبة القيمة المضافة - مدخلات', 'VAT input (recoverable)', '11', 'asset', 'debit'
    UNION ALL SELECT '1107', 'مصروفات مدفوعة مقدمًا', 'Prepaid expenses', '11', 'asset', 'debit'
    UNION ALL SELECT '1108', 'دفعات مقدمة للموردين', 'Advances to suppliers', '11', 'asset', 'debit'
    UNION ALL SELECT '1109', 'النقدية - خزائن المناديب', 'Cash - rep treasuries', '11', 'asset', 'debit'
    UNION ALL SELECT '1201', 'سيارات ووسائل نقل', 'Vehicles', '12', 'asset', 'debit'
    UNION ALL SELECT '1202', 'أجهزة ومعدات', 'Equipment and furniture', '12', 'asset', 'debit'
    UNION ALL SELECT '1203', 'مجمع إهلاك السيارات', 'Accumulated depreciation - vehicles', '12', 'asset', 'credit'
    UNION ALL SELECT '1204', 'مجمع إهلاك المعدات', 'Accumulated depreciation - equipment', '12', 'asset', 'credit'
    UNION ALL SELECT '2101', 'الموردون (دائنون)', 'Accounts payable - suppliers', '21', 'liability', 'credit'
    UNION ALL SELECT '2102', 'ضريبة القيمة المضافة - مخرجات', 'VAT output (payable)', '21', 'liability', 'credit'
    UNION ALL SELECT '2103', 'مصروفات مستحقة', 'Accrued expenses', '21', 'liability', 'credit'
    UNION ALL SELECT '2104', 'دفعات مقدمة من العملاء', 'Customer advances', '21', 'liability', 'credit'
    UNION ALL SELECT '2105', 'مستحقات المناديب (عمولات/مصروفات)', 'Due to reps (commissions/expenses)', '21', 'liability', 'credit'
    UNION ALL SELECT '2106', 'رواتب مستحقة', 'Salaries payable', '21', 'liability', 'credit'
    UNION ALL SELECT '2201', 'قروض طويلة الأجل', 'Long-term loans', '22', 'liability', 'credit'
    UNION ALL SELECT '3101', 'رأس المال', 'Capital', '3', 'equity', 'credit'
    UNION ALL SELECT '3102', 'الأرباح المحتجزة', 'Retained earnings', '3', 'equity', 'credit'
    UNION ALL SELECT '3103', 'أرباح العام الحالي', 'Current year profit', '3', 'equity', 'credit'
    UNION ALL SELECT '3104', 'مسحوبات المالك', 'Owner drawings', '3', 'equity', 'debit'
    UNION ALL SELECT '4101', 'إيرادات المبيعات', 'Sales revenue', '4', 'revenue', 'credit'
    UNION ALL SELECT '4102', 'مردودات المبيعات', 'Sales returns', '4', 'revenue', 'debit'
    UNION ALL SELECT '4104', 'إيرادات أخرى', 'Other income', '4', 'revenue', 'credit'
    UNION ALL SELECT '4110', 'خصومات المبيعات', 'Sales discounts', '4', 'revenue', 'debit'
    UNION ALL SELECT '5101', 'تكلفة المبيعات', 'Cost of goods sold', '5', 'expense', 'debit'
    UNION ALL SELECT '5102', 'المشتريات', 'Purchases (periodic only)', '5', 'expense', 'debit'
    UNION ALL SELECT '5103', 'مردودات المشتريات', 'Purchase returns', '5', 'expense', 'credit'
    UNION ALL SELECT '5104', 'خصومات المشتريات', 'Purchase discounts', '5', 'expense', 'credit'
    UNION ALL SELECT '5105', 'الرواتب والأجور', 'Salaries and wages', '5', 'expense', 'debit'
    UNION ALL SELECT '5106', 'الإيجارات', 'Rent', '5', 'expense', 'debit'
    UNION ALL SELECT '5107', 'الكهرباء والمياه', 'Utilities', '5', 'expense', 'debit'
    UNION ALL SELECT '5108', 'النقل والتوزيع', 'Transportation and distribution', '5', 'expense', 'debit'
    UNION ALL SELECT '5109', 'الإهلاك', 'Depreciation expense', '5', 'expense', 'debit'
    UNION ALL SELECT '5110', 'فروق ونقص المخزون', 'Inventory loss and damage', '5', 'expense', 'debit'
    UNION ALL SELECT '5111', 'ديون معدومة', 'Bad debt expense', '5', 'expense', 'debit'
    UNION ALL SELECT '5112', 'مصاريف بنكية', 'Bank charges', '5', 'expense', 'debit'
    UNION ALL SELECT '5113', 'أتعاب مهنية', 'Professional fees', '5', 'expense', 'debit'
    UNION ALL SELECT '5114', 'مصروفات أخرى', 'Other expenses', '5', 'expense', 'debit'
) v
JOIN accounts p ON p.code = v.parent_code;

-- ============================================================
-- السنة المالية والفترات الشهرية (002)
-- ============================================================
INSERT INTO fiscal_years (name, start_date, end_date, status) VALUES
('السنة المالية 2026', '2026-01-01', '2026-12-31', 'open');

INSERT INTO accounting_periods (fiscal_year_id, name, start_date, end_date, status)
SELECT fy.id, p.name, p.start_date, p.end_date, 'open'
FROM (
    SELECT 'يناير 2026'   AS name, '2026-01-01' AS start_date, '2026-01-31' AS end_date
    UNION ALL SELECT 'فبراير 2026', '2026-02-01', '2026-02-28'
    UNION ALL SELECT 'مارس 2026',   '2026-03-01', '2026-03-31'
    UNION ALL SELECT 'أبريل 2026',  '2026-04-01', '2026-04-30'
    UNION ALL SELECT 'مايو 2026',   '2026-05-01', '2026-05-31'
    UNION ALL SELECT 'يونيو 2026',  '2026-06-01', '2026-06-30'
    UNION ALL SELECT 'يوليو 2026',  '2026-07-01', '2026-07-31'
    UNION ALL SELECT 'أغسطس 2026',  '2026-08-01', '2026-08-31'
    UNION ALL SELECT 'سبتمبر 2026', '2026-09-01', '2026-09-30'
    UNION ALL SELECT 'أكتوبر 2026', '2026-10-01', '2026-10-31'
    UNION ALL SELECT 'نوفمبر 2026', '2026-11-01', '2026-11-30'
    UNION ALL SELECT 'ديسمبر 2026', '2026-12-01', '2026-12-31'
) p
JOIN fiscal_years fy ON fy.name = 'السنة المالية 2026';

-- الإعداد الافتراضي: متوسط التكلفة المتحرك (FR-025)
INSERT INTO settings (setting_key, setting_value, effective_from) VALUES
('inventory_cost_method', 'moving_average', '2026-01-01'),
('visit_modes', 'both', '2026-01-01'),
('offline_mode_enabled', '0', '2026-01-01'),
('visit_geofence_enabled', '0', '2026-01-01'),
('visit_geofence_radius_m', '30', '2026-01-01');
