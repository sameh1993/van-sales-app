-- ============================================================
-- نظام مناديب (Van Sales) + مخازن + محاسبة
-- MySQL Database Schema
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS van_sales_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE van_sales_system;

-- ============================================================
-- 1. المخازن (مصمم يستحمل التوسع لأكتر من مخزن)
-- ============================================================

CREATE TABLE warehouses (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    code            VARCHAR(20)  NOT NULL UNIQUE,
    type            ENUM('main','rep','branch') NOT NULL DEFAULT 'main',
    address         VARCHAR(255),
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 1.5 عدادات أرقام المستندات (آمنة ضد التكرار)
-- ============================================================

CREATE TABLE document_sequences (
    prefix          VARCHAR(10) NOT NULL,
    year            SMALLINT UNSIGNED NOT NULL,
    last_no         INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (prefix, year)
) ENGINE=InnoDB;

-- ============================================================
-- 2. المستخدمين والصلاحيات
-- ============================================================

CREATE TABLE users (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    phone           VARCHAR(20)  UNIQUE,
    username        VARCHAR(100) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            ENUM('admin','warehouse_manager','warehouse_keeper','sales_manager','accountant','rep') NOT NULL,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- بيانات إضافية خاصة بالمندوب (مربوطة بالمستخدم)
-- ملاحظة: warehouse_id هنا هو مخزن المندوب الخاص (type='rep') وليس المخزن الرئيسي
CREATE TABLE reps (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id         INT UNSIGNED NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'مخزن المندوب الخاص (type=rep)',
    region          VARCHAR(150),
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)
) ENGINE=InnoDB;

-- ============================================================
-- 2.5 الخزائن (خزنة رئيسية + خزنة لكل مندوب)
-- ============================================================

CREATE TABLE treasuries (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    code            VARCHAR(20) NOT NULL UNIQUE,
    type            ENUM('main','rep') NOT NULL DEFAULT 'main',
    rep_id          INT UNSIGNED NULL UNIQUE COMMENT 'لو خزنة مندوب',
    balance         DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الرصيد اللحظي',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id)
) ENGINE=InnoDB;

-- حركات الخزائن: خزنة مصدر وخزنة هدف (زي Ledger المخزن)
CREATE TABLE treasury_transactions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    from_treasury_id INT UNSIGNED NULL COMMENT 'NULL = نقدية داخلة من بره (بيع كاش)',
    to_treasury_id  INT UNSIGNED NULL COMMENT 'NULL = نقدية خارجة لبره (مصروف/عجز)',
    amount          DECIMAL(18,4) NOT NULL,
    transaction_type ENUM(
        'opening',
        'sale_cash',           -- فاتورة كاش
        'sale_return_cash',    -- رد كاش لعميل عن مرتجع
        'collection',          -- تحصيل آجل
        'remittance',          -- توريد من خزنة مندوب للرئيسية
        'expense',
        'settlement_variance', -- فرق جرد الخزنة
        'adjustment'
    ) NOT NULL,
    reference_table VARCHAR(50) NULL,
    reference_id    INT UNSIGNED NULL,
    transaction_date DATE NOT NULL,
    description     VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_tt_date (transaction_date),
    INDEX idx_tt_ref (reference_table, reference_id)
) ENGINE=InnoDB;

