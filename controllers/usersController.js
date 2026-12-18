/**
 * Controller إدارة المستخدمين.
 * HTTP فقط: قراءة الطلب، استدعاء model/service, render/redirect.
 */

const userModel = require('../models/userModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await userModel.listAll();
  res.render('users/list', { pageTitle: 'المستخدمين', active: 'users', rows });
}

async function newForm(req, res) {
  const [roles, supervisors] = await Promise.all([userModel.listAssignableRoles(), userModel.listSupervisors()]);
  res.render('users/form', {
    pageTitle: 'إضافة مستخدم',
    active: 'users',
    item: null,
    roles, supervisors,
  });
}

async function create(req, res) {
  const { name, phone, username, password, region, supervisor_id: supervisorId } = req.body;
  const assignments = assignmentsFromBody(req.body);

  try {
    await userModel.createWithRoles({ name, phone, username, password, region, supervisorId, assignments, actorId:req.session.user.id });
    req.flash('success', 'تم إضافة المستخدم وإسناد أدواره ونطاقاته');
    res.redirect('/users');
  } catch (err) {
    req.flash('error', safeMessage(err));
    res.redirect('/users/new');
  }
}

async function editForm(req, res) {
  const item = await userModel.findById(req.params.id);
  if (!item) return res.redirect('/users');

  const [roles, assigned, supervisors] = await Promise.all([
    userModel.listAssignableRoles(),
    userModel.listUserAssignments(req.params.id),
    userModel.listSupervisors(),
  ]);
  const assignedById = Object.fromEntries(assigned.map((a) => [a.id, a.scope]));
  res.render('users/form', {
    pageTitle: 'تعديل مستخدم',
    active: 'users',
    item,
    roles, supervisors,
    assignedById,
  });
}

async function update(req, res) {
  const { name, phone, username, is_active, supervisor_id: supervisorId, new_password } = req.body;
  if (Number(req.params.id) === Number(req.session.user.id) && !is_active) {
    req.flash('error', 'لا يمكنك إيقاف حسابك الحالي');
    return res.redirect('/users/' + req.params.id + '/edit');
  }
  await userModel.updateWithRoles({
    id:req.params.id,name,phone,username,isActive:Boolean(is_active),
    assignments:assignmentsFromBody(req.body), supervisorId, actorId:req.session.user.id,
  });
  // تعيين كلمة مرور جديدة للأدمن (اختياري: لو فاضي تفضل الكلمة القديمة)
  if (new_password && new_password.trim()) {
    await userModel.setPasswordByAdmin({
      targetUserId: req.params.id,
      newPassword: new_password,
      actorId: req.session.user.id,
    });
  }

  req.flash('success', 'تم التحديث بنجاح');
  res.redirect('/users');
}

/** عرض نموذج تغيير كلمة المرور للمستخدم نفسه */
async function selfChangePasswordForm(req, res) {
  res.render('users/change-password', {
    pageTitle: 'تغيير كلمة المرور',
    active: 'users',
  });
}

/** تغيير كلمة مرور المستخدم نفسه (مع التحقق من كلمة المرور الحالية) */
async function selfChangePassword(req, res) {
  const { current_password, new_password, confirm_password } = req.body;
  const userId = req.session.user.id;
  try {
    if (new_password !== confirm_password) {
      throw new Error('كلمة المرور الجديدة وتأكيدها غير متطابقين');
    }
    await userModel.changePassword({
      id: userId,
      currentPassword: current_password,
      newPassword: new_password,
      actorId: userId,
    });
    req.session.destroy(() => res.redirect('/login?changed=1'));
  } catch (err) { req.flash('error', safeMessage(err)); res.redirect('/users/change-password'); }
}

/** تعيين كلمة مرور لأي مستخدم من الأدمن (الحقل اختياري) */
async function setPasswordByAdmin(req, res) {
  const { new_password } = req.body;
  try {
    await userModel.setPasswordByAdmin({
      targetUserId: req.params.id,
      newPassword: new_password,
      actorId: req.session.user.id,
    });
    req.flash('success', 'تم تعيين كلمة المرور للمستخدم بنجاح');
  } catch (err) { req.flash('error', safeMessage(err)); }
  res.redirect('/users/' + req.params.id + '/edit');
}

async function deactivate(req, res) {
  if (Number(req.params.id) === Number(req.session.user.id)) {
    req.flash('error', 'لا يمكنك إيقاف حسابك الحالي');
    return res.redirect('/users');
  }
  await userModel.deactivate(req.params.id);
  req.flash('success', 'تم إيقاف المستخدم');
  res.redirect('/users');
}

function assignmentsFromBody(body) {
  const raw = body.role_id === undefined ? [] : Array.isArray(body.role_id) ? body.role_id : [body.role_id];
  return raw.map((roleId) => ({ roleId:Number(roleId), scope:body[`scope_${roleId}`] || 'own' }));
}

module.exports = { index, newForm, create, editForm, update, deactivate, selfChangePasswordForm, selfChangePassword, setPasswordByAdmin };
