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
('سيد أحمد - مندوب', '01000000006', 'sayed.rep', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'rep'),
('محمود علي - مندوب', '01000000007', 'mahmoud.rep', '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm', 'rep');

-- ربط المناديب بمخازنهم الخاصة (type=rep)
INSERT INTO reps (user_id, warehouse_id, region) VALUES
((SELECT id FROM users WHERE username='sayed.rep'), 2, 'المعادي والبساتين'),
((SELECT id FROM users WHERE username='mahmoud.rep'), 3, 'مدينة نصر والنزهة');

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
('هايبر', 'hyper', 0, 1);

-- أصناف
INSERT INTO items (sku, name, unit, purchase_price, sale_price) VALUES
('SKU-001', 'زيت عباد الشمس 1 لتر', 'كرتونة', 780, 65),
('SKU-002', 'أرز أبو كاس 5 كيلو', 'كرتونة', 1160, 145),
('SKU-003', 'سكر ناعم كيلو', 'كيس', 30, 32),
('SKU-004', 'معجون طماطم 400 جم', 'كرتونة', 168, 14),
('SKU-005', 'شاي العروسة 250 جم', 'كرتونة', 624, 52),
('SKU-006', 'مياه معدنية 1.5 لتر', 'كرتونة', 84, 7);

-- سعر كل صنف في كل شريحة (items.sale_price يبقى السعر الافتراضي)
INSERT INTO item_prices (item_id, price_list_id, price) VALUES
-- جملة = السعر الأساسي
(1, 1, 65.0000), (2, 1, 145.0000), (3, 1, 32.0000), (4, 1, 14.0000), (5, 1, 52.0000), (6, 1, 7.0000),
-- تجزئة = +10%
(1, 2, 71.5000), (2, 2, 159.5000), (3, 2, 35.2000), (4, 2, 15.4000), (5, 2, 57.2000), (6, 2, 7.7000),
-- توريدات = -5%
(1, 3, 61.7500), (2, 3, 137.7500), (3, 3, 30.4000), (4, 3, 13.3000), (5, 3, 49.4000), (6, 3, 6.6500),
-- هايبر = +5%
(1, 4, 68.2500), (2, 4, 152.2500), (3, 4, 33.6000), (4, 4, 14.7000), (5, 4, 54.6000), (6, 4, 7.3500);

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