-- إقفال يومي لخزنة (رصيد افتتاحي + محصّل - موّرد = ختامي)
CREATE TABLE treasury_daily_closings (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    treasury_id     INT UNSIGNED NOT NULL,
    closing_date    DATE NOT NULL,
    opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
    total_collected DECIMAL(18,4) NOT NULL DEFAULT 0,
    total_paid_out  DECIMAL(18,4) NOT NULL DEFAULT 0,
    closing_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
    status          ENUM('closed','reopened') NOT NULL DEFAULT 'closed',
    closed_by       INT UNSIGNED NOT NULL,
    closed_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes           VARCHAR(255),
    UNIQUE KEY uq_treasury_date (treasury_id, closing_date),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (closed_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 3. الأصناف والموردين والعملاء
-- ============================================================

CREATE TABLE items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sku             VARCHAR(50)  NOT NULL UNIQUE,
    name            VARCHAR(200) NOT NULL,
    unit            VARCHAR(30)  NOT NULL DEFAULT 'قطعة',
    purchase_price  DECIMAL(12,2) NOT NULL DEFAULT 0,
    sale_price      DECIMAL(12,2) NOT NULL DEFAULT 0,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE suppliers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(200) NOT NULL,
    phone           VARCHAR(20),
    address         VARCHAR(255),
    balance         DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT 'مستحقات المورد (موجب = علينا فلوس له)',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 3.5 شرائح الأسعار والعروض (قسم 1.6)
-- ============================================================

CREATE TABLE price_lists (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    code            VARCHAR(30) NOT NULL UNIQUE COMMENT 'wholesale, retail, supplies, hyper',
    is_default      TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'الشريحة الافتراضية لو العميل مش محدد له شريحة',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- سعر كل صنف في كل شريحة. items.sale_price يبقى سعر افتراضي فقط.
CREATE TABLE item_prices (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    item_id         INT UNSIGNED NOT NULL,
    price_list_id   INT UNSIGNED NOT NULL,
    price           DECIMAL(18,4) NOT NULL,
    updated_by      INT UNSIGNED NULL,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_item_pricelist (item_id, price_list_id),
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id) ON DELETE CASCADE,
    FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- العروض: نسبة على إجمالي الفاتورة، أو عرض كمية (اشتري X وخد Y مجاناً)
CREATE TABLE promotions (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    code            VARCHAR(30) NULL UNIQUE,
    promotion_type  ENUM('percent_invoice','quantity_offer') NOT NULL,
    price_list_id   INT UNSIGNED NULL COMMENT 'NULL = تنطبق على كل الشرائح',
    item_id         INT UNSIGNED NULL COMMENT 'مطلوب في عرض الكمية',
    discount_percent DECIMAL(5,2) NULL COMMENT 'في عرض النسبة فقط (0-100)',
    min_invoice_total DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'أقل إجمالي للفاتورة لتفعيل عرض النسبة',
    buy_qty         DECIMAL(12,2) NULL COMMENT 'في عرض الكمية: الكمية المشتراة',
    bonus_qty       DECIMAL(12,2) NULL COMMENT 'في عرض الكمية: الكمية المجانية',
    start_date      DATE NOT NULL,
    end_date        DATE NULL,
    priority        INT NOT NULL DEFAULT 0 COMMENT 'لو أكتر من عرض نفس القيمة، الأعلى أولوية',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id),
    FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_promo_dates (start_date, end_date, is_active)
) ENGINE=InnoDB;

CREATE TABLE customers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(200) NOT NULL,
    phone           VARCHAR(20),
    address         VARCHAR(255),
    credit_limit    DECIMAL(14,2) DEFAULT NULL COMMENT 'حد الائتمان - اختياري',
    balance         DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT 'رصيد آجل مستحق على العميل',
    default_rep_id  INT UNSIGNED,
    price_list_id   INT UNSIGNED NULL COMMENT 'شريحة سعر العميل (قسم 1.6)',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (default_rep_id) REFERENCES reps(id),
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id)
) ENGINE=InnoDB;

-- ============================================================
-- 3.5 زيارات العملاء (الفاتورة والمرتجع بيتربطوا بالزيارة)
-- ============================================================

CREATE TABLE visits (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    visit_no        VARCHAR(30) NOT NULL UNIQUE,
    rep_id          INT UNSIGNED NOT NULL,
    customer_id     INT UNSIGNED NOT NULL,
    visit_date      DATE NOT NULL,
    status          ENUM('open','completed','cancelled') NOT NULL DEFAULT 'open',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    closed_at       DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_visit_rep_date (rep_id, visit_date),
    INDEX idx_visit_customer (customer_id)
) ENGINE=InnoDB;

-- ============================================================
-- 4. الفوركاست (مقترح من المندوب -> معتمد من المدير)
-- ============================================================

CREATE TABLE forecasts (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    rep_id          INT UNSIGNED NOT NULL,
    forecast_date   DATE NOT NULL COMMENT 'تاريخ الجولة المتوقعة',
    status          ENUM('proposed','approved','converted','rejected') NOT NULL DEFAULT 'proposed',
    approved_by     INT UNSIGNED NULL COMMENT 'مدير المخزن اللي اعتمد',
    approved_at     DATETIME NULL,
    converted_issue_voucher_id INT UNSIGNED NULL COMMENT 'ربط بإذن الصرف اللي اتولد منه',
    carried_to_forecast_id INT UNSIGNED NULL COMMENT 'الفوركاست اللي اترحّل له فرق الفاقد',
    notes           VARCHAR(255),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (approved_by) REFERENCES users(id),
    INDEX idx_forecast_date (forecast_date)
) ENGINE=InnoDB;

