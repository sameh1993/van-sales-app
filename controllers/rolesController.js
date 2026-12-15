const rolesModel = require('../models/rolesModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await rolesModel.listRoles();
  res.render('roles/list', { pageTitle: 'الأدوار والصلاحيات', active: 'roles', rows });
}

async function newForm(req, res) {
  const permissions = await rolesModel.listPermissions();
  res.render('roles/form', { pageTitle: 'إضافة دور', active: 'roles', role: null, permissions });
}

async function editForm(req, res) {
  const [role, permissions] = await Promise.all([
    rolesModel.roleDetail(req.params.id),
    rolesModel.listPermissions(),
  ]);
  if (!role) return res.redirect('/roles');
  res.render('roles/form', { pageTitle: 'تعديل دور', active: 'roles', role, permissions });
}

async function save(req, res) {
  const codes = Array.isArray(req.body.permission_codes)
    ? req.body.permission_codes
    : req.body.permission_codes ? [req.body.permission_codes] : [];
  try {
    await rolesModel.saveRole({
      id: req.params.id,
      name: String(req.body.name || '').trim(),
      permissionCodes: codes,
      actorId: req.session.user.id,
    });
    req.flash('success', 'تم حفظ الدور والصلاحيات');
    return res.redirect('/roles');
  } catch (err) {
    req.flash('error', safeMessage(err, 'تعذر حفظ الدور'));
    return res.redirect(req.params.id ? `/roles/${req.params.id}/edit` : '/roles/new');
  }
}

async function copy(req, res) {
  try {
    await rolesModel.copyRole(req.params.id, String(req.body.name || '').trim(), req.session.user.id);
    req.flash('success', 'تم نسخ الدور');
  } catch (err) {
    req.flash('error', safeMessage(err, 'تعذر نسخ الدور'));
  }
  return res.redirect('/roles');
}

module.exports = { index, newForm, editForm, save, copy };
