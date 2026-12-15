/**
 * منطق الكتابة لشاشات الـ CRUD البسيطة (مخازن، أصناف، عملاء، موردين...).
 *
 * الراوت مسؤول عن HTTP فقط — الكتابة بتمر من هنا، والـ SQL نفسه في
 * models/genericRepository.js. أي تحقق مستقبلي على البيانات يتضاف هنا.
 */
const repo = require('../models/genericRepository');
const customerModel = require('../models/customerModel');

const PROTECTED_FINANCIAL_FIELDS = new Set([
  'balance', 'paid_amount', 'remaining_amount', 'payment_status',
  'grand_total', 'tax_total', 'discount_total', 'avg_cost', 'unit_cost',
]);

function assertNoFinancialMutation(data) {
  const blocked = Object.keys(data || {}).filter((key) => PROTECTED_FINANCIAL_FIELDS.has(key));
  if (blocked.length) {
    throw new Error(`لا يمكن تعديل أرصدة أو قيم مالية مباشرة: ${blocked.join('، ')}`);
  }
}

/** تحقق خصائص الكيان قبل الكتابة (الإحداثيات اختيارية لكن تُتحقق لو وُجدت) */
function prepareData(table, data) {
  assertNoFinancialMutation(data);
  if (table === 'customers') customerModel.sanitizeLocationInput(data);
  return data;
}

async function create({ table, data }) {
  prepareData(table, data);
  return repo.insert(table, data);
}

async function update({ table, id, data }) {
  prepareData(table, data);
  return repo.update(table, id, data);
}

async function remove({ table, id }) {
  if (['customers', 'suppliers', 'items', 'warehouses'].includes(table)) {
    throw new Error('لا يمكن حذف سجل تشغيلي؛ استخدم الإيقاف أو التسوية بدلًا من الحذف');
  }
  return repo.remove(table, id);
}

module.exports = { create, update, remove };
