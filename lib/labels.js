/**
 * قاموس ترجمة مركزي للحالات والأنواع والقيم enum (1.12.2).
 * يُستخدم في EJS عبر res.locals.LBL وفي الـ API responses عند الحاجة.
 * كل القيم هنا بالعربية فقط — لا نص إنجليزي ظاهر للمستخدم.
 */

const LABELS = {
  // حالات الفاتورة
  invoice_status: {
    active: 'نشطة',
    cancelled: 'ملغاة',
    draft: 'مسودة',
  },

  // نوع الدفع
  payment_type: {
    cash: 'نقدي',
    credit: 'آجل',
  },

  // حالة الدفع للفاتورة
  payment_status: {
    paid: 'مدفوعة بالكامل',
    partial: 'مدفوعة جزئيًا',
    unpaid: 'غير مدفوعة',
    overdue: 'متأخرة',
  },

  // حالة فترة محاسبية
  period_status: {
    open: 'مفتوحة',
    closed: 'مغلقة',
  },

  // حالة السنة المالية
  fiscal_year_status: {
    open: 'مفتوحة',
    closed: 'مغلقة',
  },

  // حالة الزيارة
  visit_status: {
    open: 'مفتوحة',
    completed: 'منتهية',
    cancelled: 'ملغاة',
  },

  // إذن الصرف
  issue_voucher_status: {
    draft: 'مسودة',
    issued: 'صادر',
    settled: 'مكتمل',
    in_transit: 'معلّق بين المخزن والمندوب',
  },

  // إذن الإضافة
  receipt_voucher_status: {
    draft: 'مسودة',
    posted: 'مرحّل',
    cancelled: 'ملغاة',
  },

  // المرتجع
  return_voucher_status: {
    draft: 'مسودة',
    posted: 'مرحّل',
    cancelled: 'ملغاة',
  },

  // التحويل بين المخازن
  transfer_voucher_status: {
    draft: 'مسودة',
    posted: 'مرحّل',
    cancelled: 'ملغاة',
  },

  // حالة العميل
  customer_status: {
    active: 'فعال',
    inactive: 'غير فعال',
  },

  // نوع الخزنة
  treasury_type: {
    main: 'الرئيسية',
    rep: 'مندوب',
  },

  // نوع المخزن
  warehouse_type: {
    main: 'الرئيسي',
    rep: 'مندوب',
  },

  // نعم / لا
  boolean: {
    '1': 'نعم',
    '0': 'لا',
    true: 'نعم',
    false: 'لا',
  },

  // أيام الأسبوع
  weekday: {
    '0': 'الأحد',
    '1': 'الاثنين',
    '2': 'الثلاثاء',
    '3': 'الأربعاء',
    '4': 'الخميس',
    '5': 'الجمعة',
    '6': 'السبت',
  },

  // إجراءات عامة
  action: {
    edit: 'تعديل',
    delete: 'حذف',
    view: 'عرض',
    create: 'إضافة',
    new: 'جديد',
    save: 'حفظ',
    cancel: 'إلغاء',
    submit: 'إرسال',
    back: 'رجوع',
    print: 'طباعة',
    approve: 'اعتماد',
    reject: 'رفض',
    collect: 'تحصيل',
  },

  // حقائق شائعة
  field: {
    code: 'الكود',
    name: 'الاسم',
    date: 'التاريخ',
    amount: 'المبلغ',
    total: 'الإجمالي',
    balance: 'الرصيد',
    remaining: 'المتبقي',
    paid: 'المدفوع',
    customer: 'العميل',
    rep: 'المندوب',
    invoice: 'الفاتورة',
    warehouse: 'المخزن',
    treasury: 'الخزنة',
    route: 'خط السير',
    item: 'الصنف',
    status: 'الحالة',
    notes: 'ملاحظات',
    created_at: 'تاريخ الإنشاء',
    updated_at: 'تاريخ التحديث',
  },

  // رسائل نظام عامة (لفlash messages وAPI)
  system: {
    success: 'تم بنجاح',
    error: 'حدث خطأ',
    not_found: 'غير موجود',
    unauthorized: 'غير مصرح به',
    forbidden: 'لا توجد صلاحية',
    validation_error: 'بيانات غير صحيحة',
    internal_error: 'خطأ داخلي في الخادم',
    period_closed: 'الفترة المحاسبية مغلقة',
    idempotency_repeat: 'الطلب مكرر — تم تجاهله',
  },
};

/**
 * جلب تسمية بالقيمة.
 * @param {string} category - فئة القاموس (مثل 'invoice_status')
 * @param {string|number} key - المفتاح (مثل 'paid')
 * @param {string} fallback - قيمة افتراضية لو لم توجد
 * @returns {string}
 */
function label(category, key, fallback = null) {
  const cat = LABELS[category];
  if (!cat) return fallback || String(key);
  const val = cat[key];
  if (val === undefined) return fallback || String(key);
  return val;
}

/**
 * جلب كل تسميات فئة معينة.
 * @param {string} category
 * @returns {object}
 */
function category(category) {
  return LABELS[category] || {};
}

module.exports = { LABELS, label, category };