CREATE TABLE forecast_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    forecast_id     INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    proposed_qty    DECIMAL(12,2) NOT NULL COMMENT 'اللي اقترحه المندوب',
    carried_qty     DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'فرق فوركاست سابق مترحّل',
    approved_qty    DECIMAL(12,2) NULL COMMENT 'اللي عدله/اعتمده المدير (إجمالي شامل المرحّل)',
    FOREIGN KEY (forecast_id) REFERENCES forecasts(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- ============================================================
-- 5. الأذون (صرف / إضافة / مرتجع / تحويل / توريد نقدية)
-- ============================================================

-- 5.1 إذن الصرف (للمندوب)
CREATE TABLE issue_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'المخزن المصدر (الرئيسي)',
    to_warehouse_id INT UNSIGNED NULL COMMENT 'مخزن المندوب الهدف (يتحدد تلقائياً من reps.warehouse_id)',
    rep_id          INT UNSIGNED NOT NULL,
    forecast_id     INT UNSIGNED NULL COMMENT 'لو اتولد من فوركاست',
    status          ENUM('draft','issued','settled') NOT NULL DEFAULT 'draft',
    issued_by       INT UNSIGNED NULL COMMENT 'أمين المخزن',
    issued_at       DATETIME NULL,
    voucher_date    DATE NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (forecast_id) REFERENCES forecasts(id),
    FOREIGN KEY (issued_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE issue_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    issue_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (issue_voucher_id) REFERENCES issue_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.2 إذن الإضافة (شراء من مورد)
CREATE TABLE receipt_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL,
    supplier_id     INT UNSIGNED NOT NULL,
    supplier_invoice_no VARCHAR(50),
    payment_type    ENUM('cash','credit') NOT NULL DEFAULT 'credit',
    voucher_date    DATE NOT NULL,
    created_by      INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE receipt_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    receipt_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_cost       DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (receipt_voucher_id) REFERENCES receipt_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.3 المرتجعات (اكسبير / جودة / عيب إنتاج) - من المخزون
CREATE TABLE return_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL,
    return_type     ENUM('expired','quality','production_defect') NOT NULL,
    disposition     ENUM('written_off','returned_to_supplier') NOT NULL
        COMMENT 'اكسبير/جودة = written_off، عيب إنتاج = returned_to_supplier',
    supplier_id     INT UNSIGNED NULL COMMENT 'مطلوب فقط لو disposition = returned_to_supplier',
    voucher_date    DATE NOT NULL,
    created_by      INT UNSIGNED NOT NULL COMMENT 'أمين المخزن وقت الجرد',
    notes           VARCHAR(255),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE return_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    return_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (return_voucher_id) REFERENCES return_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.4 تحويل بين مخازن
CREATE TABLE transfer_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    from_warehouse_id INT UNSIGNED NOT NULL,
    to_warehouse_id   INT UNSIGNED NOT NULL,
    status          ENUM('pending','completed') NOT NULL DEFAULT 'pending',
    voucher_date    DATE NOT NULL,
    created_by      INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE transfer_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (transfer_voucher_id) REFERENCES transfer_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.5 إذن التوريد النقدية (المندوب -> المحاسب)
CREATE TABLE cash_remittances (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    rep_id          INT UNSIGNED NOT NULL,
    from_treasury_id INT UNSIGNED NULL COMMENT 'خزنة المندوب',
    to_treasury_id  INT UNSIGNED NULL COMMENT 'الخزنة الرئيسية',
    remittance_date DATE NOT NULL,
    expected_amount DECIMAL(18,4) NOT NULL COMMENT 'رصيد خزنة المندوب قبل التوريد',
    remitted_amount DECIMAL(18,4) NOT NULL COMMENT 'المبلغ الموّرد فعلياً',
    variance        DECIMAL(18,4) GENERATED ALWAYS AS (remitted_amount - expected_amount) STORED,
    received_by     INT UNSIGNED NULL COMMENT 'المحاسب المستلم (يتحدد وقت التأكيد)',
    confirmed_by    INT UNSIGNED NULL,
    confirmed_at    DATETIME NULL,
    status          ENUM('pending','matched','partial','shortage','excess') NOT NULL DEFAULT 'pending',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (received_by) REFERENCES users(id),
    FOREIGN KEY (confirmed_by) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 6. الفواتير (بيع كاش/آجل)
-- ============================================================

CREATE TABLE invoices (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_no      VARCHAR(30) NOT NULL UNIQUE,
    rep_id          INT UNSIGNED NOT NULL,
    customer_id     INT UNSIGNED NOT NULL,
    visit_id        INT UNSIGNED NULL COMMENT 'الزيارة اللي اتسجلت فيها الفاتورة',
    warehouse_id    INT UNSIGNED NULL COMMENT 'مخزن المندوب اللي اتخصمت منه البضاعة',
    treasury_id     INT UNSIGNED NULL COMMENT 'خزنة المندوب لو بيع كاش',
    payment_type    ENUM('cash','credit') NOT NULL,
    subtotal        DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'إجمالي قبل الخصم',
    promotion_id    INT UNSIGNED NULL COMMENT 'العرض اللي اتطبق على الفاتورة',
    discount_total  DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'قيمة الخصم/العرض',
    tax_total       DECIMAL(18,4) NOT NULL DEFAULT 0,
    grand_total     DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الصافي المستحق',
    invoice_date    DATE NOT NULL,
    invoice_time    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status          ENUM('active','cancelled') NOT NULL DEFAULT 'active',
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (visit_id) REFERENCES visits(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (promotion_id) REFERENCES promotions(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_invoice_date (invoice_date),
    INDEX idx_rep_date (rep_id, invoice_date)
) ENGINE=InnoDB;

CREATE TABLE invoice_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_id      INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_price      DECIMAL(18,4) NOT NULL COMMENT 'سعر الشريحة وقت البيع (Snapshot)',
    discount        DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'نصيب السطر من الخصم',
    line_total      DECIMAL(18,4) NOT NULL COMMENT 'الصافي بعد الخصم',
    promotion_id    INT UNSIGNED NULL,
    is_bonus        TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'سطر كمية مجانية بسعر صفر',
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (promotion_id) REFERENCES promotions(id),
    INDEX idx_item (item_id)
) ENGINE=InnoDB;

-- إشعار مرتجع من عميل (منفصل عن الفاتورة الأصلية)
CREATE TABLE invoice_returns (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    return_no       VARCHAR(30) NOT NULL UNIQUE,
    invoice_id      INT UNSIGNED NOT NULL COMMENT 'الفاتورة الأصلية المرجعية',
    visit_id        INT UNSIGNED NULL COMMENT 'الزيارة اللي اتعمل فيها المرتجع',
    rep_id          INT UNSIGNED NOT NULL,
    customer_id     INT UNSIGNED NOT NULL,
    return_date     DATE NOT NULL,
    refund_type     ENUM('cash','credit') NOT NULL COMMENT 'كاش = رد من الخزنة، آجل = خصم من رصيد العميل',
    treasury_id     INT UNSIGNED NULL COMMENT 'خزنة المندوب اللي اترد منها الكاش',
    grand_total     DECIMAL(18,4) NOT NULL DEFAULT 0,
    status          ENUM('active','cancelled') NOT NULL DEFAULT 'active',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    FOREIGN KEY (visit_id) REFERENCES visits(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_invoice_return_date (return_date),
    INDEX idx_invoice_return_visit (visit_id)
) ENGINE=InnoDB;

CREATE TABLE invoice_return_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_return_id INT UNSIGNED NOT NULL,
    invoice_item_id INT UNSIGNED NULL COMMENT 'سطر الفاتورة الأصلية (لتتبع المرتجع لكل سطر)',
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_price      DECIMAL(18,4) NOT NULL COMMENT 'صافي سعر الوحدة بعد خصم الفاتورة (Snapshot)',
    line_total      DECIMAL(18,4) NOT NULL,
    FOREIGN KEY (invoice_return_id) REFERENCES invoice_returns(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_item_id) REFERENCES invoice_items(id),
    FOREIGN KEY (item_id) REFERENCES items(id),
    INDEX idx_return_item (invoice_item_id)
) ENGINE=InnoDB;

-- ============================================================
-- 7. التسوية اليومية للمندوب (بضاعة + كاش)
-- ============================================================

CREATE TABLE settlements (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    rep_id          INT UNSIGNED NOT NULL,
    issue_voucher_id INT UNSIGNED NULL COMMENT 'اختياري: التسوية بقت على مخزن المندوب كله',
    warehouse_id    INT UNSIGNED NULL COMMENT 'مخزن المندوب اللي اتعمل جرده',
    treasury_id     INT UNSIGNED NULL COMMENT 'خزنة المندوب اللي اتعملت مطابقتها',
    settlement_date DATE NOT NULL,
    system_cash     DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'رصيد الخزنة حسب النظام',
    counted_cash    DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'النقدية الفعلية',
    cash_variance   DECIMAL(18,4) NOT NULL DEFAULT 0,
    cash_remittance_id INT UNSIGNED NULL,
    status          ENUM('open','closed') NOT NULL DEFAULT 'open',
    closed_by       INT UNSIGNED NULL COMMENT 'أمين المخزن',
    closed_at       DATETIME NULL,
    notes           VARCHAR(255),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (issue_voucher_id) REFERENCES issue_vouchers(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (cash_remittance_id) REFERENCES cash_remittances(id),
    FOREIGN KEY (closed_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE settlement_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    settlement_id   INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    expected_qty    DECIMAL(12,2) NOT NULL COMMENT 'عهدة - مبيعات - مرتجع',
    actual_qty      DECIMAL(12,2) NOT NULL COMMENT 'المرتجع فعلياً للمخزن',
    variance_qty    DECIMAL(12,2) GENERATED ALWAYS AS (actual_qty - expected_qty) STORED,
    FOREIGN KEY (settlement_id) REFERENCES settlements(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- ============================================================
-- 8. كشف حساب المخزن (Ledger) - سجل موحد لكل حركة
-- ============================================================

CREATE TABLE warehouse_transactions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'المخزن اللي اتأثر',
    item_id         INT UNSIGNED NOT NULL,
    direction       ENUM('in','out') NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    transaction_type ENUM(
        'receipt',           -- إذن إضافة
        'issue',              -- خروج من المخزن الرئيسي لإذن صرف المندوب
        'issue_in',           -- دخول لمخزن المندوب من إذن الصرف
        'sale',               -- بيع (خروج من مخزن المندوب)
        'sale_return',        -- مرتجع عميل (دخول لمخزن المندوب)
        'return_expired',
        'return_quality',
        'return_defect',
        'transfer_out',
        'transfer_in',
        'settlement_return',  -- رجوع بضاعة من المندوب وقت التسوية
        'settlement_adjustment' -- فرق جرد مخزن المندوب
    ) NOT NULL,
    reference_table VARCHAR(50) NOT NULL COMMENT 'اسم جدول المصدر مثلاً issue_vouchers',
    reference_id    INT UNSIGNED NOT NULL COMMENT 'ID الإذن المصدر',
    transaction_date DATE NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (item_id) REFERENCES items(id),
    INDEX idx_wh_item_date (warehouse_id, item_id, transaction_date),
    INDEX idx_reference (reference_table, reference_id)
) ENGINE=InnoDB;

-- Snapshot يومي لرصيد كل صنف في كل مخزن (بدل الحساب اللحظي التراكمي)
CREATE TABLE warehouse_balance_snapshots (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    warehouse_id    INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    snapshot_date   DATE NOT NULL,
    opening_qty     DECIMAL(12,2) NOT NULL DEFAULT 0,
    in_qty          DECIMAL(12,2) NOT NULL DEFAULT 0,
    out_qty         DECIMAL(12,2) NOT NULL DEFAULT 0,
    closing_qty     DECIMAL(12,2) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_wh_item_date (warehouse_id, item_id, snapshot_date),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- رصيد لحظي سريع (اختياري - يتحدث مع كل حركة عن طريق Trigger أو من التطبيق)
CREATE TABLE warehouse_current_stock (
    warehouse_id    INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL DEFAULT 0,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (warehouse_id, item_id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- عهدة المندوب اتلغت: رصيد المندوب بقى في warehouse_current_stock لمخزنه (type='rep')
-- شوف PROJECT_CONTEXT.md قسم 1.5

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- ملاحظات تنفيذية:
-- 1. جدول reps بيرجع لـ warehouses قبل ما تتعرف - رتب التنفيذ:
--    warehouses -> users -> reps -> treasuries -> باقي الجداول
-- 2. الأرقام المتسلسلة (voucher_no, invoice_no) تتولد من التطبيق
--    بصيغة موحدة زي: ISS-2026-000123
-- 3. warehouse_current_stock و treasury.balance بيتحدثوا Live مع كل
--    حركة (INSERT/UPDATE في نفس الـ Transaction اللي بتسجل المستند)
-- 4. أي حركة مخزون لازم تكتب في: جدول المستند + الرصيد اللحظي + الـ Ledger
-- 5. أي حركة خزنة لازم تكتب في: المستند + treasuries.balance + treasury_transactions
-- 6. warehouse_balance_snapshots بيتعمل بـ Cron Job آخر كل يوم
-- ============================================================
