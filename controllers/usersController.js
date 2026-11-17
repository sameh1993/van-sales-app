/**
 * Controller إدارة المستخدمين.
 * HTTP فقط: قراءة الطلب، استدعاء model/service, render/redirect.
 */

const userModel = require('../models/userModel');
const warehouseModel = require('../models/warehouseModel');
const userService = require('../services/userService');

const ROLES = [
  { value: 'admin', label: 'أدمن' },
  { value: 'warehouse_manager', label: 'مدير مخزن' },
  { value: 'warehouse_keeper', label: 'أمين مخزن' },
  { value: 'sales_manager', label: 'مدير مبيعات' },
  { value: 'accountant', label: 'محاسب' },
  { value: 'rep', label: 'مندوب' },
];

async function index(req, res) {
  const rows = await userModel.listAll();
  res.render('users/list', { pageTitle: 'المستخدمين', active: 'users', rows, roles: ROLES });
}

async function newForm(req, res) {
  const warehouses = await userModel.findMainWarehouses();
  res.render('users/form', {
    pageTitle: 'إضافة مستخدم',
    active: 'users',
    item: null,
    roles: ROLES,
    warehouses,
  });
}

async function create(req, res) {
  const { name, phone, username, password, role, region } = req.body;

  try {
    await userService.create({ name, phone, username, password, role, region });

    req.flash(
      'success',
      role === 'rep'
        ? 'تم إضافة المندوب وإنشاء مخزنه وخزنته تلقائياً'
        : 'تم إضافة المستخدم بنجاح'
    );
    res.redirect('/users');
  } catch (err) {
    req.flash('error', 'حدث خطأ: ' + err.message);
    res.redirect('/users/new');
  }
}

async function editForm(req, res) {
  const item = await userModel.findById(req.params.id);
  if (!item) return res.redirect('/users');

  const warehouses = await warehouseModel.findActive();
  res.render('users/form', {
    pageTitle: 'تعديل مستخدم',
    active: 'users',
    item,
    roles: ROLES,
    warehouses,
  });
}

async function update(req, res) {
  const { name, phone, username, role, is_active } = req.body;

  await userService.update(req.params.id, {
    name,
    phone,
    username,
    role,
    isActive: Boolean(is_active),
  });

  req.flash('success', 'تم التحديث بنجاح');
  res.redirect('/users');
}

async function deactivate(req, res) {
  await userService.deactivate(req.params.id);
  req.flash('success', 'تم إيقاف المستخدم');
  res.redirect('/users');
}

module.exports = { index, newForm, create, editForm, update, deactivate };
