/**
 * مساعد تنسيق موحّد للتاريخ والرقم والعملة (1.12.2).
 * يُستخدم في EJS عبر res.locals.format وفي الشاشات الأمامية.
 * كل المخرجات بالعربية / أرقام عربية / RTL-safe.
 */

const money = require('./money');

/** تحويل أرقام عربية إلى أرقام هندية (عربية شرقية) */
function toArabicNumerals(str) {
  const s = String(str == null ? '' : str);
  return s.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)));
}

/** تنسيق تاريخ إلى YYYY-MM-DD بالعربية (لعرض في شاشات EJS) */
function formatDate(date) {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : new Date(date);
  if (isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${toArabicNumerals(y)}/${toArabicNumerals(m)}/${toArabicNumerals(day)}`;
}

/** تنسيق تاريخ ووقت للعرض */
function formatDateTime(date) {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : new Date(date);
  if (isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${toArabicNumerals(y)}/${toArabicNumerals(m)}/${toArabicNumerals(day)} ${toArabicNumerals(h)}:${toArabicNumerals(min)}`;
}

/** تنسيق رقم مع فواصل الألوف وأرقام عربية */
function formatNumber(num, decimals = 0) {
  if (num === null || num === undefined || num === '') return '0';
  const n = Number(num);
  if (isNaN(n)) return '0';
  const formatted = n.toLocaleString('ar-EG', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return formatted;
}

/** تنسيق مبلغ مالي مع رمز الجنيه المصري */
function formatCurrency(amount, decimals = 2) {
  if (amount === null || amount === undefined || amount === '') return 'جنيه 0.00';
  const n = money.round(amount, decimals);
  const formatted = formatNumber(n, decimals);
  return `جنيه ${formatted}`;
}

/** تنسيق مبلغ كمبلغ محاسبي (بدون رمز العملة، للأرقام فقط) */
function formatMoney(amount, decimals = 2) {
  if (amount === null || amount === undefined || amount === '') return '0.00';
  const n = money.round(amount, decimals);
  return formatNumber(n, decimals);
}

/** تنسيق نسبة مئوية */
function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined || value === '') return '0%';
  const n = Number(value);
  if (isNaN(n)) return '0%';
  return `${formatNumber(n, decimals)}%`;
}

/** تنسيق مدة زمنية (بالأيام) */
function formatDuration(days) {
  if (days === null || days === undefined || days === '') return '0 يوم';
  const n = Number(days);
  if (isNaN(n)) return '0 يوم';
  return `${toArabicNumerals(n)} يوم`;
}

module.exports = {
  toArabicNumerals,
  formatDate,
  formatDateTime,
  formatNumber,
  formatCurrency,
  formatMoney,
  formatPercent,
  formatDuration,
};
