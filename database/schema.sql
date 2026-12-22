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

CREATE TABLE if not EXISTS warehouses (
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

CREATE TABLE IF NOT EXISTS document_sequences (
    prefix          VARCHAR(10) NOT NULL,
    year            SMALLINT UNSIGNED NOT NULL,
    last_no         INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (prefix, year)
) ENGINE=InnoDB;

-- ============================================================
-- 2. المستخدمين والصلاحيات
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    phone           VARCHAR(20)  UNIQUE,
    username        VARCHAR(100) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            ENUM('admin','warehouse_manager','warehouse_keeper','sales_manager','accountant','finance_manager','rep') NOT NULL,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- الصلاحيات والأدوار الديناميكية (PROJECT_CONTEXT.md 1.11)
CREATE TABLE IF NOT EXISTS permissions (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(100) NOT NULL UNIQUE,
    module          VARCHAR(50) NOT NULL,
    description     VARCHAR(255) NOT NULL,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_permissions_module (module, code)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS roles (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL UNIQUE,
    is_preset       TINYINT(1) NOT NULL DEFAULT 0,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id         INT UNSIGNED NOT NULL,
    permission_id   INT UNSIGNED NOT NULL,
    approval_limit  DECIMAL(18,4) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id),
    FOREIGN KEY (permission_id) REFERENCES permissions(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_roles (
    user_id         INT UNSIGNED NOT NULL,
    role_id         INT UNSIGNED NOT NULL,
    scope           ENUM('all','team','own') NOT NULL,
    assigned_by     INT UNSIGNED NULL,
    assigned_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id),
    INDEX idx_user_roles_role (role_id, user_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (role_id) REFERENCES roles(id),
    FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_log (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    actor_user_id   INT UNSIGNED NULL,
    action          VARCHAR(60) NOT NULL,
    entity_type     VARCHAR(60) NOT NULL,
    entity_id       BIGINT UNSIGNED NULL,
    before_data     JSON NULL,
    after_data      JSON NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_actor_date (actor_user_id, created_at),
    INDEX idx_audit_entity (entity_type, entity_id),
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id         INT UNSIGNED NOT NULL,
    type            VARCHAR(40) NOT NULL COMMENT 'نوع الإشعار (مثل issue_voucher_in_transit)',
    entity_type     VARCHAR(60) NOT NULL COMMENT 'نوع الكيان (مثل issue_voucher)',
    entity_id       BIGINT UNSIGNED NOT NULL COMMENT 'معرف الكيان',
    title           VARCHAR(255) NOT NULL COMMENT 'عنوان الإشعار بالعربية',
    body            TEXT NULL COMMENT 'نص الإشعار التفصيلي بالعربية',
    is_read         TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'هل تم قراءة الإشعار',
    read_at         DATETIME NULL COMMENT 'تاريخ القراءة',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_user_read (user_id, is_read),
    INDEX idx_notif_entity (entity_type, entity_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
    sid         VARCHAR(128) NOT NULL PRIMARY KEY,
    sess        JSON NOT NULL,
    expires     DATETIME NOT NULL,
    INDEX idx_sessions_expires (expires)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempts (
    attempt_key       CHAR(64) NOT NULL PRIMARY KEY,
    window_started_at DATETIME NOT NULL,
    attempt_count     INT UNSIGNED NOT NULL DEFAULT 0,
    expires_at        DATETIME NOT NULL,
    INDEX idx_login_attempts_expires (expires_at)
) ENGINE=InnoDB;

-- بيانات إضافية خاصة بالمندوب (مربوطة بالمستخدم)
-- ملاحظة: warehouse_id هنا هو مخزن المندوب الخاص (type='rep') وليس المخزن الرئيسي
CREATE TABLE IF NOT EXISTS reps (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id         INT UNSIGNED NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'مخزن المندوب الخاص (type=rep)',
    supervisor_id   INT UNSIGNED NULL COMMENT 'معرّف مستخدم المشرف المسؤول',
    region          VARCHAR(150),
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (supervisor_id) REFERENCES users(id),
    INDEX idx_reps_supervisor (supervisor_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_warehouses (
    user_id         INT UNSIGNED NOT NULL,
    warehouse_id    INT UNSIGNED NOT NULL,
    assigned_by     INT UNSIGNED NULL,
    assigned_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, warehouse_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 2.5 الخزائن (خزنة رئيسية + خزنة لكل مندوب)
-- ============================================================

CREATE TABLE IF NOT EXISTS treasuries (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    code            VARCHAR(20) NOT NULL UNIQUE,
    type            ENUM('main','rep') NOT NULL DEFAULT 'main',
    rep_id          INT UNSIGNED NULL UNIQUE COMMENT 'لو خزنة مندوب',
    balance         DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الرصيد اللحظي',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id)
) ENGINE=InnoDB;

-- حركات الخزائن: خزنة مصدر وخزنة هدف (زي Ledger المخزن)
CREATE TABLE IF NOT EXISTS treasury_transactions (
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
CREATE TABLE IF NOT EXISTS treasury_daily_closings (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    treasury_id     INT UNSIGNED NOT NULL,
    closing_date    DATE NOT NULL,
    opening_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
    total_collected DECIMAL(18,4) NOT NULL DEFAULT 0,
    total_paid_out  DECIMAL(18,4) NOT NULL DEFAULT 0,
    closing_balance DECIMAL(18,4) NOT NULL DEFAULT 0,
    actual_cash_amount DECIMAL(18,4) NULL COMMENT 'النقد الفعلي المعدود',
    variance_amount DECIMAL(18,4) NULL COMMENT 'فرق الجرد actual-expected',
    variance_journal_entry_id BIGINT UNSIGNED NULL COMMENT 'قيد فرق الإقفال',
    settlement_id INT UNSIGNED NULL COMMENT 'مرجع تسوية المندوب',
    status          ENUM('closed','reopened') NOT NULL DEFAULT 'closed',
    closed_by       INT UNSIGNED NOT NULL,
    approved_by     INT UNSIGNED NULL,
    approved_at     DATETIME NULL,
    closed_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes           VARCHAR(255),
    counting_notes  VARCHAR(255) NULL,
    UNIQUE KEY uq_treasury_date (treasury_id, closing_date),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (closed_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 3. الأصناف والموردين والعملاء
-- ============================================================

CREATE TABLE IF NOT EXISTS items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sku             VARCHAR(50)  NOT NULL UNIQUE,
    name            VARCHAR(200) NOT NULL,
    unit            VARCHAR(30)  NOT NULL DEFAULT 'قطعة',
    package_unit    VARCHAR(30)  NULL COMMENT 'وحدة الشراء مثل كرتونة',
    units_per_package DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'عدد وحدات الأساس داخل عبوة الشراء',
    purchase_price  DECIMAL(12,2) NOT NULL DEFAULT 0,
    sale_price      DECIMAL(12,2) NOT NULL DEFAULT 0,
    avg_cost        DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'متوسط التكلفة المتحرك على مستوى الشركة (FR-026)',
    tax_code        VARCHAR(30) NOT NULL DEFAULT 'STANDARD',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    category_id     INT UNSIGNED NULL COMMENT 'فئة الصنف (يرتبط بـ item_categories)',
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES item_categories(id) ON DELETE SET NULL,
    UNIQUE KEY uq_items_category (category_id, name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(200) NOT NULL,
    phone           VARCHAR(20),
    address         VARCHAR(255),
    balance         DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'مستحقات المورد (موجب = علينا فلوس له)',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 1.12.12 تصنيف الأصناف (للفاتورة)
-- ============================================================

CREATE TABLE IF NOT EXISTS item_categories (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    sort_order      INT UNSIGNED NOT NULL DEFAULT 0,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_item_categories_name (name)
) ENGINE=InnoDB;

-- ============================================================
-- 4. الفوركاست (مقترح من المندوب -> معتمد من المدير)
-- ============================================================

CREATE TABLE IF NOT EXISTS price_lists (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    code            VARCHAR(30) NOT NULL UNIQUE COMMENT 'wholesale, retail, supplies, hyper',
    is_default      TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'الشريحة الافتراضية لو العميل مش محدد له شريحة',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- سعر كل صنف في كل شريحة. items.sale_price يبقى سعر افتراضي فقط.
CREATE TABLE IF NOT EXISTS item_prices (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    item_id         INT UNSIGNED NOT NULL,
    price_list_id   INT UNSIGNED NOT NULL,
    price           DECIMAL(18,4) NOT NULL,
    sale_unit       VARCHAR(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع في هذه الشريحة',
    units_per_sale  DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'وحدات الأساس داخل وحدة البيع',
    updated_by      INT UNSIGNED NULL,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_item_pricelist (item_id, price_list_id),
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id) ON DELETE CASCADE,
    FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- العروض: نسبة على إجمالي الفاتورة، أو عرض كمية (اشتري X وخد Y مجاناً)
CREATE TABLE IF NOT EXISTS promotions (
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

CREATE TABLE IF NOT EXISTS routes (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(30) NOT NULL UNIQUE COMMENT '??? ?? ????? = ??? ????/???? ??????? (1.12.9)',
    name            VARCHAR(150) NOT NULL,
    rep_id          INT UNSIGNED NULL UNIQUE COMMENT '????? ???? ??? ?? ???',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS route_assignments (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    route_id        INT UNSIGNED NOT NULL,
    rep_id          INT UNSIGNED NOT NULL,
    from_date       DATE NOT NULL,
    to_date         DATE NULL,
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (route_id) REFERENCES routes(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_route_assignments_route (route_id, from_date),
    INDEX idx_route_assignments_rep (rep_id, from_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS distribution_routes (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    route_id        INT UNSIGNED NOT NULL,
    name            VARCHAR(150) NOT NULL,
    weekday         TINYINT UNSIGNED NOT NULL COMMENT '0=Sunday..6=Saturday',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (route_id) REFERENCES routes(id),
    INDEX idx_distribution_route_day (route_id, weekday, is_active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS distribution_route_customers (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    distribution_route_id INT UNSIGNED NOT NULL,
    customer_id           INT UNSIGNED NOT NULL,
    sort_order            INT NOT NULL DEFAULT 0,
    created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_distribution_route_customer (distribution_route_id, customer_id),
    FOREIGN KEY (distribution_route_id) REFERENCES distribution_routes(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    INDEX idx_distribution_route_customer (customer_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(200) NOT NULL,
    phone           VARCHAR(20),
    address         VARCHAR(255),
    latitude        DECIMAL(10,7) NULL COMMENT '?? ??? ???? ?????? ? ???????',
    longitude       DECIMAL(10,7) NULL COMMENT '?? ??? ???? ?????? ? ???????',
    credit_limit    DECIMAL(14,2) DEFAULT NULL COMMENT '?? ???????? - ???????',
    balance         DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT '???? ??? ????? ??? ??????',
    default_rep_id  INT UNSIGNED,
    route_id        INT UNSIGNED NULL COMMENT '?? ????? (1.12.9) - ?????? ????? ??? ????',
    price_list_id   INT UNSIGNED NULL COMMENT '????? ??? ?????? (??? 1.6)',
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (default_rep_id) REFERENCES reps(id),
    FOREIGN KEY (route_id) REFERENCES routes(id),
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id),
    INDEX idx_customers_route (route_id)
) ENGINE=InnoDB;

-- ============================================================
-- 3.5 زيارات العملاء (الفاتورة والمرتجع بيتربطوا بالزيارة)
-- ============================================================

CREATE TABLE IF NOT EXISTS visits (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    visit_no        VARCHAR(30) NOT NULL UNIQUE,
    rep_id          INT UNSIGNED NOT NULL,
    customer_id     INT UNSIGNED NOT NULL,
    visit_date      DATE NULL COMMENT 'تاريخ التنفيذ الفعلي؛ فارغ قبل بدء الموعد المجدول',
    visit_type      ENUM('scheduled','unscheduled') NOT NULL DEFAULT 'unscheduled',
    scheduled_for   DATETIME NULL,
    status          ENUM('scheduled','open','completed','cancelled') NOT NULL DEFAULT 'open',
    client_uuid     CHAR(36) NULL,
    is_urgent       TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'زيارة عاجلة مكلف بها المندوب',
    checkin_latitude  DECIMAL(10,7) NULL COMMENT 'خط عرض المندوب لحظة فتح الزيارة',
    checkin_longitude DECIMAL(10,7) NULL COMMENT 'خط طول المندوب لحظة فتح الزيارة',
    checkin_accuracy_m DECIMAL(10,2) NULL COMMENT 'دقة قراءة الموقع بالمتر',
    checkin_distance_m DECIMAL(10,2) NULL COMMENT 'المسافة عن موقع العميل بالمتر',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    closed_at       DATETIME NULL,
    completed_by    INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_visits_completed_by FOREIGN KEY (completed_by) REFERENCES users(id),
    INDEX idx_visit_rep_date (rep_id, visit_date),
    INDEX idx_visit_rep_schedule (rep_id, status, scheduled_for),
    INDEX idx_visit_urgent_rep_status (is_urgent, rep_id, status, visit_date),
    INDEX idx_visit_customer (customer_id),
    UNIQUE KEY uq_visits_client_uuid (client_uuid)
) ENGINE=InnoDB;

-- ============================================================
-- 4. الفوركاست (مقترح من المندوب -> معتمد من المدير)
-- ============================================================

CREATE TABLE IF NOT EXISTS forecasts (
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

CREATE TABLE IF NOT EXISTS forecast_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    forecast_id     INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    proposed_qty    DECIMAL(12,2) NOT NULL COMMENT 'اللي اقترحه المندوب',
    carried_qty     DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'فرق فوركاست سابق مترحّل',
    approved_qty    DECIMAL(12,2) NULL COMMENT 'اللي عدله/اعتمده المدير (إجمالي شامل المرحّل)',
    issued_qty      DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'الكمية المنصرفة فعلياً عند تأكيد إذن الصرف',
    FOREIGN KEY (forecast_id) REFERENCES forecasts(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- ============================================================
-- 5. الأذون (صرف / إضافة / مرتجع / تحويل / توريد نقدية)
-- ============================================================

-- 5.1 إذن الصرف (للمندوب)
CREATE TABLE IF NOT EXISTS issue_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'المخزن المصدر (الرئيسي)',
    to_warehouse_id INT UNSIGNED NULL COMMENT 'مخزن المندوب الهدف (يتحدد تلقائياً من reps.warehouse_id)',
    rep_id          INT UNSIGNED NOT NULL,
    forecast_id     INT UNSIGNED NULL COMMENT 'لو اتولد من فوركاست',
    status          ENUM('draft','issued','in_transit','settled','rejected') NOT NULL DEFAULT 'draft',
    issued_by       INT UNSIGNED NULL COMMENT 'أمين المخزن',
    issued_at       DATETIME NULL,
    settled_by      INT UNSIGNED NULL COMMENT 'المندوب الذي قبل البضاعة',
    settled_at      DATETIME NULL COMMENT 'تاريخ القبول',
    rejected_by     INT UNSIGNED NULL COMMENT 'المندوب الذي رفض البضاعة',
    rejected_at     DATETIME NULL COMMENT 'تاريخ الرفض',
    rejection_reason VARCHAR(255) NULL COMMENT 'سبب الرفض',
    voucher_date    DATE NOT NULL,
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_issue_vouchers_client_uuid (client_uuid),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (forecast_id) REFERENCES forecasts(id),
    FOREIGN KEY (issued_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS issue_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    issue_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (issue_voucher_id) REFERENCES issue_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.2 إذن الإضافة (شراء من مورد)
CREATE TABLE IF NOT EXISTS receipt_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL,
    supplier_id     INT UNSIGNED NOT NULL,
    supplier_invoice_no VARCHAR(50),
    payment_type    ENUM('cash','credit') NOT NULL DEFAULT 'credit',
    voucher_date    DATE NOT NULL,
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
    created_by      INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_receipt_vouchers_client_uuid (client_uuid),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS receipt_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    receipt_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(18,4) NOT NULL,
    unit_cost       DECIMAL(18,4) NOT NULL,
    batch_no        VARCHAR(80) NULL,
    expiry_date     DATE NULL,
    FOREIGN KEY (receipt_voucher_id) REFERENCES receipt_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.3 المرتجعات (اكسبير / جودة / عيب إنتاج) - من المخزون
CREATE TABLE IF NOT EXISTS return_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    warehouse_id    INT UNSIGNED NOT NULL,
    return_type     ENUM('expired','quality','production_defect') NOT NULL,
    disposition     ENUM('written_off','returned_to_supplier') NOT NULL
        COMMENT 'اكسبير/جودة = written_off، عيب إنتاج = returned_to_supplier',
    supplier_id     INT UNSIGNED NULL COMMENT 'مطلوب فقط لو disposition = returned_to_supplier',
    voucher_date    DATE NOT NULL,
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
    created_by      INT UNSIGNED NOT NULL COMMENT 'أمين المخزن وقت الجرد',
    notes           VARCHAR(255),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_return_vouchers_client_uuid (client_uuid),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS return_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    return_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_cost       DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'لقطة تكلفة وحدة الأساس وقت المرتجع',
    FOREIGN KEY (return_voucher_id) REFERENCES return_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.4 تحويل بين مخازن
CREATE TABLE IF NOT EXISTS transfer_vouchers (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    from_warehouse_id INT UNSIGNED NOT NULL,
    to_warehouse_id   INT UNSIGNED NOT NULL,
    status          ENUM('pending','completed') NOT NULL DEFAULT 'pending',
    voucher_date    DATE NOT NULL,
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب التحويل',
    created_by      INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_transfer_vouchers_client_uuid (client_uuid),
    FOREIGN KEY (from_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transfer_voucher_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_voucher_id INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    FOREIGN KEY (transfer_voucher_id) REFERENCES transfer_vouchers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 5.5 إذن التوريد النقدية (المندوب -> المحاسب)
CREATE TABLE IF NOT EXISTS cash_remittances (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_no      VARCHAR(30) NOT NULL UNIQUE,
    rep_id          INT UNSIGNED NOT NULL,
    from_treasury_id INT UNSIGNED NULL COMMENT 'خزنة المندوب',
    to_treasury_id  INT UNSIGNED NULL COMMENT 'الخزنة الرئيسية',
    remittance_date DATE NOT NULL,
    expected_amount DECIMAL(18,4) NOT NULL COMMENT 'المبلغ المطلوب توريده (قيمة الإذن)',
    remitted_amount DECIMAL(18,4) NOT NULL COMMENT 'المبلغ الموّرد فعلياً',
    variance        DECIMAL(18,4) GENERATED ALWAYS AS (remitted_amount - expected_amount) STORED,
    received_by     INT UNSIGNED NULL COMMENT 'المحاسب المستلم (يتحدد وقت التأكيد)',
    confirmed_by    INT UNSIGNED NULL,
    confirmed_at    DATETIME NULL,
    status          ENUM('pending','matched','partial','shortage','excess') NOT NULL DEFAULT 'pending',
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب التوريد',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cash_remittances_client_uuid (client_uuid),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (received_by) REFERENCES users(id),
    FOREIGN KEY (confirmed_by) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 5.6 تحويل بين مندوبين بكود سري (U5)
-- ============================================================

CREATE TABLE IF NOT EXISTS rep_transfers (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_no     VARCHAR(30) NOT NULL UNIQUE COMMENT 'رقم التحويل',
    from_rep_id     INT UNSIGNED NOT NULL COMMENT 'المندوب المحيل',
    to_rep_id       INT UNSIGNED NOT NULL COMMENT 'المندوب المحول إليه',
    secret_code_hash VARCHAR(255) NOT NULL COMMENT 'كود السري مجزأ (bcrypt)',
    secret_code_plain VARCHAR(6) NULL COMMENT 'الكود النصي يُعرض مرة واحدة فقط عند الإنشاء',
    status          ENUM('pending','confirmed','rejected','expired','locked') NOT NULL DEFAULT 'pending' COMMENT 'حالة التحويل',
    failed_attempts INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'عدد محاولات الكود الخاطئة',
    locked_until    DATETIME NULL COMMENT 'الإيقاف المؤقت بعد 5 محاولات خاطئة',
    expires_at      DATETIME NOT NULL COMMENT 'انتهاء صلاحية التحويل لو لم يُؤكد',
    confirmed_by    INT UNSIGNED NULL COMMENT 'المستخدم الذي أكد التحويل',
    confirmed_at    DATETIME NULL COMMENT 'تاريخ التأكيد',
    rejected_by     INT UNSIGNED NULL COMMENT 'المستخدم الذي رفض',
    rejected_at     DATETIME NULL COMMENT 'تاريخ الرفض',
    rejection_reason VARCHAR(255) NULL COMMENT 'سبب الرفض',
    notes           VARCHAR(255),
    created_by      INT UNSIGNED NOT NULL COMMENT 'المستخدم الذي أنشأ التحويل',
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار طلب التحويل',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rep_transfers_client_uuid (client_uuid),
    INDEX idx_rep_transfers_from (from_rep_id, status),
    INDEX idx_rep_transfers_to (to_rep_id, status),
    INDEX idx_rep_transfers_status (status),
    FOREIGN KEY (from_rep_id) REFERENCES reps(id),
    FOREIGN KEY (to_rep_id) REFERENCES reps(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (confirmed_by) REFERENCES users(id),
    FOREIGN KEY (rejected_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rep_transfer_items (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    rep_transfer_id BIGINT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL COMMENT 'الكمية المحجوزة للنقل',
    FOREIGN KEY (rep_transfer_id) REFERENCES rep_transfers(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id),
    INDEX idx_rep_transfer_items_item (rep_transfer_id, item_id)
) ENGINE=InnoDB;

-- ============================================================
-- 6. الفواتير (بيع كاش/آجل)
-- ============================================================

CREATE TABLE IF NOT EXISTS invoices (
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
    paid_amount     DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'إجمالي التحصيل الموزع على الفاتورة',
    returned_amount DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'إجمالي المرتجعات المرحلة على الفاتورة',
    remaining_amount DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'المتبقي على الفاتورة',
    payment_status  ENUM('unpaid','partial','paid') NOT NULL DEFAULT 'unpaid',
    invoice_date    DATE NOT NULL,
    invoice_time    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status          ENUM('draft','active','cancelled') NOT NULL DEFAULT 'draft',
    client_uuid     CHAR(36) NULL,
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
    INDEX idx_rep_date (rep_id, invoice_date),
    UNIQUE KEY uq_invoices_client_uuid (client_uuid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rep_targets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    rep_id INT UNSIGNED NOT NULL,
    target_month DATE NOT NULL,
    target_type ENUM('value','quantity') NOT NULL,
    item_id INT UNSIGNED NULL,
    target_value DECIMAL(18,4) NOT NULL DEFAULT 0,
    created_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rep_target (rep_id,target_month,target_type,item_id),
    FOREIGN KEY (rep_id) REFERENCES reps(id), FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_receipts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    receipt_no VARCHAR(30) NOT NULL UNIQUE,
    visit_id INT UNSIGNED NULL,
    rep_id INT UNSIGNED NOT NULL,
    customer_id INT UNSIGNED NOT NULL,
    treasury_id INT UNSIGNED NOT NULL,
    amount DECIMAL(18,4) NOT NULL,
    status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'draft',
    client_uuid CHAR(36) NULL,
    receipt_date DATE NOT NULL,
    notes VARCHAR(255),
    created_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (visit_id) REFERENCES visits(id), FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id), FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    UNIQUE KEY uq_customer_receipts_client_uuid (client_uuid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS receipt_allocations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    receipt_id INT UNSIGNED NOT NULL,
    invoice_id INT UNSIGNED NOT NULL,
    amount DECIMAL(18,4) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_receipt_invoice (receipt_id,invoice_id),
    FOREIGN KEY (receipt_id) REFERENCES customer_receipts(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_id      INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_price      DECIMAL(18,4) NOT NULL COMMENT 'سعر الشريحة وقت البيع (Snapshot)',
    sale_unit       VARCHAR(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع وقت الفاتورة',
    units_per_sale  DECIMAL(18,4) NOT NULL DEFAULT 1 COMMENT 'معامل تحويل وحدة البيع لوحدة الأساس',
    stock_qty       DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الكمية المخصومة من المخزون بوحدة الأساس',
    discount        DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'نصيب السطر من الخصم',
    line_total      DECIMAL(18,4) NOT NULL COMMENT 'الصافي بعد الخصم',
    unit_cost       DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'Snapshot تكلفة الوحدة وقت البيع (COGS)',
    tax_code        VARCHAR(30) NOT NULL DEFAULT 'STANDARD',
    tax_rate        DECIMAL(9,4) NOT NULL DEFAULT 0,
    tax_total       DECIMAL(18,4) NOT NULL DEFAULT 0,
    promotion_id    INT UNSIGNED NULL,
    is_bonus        TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'سطر كمية مجانية بسعر صفر',
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (promotion_id) REFERENCES promotions(id),
    INDEX idx_item (item_id)
) ENGINE=InnoDB;

-- إشعار مرتجع من عميل (منفصل عن الفاتورة الأصلية)
CREATE TABLE IF NOT EXISTS invoice_returns (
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
    tax_total       DECIMAL(18,4) NOT NULL DEFAULT 0,
    status          ENUM('draft','active','cancelled') NOT NULL DEFAULT 'draft',
    client_uuid     CHAR(36) NULL,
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
    INDEX idx_invoice_return_visit (visit_id),
    UNIQUE KEY uq_invoice_returns_client_uuid (client_uuid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_return_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_return_id INT UNSIGNED NOT NULL,
    invoice_item_id INT UNSIGNED NULL COMMENT 'سطر الفاتورة الأصلية (لتتبع المرتجع لكل سطر)',
    item_id         INT UNSIGNED NOT NULL,
    qty             DECIMAL(12,2) NOT NULL,
    unit_price      DECIMAL(18,4) NOT NULL COMMENT 'صافي سعر الوحدة بعد خصم الفاتورة (Snapshot)',
    stock_qty       DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'الكمية المرتجعة للمخزون بوحدة الأساس',
    line_total      DECIMAL(18,4) NOT NULL,
    tax_rate        DECIMAL(9,4) NOT NULL DEFAULT 0,
    tax_total       DECIMAL(18,4) NOT NULL DEFAULT 0,
    FOREIGN KEY (invoice_return_id) REFERENCES invoice_returns(id) ON DELETE CASCADE,
    FOREIGN KEY (invoice_item_id) REFERENCES invoice_items(id),
    FOREIGN KEY (item_id) REFERENCES items(id),
    INDEX idx_return_item (invoice_item_id),
    UNIQUE KEY uq_return_item (invoice_return_id, invoice_item_id)
) ENGINE=InnoDB;

-- ============================================================
-- 7. التسوية اليومية للمندوب (بضاعة + كاش)
-- ============================================================

CREATE TABLE IF NOT EXISTS settlements (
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
    client_uuid     CHAR(36) NULL COMMENT 'مفتاح منع تكرار التسوية',
    notes           VARCHAR(255),
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_settlements_client_uuid (client_uuid),
    UNIQUE KEY uq_settlements_rep_date (rep_id, settlement_date),
    FOREIGN KEY (rep_id) REFERENCES reps(id),
    FOREIGN KEY (issue_voucher_id) REFERENCES issue_vouchers(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    FOREIGN KEY (cash_remittance_id) REFERENCES cash_remittances(id),
    FOREIGN KEY (closed_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlement_items (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    settlement_id   INT UNSIGNED NOT NULL,
    item_id         INT UNSIGNED NOT NULL,
    expected_qty    DECIMAL(18,4) NOT NULL COMMENT 'عهدة - مبيعات - مرتجع',
    actual_qty      DECIMAL(18,4) NOT NULL COMMENT 'المرتجع فعلياً للمخزن',
    variance_qty    DECIMAL(18,4) GENERATED ALWAYS AS (actual_qty - expected_qty) STORED,
    UNIQUE KEY uq_settlement_items_settlement_item (settlement_id, item_id),
    FOREIGN KEY (settlement_id) REFERENCES settlements(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- ============================================================
-- 8. كشف حساب المخزن (Ledger) - سجل موحد لكل حركة
-- ============================================================

CREATE TABLE  IF NOT EXISTS warehouse_transactions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    warehouse_id    INT UNSIGNED NOT NULL COMMENT 'المخزن اللي اتأثر',
    item_id         INT UNSIGNED NOT NULL,
    batch_id        INT UNSIGNED NULL,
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

CREATE TABLE IF NOT EXISTS item_batches (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, item_id INT UNSIGNED NOT NULL,
    batch_no VARCHAR(80) NOT NULL, expiry_date DATE NULL,
    unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_item_batch (item_id,batch_no), INDEX idx_batch_expiry (item_id,expiry_date),
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS warehouse_batch_stock (
    warehouse_id INT UNSIGNED NOT NULL, batch_id INT UNSIGNED NOT NULL,
    qty DECIMAL(12,2) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (warehouse_id,batch_id), FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (batch_id) REFERENCES item_batches(id)
) ENGINE=InnoDB;

-- Snapshot يومي لرصيد كل صنف في كل مخزن (بدل الحساب اللحظي التراكمي)
CREATE TABLE IF NOT EXISTS warehouse_balance_snapshots (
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
CREATE TABLE  IF NOT EXISTS warehouse_current_stock (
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

-- ============================================================
-- 9. المحاسبة ذات القيد المزدوج (002-sales-invoice)
-- ============================================================

-- 9.1 دليل الحسابات: الآباء غير قابلة للترحيل، والترحيل على leaf فقط
CREATE TABLE IF NOT EXISTS accounts (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(10) NOT NULL UNIQUE,
    name            VARCHAR(150) NOT NULL,
    name_en         VARCHAR(150),
    parent_id       INT UNSIGNED NULL,
    account_type    ENUM('asset','liability','equity','revenue','expense') NOT NULL,
    normal_balance  ENUM('debit','credit') NOT NULL,
    is_postable     TINYINT(1) NOT NULL DEFAULT 0,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    supplier_payment_approval_limit DECIMAL(18,4) NULL DEFAULT NULL COMMENT 'حد اعتماد سداد المورد (NULL/0 = لا يمكنه الاعتماد)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_id) REFERENCES accounts(id)
) ENGINE=InnoDB;

-- 9.2 السنوات المالية
CREATE TABLE IF NOT EXISTS fiscal_years (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(50) NOT NULL UNIQUE,
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    status          ENUM('open','closed') NOT NULL DEFAULT 'open',
    closed_at       DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 9.3 الفترات المحاسبية (شهرية)
CREATE TABLE IF NOT EXISTS accounting_periods (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    fiscal_year_id  INT UNSIGNED NOT NULL,
    name            VARCHAR(50) NOT NULL,
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    status          ENUM('open','closed') NOT NULL DEFAULT 'open',
    closed_at       DATETIME NULL,
    UNIQUE KEY uq_period_year_start (fiscal_year_id, start_date),
    FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id)
) ENGINE=InnoDB;

-- 9.4 رأس القيد: المصدر ملزم، والفهرس الفريد يمنع الترحيل المزدوج
CREATE TABLE IF NOT EXISTS journal_entries (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    entry_no        VARCHAR(30) NOT NULL UNIQUE,
    entry_date      DATE NOT NULL,
    fiscal_year_id  INT UNSIGNED NOT NULL,
    period_id       INT UNSIGNED NOT NULL,
    description     VARCHAR(255) NOT NULL,
    source_type     VARCHAR(50) NOT NULL,
    source_id       BIGINT UNSIGNED NOT NULL,
    event_type      VARCHAR(30) NOT NULL DEFAULT 'sale',
    status          ENUM('posted','reversed') NOT NULL DEFAULT 'posted',
    reversed_entry_id BIGINT UNSIGNED NULL,
    created_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_journal_source (source_type, source_id, event_type),
    INDEX idx_journal_entry_date (entry_date),
    INDEX idx_journal_period (period_id),
    FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id),
    FOREIGN KEY (period_id) REFERENCES accounting_periods(id),
    FOREIGN KEY (reversed_entry_id) REFERENCES journal_entries(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- 9.5 سطور القيد: مدين XOR دائن، والطرف للدفتر الفرعي
CREATE TABLE IF NOT EXISTS journal_lines (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    journal_entry_id BIGINT UNSIGNED NOT NULL,
    line_no         SMALLINT UNSIGNED NOT NULL,
    account_id      INT UNSIGNED NOT NULL,
    debit           DECIMAL(18,4) NOT NULL DEFAULT 0,
    credit          DECIMAL(18,4) NOT NULL DEFAULT 0,
    party_type      ENUM('customer','supplier','rep_treasury') NULL,
    party_id        INT UNSIGNED NULL,
    description     VARCHAR(255) NULL,
    UNIQUE KEY uq_journal_line_no (journal_entry_id, line_no),
    INDEX idx_journal_account (account_id),
    INDEX idx_journal_party (party_type, party_id),
    FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id) ON DELETE RESTRICT,
    FOREIGN KEY (account_id) REFERENCES accounts(id),
    CONSTRAINT chk_journal_line_amount
        CHECK ((debit = 0 OR credit = 0) AND (debit + credit) > 0)
) ENGINE=InnoDB;

-- 9.6 الإعدادات بتاريخ سريان (inventory_cost_method ...)
CREATE TABLE IF NOT EXISTS settings (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    setting_key     VARCHAR(64) NOT NULL,
    setting_value   VARCHAR(255) NOT NULL,
    effective_from  DATE NOT NULL,
    updated_by      INT UNSIGNED NULL,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_setting_key_date (setting_key, effective_from),
    FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- 9.7 معدلات الضرائب بتاريخ سريان (لا تُحفظ كنسبة ثابتة داخل الكود)
CREATE TABLE IF NOT EXISTS tax_rates (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tax_code        VARCHAR(30) NOT NULL,
    rate            DECIMAL(9,4) NOT NULL,
    effective_from  DATE NOT NULL,
    is_active       TINYINT(1) NOT NULL DEFAULT 1,
    updated_by      INT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tax_code_date (tax_code, effective_from),
    FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB;


-- ============================================================
-- 010-accounting-gaps-closure (additive)
-- ============================================================

CREATE TABLE IF NOT EXISTS opening_balance_batches (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    batch_no        VARCHAR(30) NOT NULL UNIQUE,
    opening_date    DATE NOT NULL,
    status          ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'draft',
    total_debit     DECIMAL(18,4) NOT NULL DEFAULT 0,
    total_credit    DECIMAL(18,4) NOT NULL DEFAULT 0,
    notes           VARCHAR(255) NULL,
    journal_entry_id BIGINT UNSIGNED NULL,
    posted_by       INT UNSIGNED NULL,
    posted_at       DATETIME NULL,
    created_by      INT UNSIGNED NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ob_status (status),
    INDEX idx_ob_journal (journal_entry_id),
    CONSTRAINT fk_ob_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_ob_posted_by FOREIGN KEY (posted_by) REFERENCES users(id),
    CONSTRAINT fk_ob_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS opening_balance_lines (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    batch_id        BIGINT UNSIGNED NOT NULL,
    account_id      INT UNSIGNED NOT NULL,
    party_type      ENUM('customer','supplier','rep_treasury') NULL,
    party_id        INT UNSIGNED NULL,
    debit           DECIMAL(18,4) NOT NULL DEFAULT 0,
    credit          DECIMAL(18,4) NOT NULL DEFAULT 0,
    line_note       VARCHAR(255) NULL,
    UNIQUE KEY uq_ob_line_party (batch_id, account_id, party_type, party_id),
    INDEX idx_ob_line_batch (batch_id),
    INDEX idx_ob_line_account (account_id),
    CONSTRAINT fk_ob_line_batch FOREIGN KEY (batch_id) REFERENCES opening_balance_batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_ob_line_account FOREIGN KEY (account_id) REFERENCES accounts(id),
    CONSTRAINT chk_ob_line_amount CHECK ((debit = 0 OR credit = 0) AND (debit + credit) > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cash_receipts (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    receipt_no      VARCHAR(30) NOT NULL UNIQUE,
    receipt_date    DATE NOT NULL,
    treasury_id     INT UNSIGNED NOT NULL,
    kind            ENUM('customer_collection','customer_advance','other_income') NOT NULL,
    customer_id     INT UNSIGNED NULL,
    amount          DECIMAL(18,4) NOT NULL,
    payment_method  ENUM('cash') NOT NULL DEFAULT 'cash',
    reference_no    VARCHAR(60) NULL,
    notes           VARCHAR(255) NULL,
    status          ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
    journal_entry_id BIGINT UNSIGNED NULL,
    client_uuid     CHAR(36) NULL,
    created_by      INT UNSIGNED NOT NULL,
    cancelled_by    INT UNSIGNED NULL,
    cancelled_at    DATETIME NULL,
    cancel_reason   VARCHAR(255) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cash_receipts_client_uuid (client_uuid),
    INDEX idx_cash_receipts_date (receipt_date),
    INDEX idx_cash_receipts_treasury (treasury_id, receipt_date),
    INDEX idx_cash_receipts_customer (customer_id, receipt_date),
    CONSTRAINT fk_cash_receipts_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    CONSTRAINT fk_cash_receipts_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
    CONSTRAINT fk_cash_receipts_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
    CONSTRAINT fk_cash_receipts_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT chk_cash_receipts_amount CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cash_expenses (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    expense_no      VARCHAR(30) NOT NULL UNIQUE,
    expense_date    DATE NOT NULL,
    treasury_id     INT UNSIGNED NOT NULL,
    expense_category VARCHAR(100) NOT NULL,
    beneficiary     VARCHAR(150) NULL,
    amount          DECIMAL(18,4) NOT NULL,
    vat_rate        DECIMAL(7,4) NULL,
    vat_amount      DECIMAL(18,4) NOT NULL DEFAULT 0,
    net_amount      DECIMAL(18,4) NOT NULL,
    notes           VARCHAR(255) NULL,
    status          ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
    journal_entry_id BIGINT UNSIGNED NULL,
    client_uuid     CHAR(36) NULL,
    created_by      INT UNSIGNED NOT NULL,
    cancelled_by    INT UNSIGNED NULL,
    cancelled_at    DATETIME NULL,
    cancel_reason   VARCHAR(255) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cash_expenses_client_uuid (client_uuid),
    INDEX idx_cash_expenses_date (expense_date),
    INDEX idx_cash_expenses_treasury (treasury_id, expense_date),
    CONSTRAINT fk_cash_expenses_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    CONSTRAINT fk_cash_expenses_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
    CONSTRAINT fk_cash_expenses_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT chk_cash_expenses_amount CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS supplier_payment_requests (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    request_no      VARCHAR(30) NOT NULL UNIQUE,
    supplier_id     INT UNSIGNED NOT NULL,
    treasury_id     INT UNSIGNED NOT NULL,
    amount          DECIMAL(18,4) NOT NULL,
    request_date    DATE NOT NULL,
    reason          VARCHAR(255) NULL,
    notes           VARCHAR(255) NULL,
    status          ENUM('draft','pending_approval','approved','rejected','executed','cancelled') NOT NULL DEFAULT 'pending_approval',
    requested_by    INT UNSIGNED NOT NULL,
    approved_by     INT UNSIGNED NULL,
    approved_at     DATETIME NULL,
    rejected_by     INT UNSIGNED NULL,
    rejected_at     DATETIME NULL,
    rejection_reason VARCHAR(255) NULL,
    executed_by     INT UNSIGNED NULL,
    executed_at     DATETIME NULL,
    treasury_transaction_id BIGINT UNSIGNED NULL,
    journal_entry_id BIGINT UNSIGNED NULL,
    client_uuid     CHAR(36) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_spr_client_uuid (client_uuid),
    INDEX idx_spr_status_date (status, request_date),
    INDEX idx_spr_supplier (supplier_id),
    CONSTRAINT fk_spr_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    CONSTRAINT fk_spr_treasury FOREIGN KEY (treasury_id) REFERENCES treasuries(id),
    CONSTRAINT fk_spr_requested_by FOREIGN KEY (requested_by) REFERENCES users(id),
    CONSTRAINT fk_spr_approved_by FOREIGN KEY (approved_by) REFERENCES users(id),
    CONSTRAINT fk_spr_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
    CONSTRAINT chk_spr_amount CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS treasury_transfers (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_no     VARCHAR(30) NOT NULL UNIQUE,
    from_treasury_id INT UNSIGNED NOT NULL,
    to_treasury_id  INT UNSIGNED NOT NULL,
    amount          DECIMAL(18,4) NOT NULL,
    transfer_date   DATE NOT NULL,
    status          ENUM('pending','confirmed','rejected','cancelled') NOT NULL DEFAULT 'pending',
    notes           VARCHAR(255) NULL,
    requested_by    INT UNSIGNED NOT NULL,
    confirmed_by    INT UNSIGNED NULL,
    confirmed_at    DATETIME NULL,
    rejected_by     INT UNSIGNED NULL,
    rejected_at     DATETIME NULL,
    rejection_reason VARCHAR(255) NULL,
    out_transaction_id BIGINT UNSIGNED NULL,
    in_transaction_id BIGINT UNSIGNED NULL,
    journal_entry_id BIGINT UNSIGNED NULL,
    client_uuid     CHAR(36) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tt_client_uuid (client_uuid),
    INDEX idx_tt_status_date (status, transfer_date),
    INDEX idx_tt_from (from_treasury_id),
    INDEX idx_tt_to (to_treasury_id),
    CONSTRAINT fk_tt_from FOREIGN KEY (from_treasury_id) REFERENCES treasuries(id),
    CONSTRAINT fk_tt_to FOREIGN KEY (to_treasury_id) REFERENCES treasuries(id),
    CONSTRAINT fk_tt_requested_by FOREIGN KEY (requested_by) REFERENCES users(id),
    CONSTRAINT chk_tt_amount CHECK (amount > 0),
    CONSTRAINT chk_tt_distinct CHECK (from_treasury_id <> to_treasury_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS manual_journal_docs (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    doc_no          VARCHAR(30) NOT NULL UNIQUE,
    entry_date      DATE NOT NULL,
    description     VARCHAR(255) NOT NULL,
    status          ENUM('posted','cancelled') NOT NULL DEFAULT 'posted',
    journal_entry_id BIGINT UNSIGNED NULL,
    created_by      INT UNSIGNED NOT NULL,
    cancelled_by    INT UNSIGNED NULL,
    cancelled_at    DATETIME NULL,
    cancel_reason   VARCHAR(255) NULL,
    client_uuid     CHAR(36) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_mjd_client_uuid (client_uuid),
    INDEX idx_mjd_date (entry_date),
    CONSTRAINT fk_mjd_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id),
    CONSTRAINT fk_mjd_created_by FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ============================================================
-- 7.5 OU,U?U^O�U�OO3O� OU,U.O�O�Oc U,U,U.U+O_U^O" (Transfer Orders)
-- ============================================================
CREATE TABLE IF NOT EXISTS transfer_orders (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            CHAR(6) NOT NULL COMMENT 'كود temporarY 6 أرقام للتVerify',
    code_hash       VARCHAR(64) NOT NULL COMMENT 'SHA256 hash of the code; plain shown once to receiver only',
    code_attempts   INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Counter of failed entries; after 5, input blocked 10 min',
    code_blocked_until DATETIME NULL COMMENT 'حتى متى يكون الإدخال محجوب (10 min after 5 failures)',
    status          ENUM('pending','completed','cancelled') NOT NULL DEFAULT 'pending' COMMENT 'No in_transit/rejected/pending_rep: only pending→completed/cancelled',
    direction       ENUM('warehouse→rep','rep→rep') NOT NULL COMMENT 'Direction of transfer',
    sender_id       INT UNSIGNED NOT NULL COMMENT 'User ID (warehouse_master) or Rep ID who created',
    receiver_id     INT UNSIGNED NOT NULL COMMENT 'Rep ID or Warehouse ID who receives',
    items_json      JSON NOT NULL COMMENT 'Array of {item_id, qty, unit_cost_snapshotted}',
    reserved_qty    DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'Total qty reserved on sender during pending',
    document_ref    VARCHAR(100) NULL COMMENT 'Reference to related document (invoice #, voucher #)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at    DATETIME NULL,
    cancelled_at    DATETIME NULL,
    created_by      INT UNSIGNED NOT NULL COMMENT 'Who created the transfer',
    updated_at      DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX sender_receiver (sender_id, receiver_id),
    INDEX code (code),
    UNIQUE KEY uq_code_hash (code_hash)
) ENGINE=InnoDB COMMENT='أوامر نقل المخزون بين المخزن والمناديب أو بين المناديب. الحالة: pending/completed/cancelled فقط. No in_transit/rejected/pending_rep.';

-- ============================================================
-- 7.5 OU,U?U^O�U�OO3O� OU,U.O�O�Oc U,U,U.U+O_U^O" (Transfer Notifications)
-- ============================================================
CREATE TABLE IF NOT EXISTS transfer_notifications (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_order_id INT UNSIGNED NOT NULL COMMENT 'الإشارة للتحويل المرتبط',
    recipient_type  ENUM('rep','warehouse_master') NOT NULL COMMENT 'from: rep or warehouse_master',
    recipient_id    INT UNSIGNED NOT NULL COMMENT 'ID of the recipient rep or warehouse_master',
    title           VARCHAR(100) NOT NULL COMMENT 'Arabic title',
    message_body    TEXT NOT NULL COMMENT 'Arabic message; MUST NOT contain the secret code',
    is_read         TINYINT(1) NOT NULL DEFAULT 0 COMMENT '0=unread, 1=read',
    read_at         DATETIME NULL COMMENT 'When mark-as-read occurred',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_transfer (transfer_order_id),
    INDEX idx_recipient (recipient_type, recipient_id),
    INDEX idx_read (is_read)
) ENGINE=InnoDB COMMENT='Notifications for transfer events. MUST NOT contain the secret code. Triggers on create/complete/cancel/edit.';

-- ============================================================
-- 7.5 OU,U?U^O�U�OO3O� OU,U.O�O�Oc U,U,U.U+O_U^O" (Settlements for Transfer)
-- Note: Existing 'settlements' table (from separate feature) tracks goods/cash settlements.
-- This table tracks transfer-specific settlement state (e.g., cash difference for a transfer).
-- ============================================================
CREATE TABLE IF NOT EXISTS transfer_settlements (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    transfer_order_id INT UNSIGNED NOT NULL COMMENT 'التحويل المرتبط',
    rep_id          INT UNSIGNED NOT NULL COMMENT ' rep involved',
    type            ENUM('goods','cash') NOT NULL DEFAULT 'goods' COMMENT 'Type of settlement',
    description     VARCHAR(255) NOT NULL COMMENT 'Reason for settlement',
    value           DECIMAL(18,4) NOT NULL DEFAULT 0 COMMENT 'Value at settlement price (selling price snapshotted)',
    cash_difference DECIMAL(18,4) NULL DEFAULT 0 COMMENT 'Difference between selling price and cost, recorded separately from revenue',
    status          ENUM('pending','recorded') NOT NULL DEFAULT 'pending' COMMENT 'Settlement status',
    recorded_by     INT UNSIGNED NULL COMMENT 'Who recorded the settlement',
    recorded_at     DATETIME NULL COMMENT 'When the settlement was finalized',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_transfer_rep (transfer_order_id, rep_id),
    INDEX idx_transfer (transfer_order_id),
    INDEX idx_rep (rep_id),
    INDEX idx_status (status)
) ENGINE=InnoDB COMMENT='Settlement tracking for transfer orders. Separate from the existing settlements feature.';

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
