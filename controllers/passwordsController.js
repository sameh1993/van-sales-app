/**
 * Controller تغيير كلمة المرور (Change Password)
 * يدعم: (أ) المستخدم نفسه يغيّر كلمته، (ب) الأدمن يعيّن كلمة لمستخدم آخر.
 */

const userModel = require('../models/userModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

/** تغيير كلمة مرور المستخدم لنفسه */
async function changeMyPassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const userId = req.session.user.id;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      success: false,
      error: 'جميع الحقول مطلوبة'
    });
  }

  try {
    await userModel.changePassword({
      id: userId,
      currentPassword,
      newPassword,
      actorId: userId
    });

    // تسجيل succes في الفلاش لعرضه في الواجهة
    req.flash('success', 'تم تغيير كلمة المرور successfully');

    // للأداء: إرجاع JSON أيضاً لكي تستخدمه الـ /app
    return res.json({
      success: true,
      message: 'تم تغيير كلمة المرور successfuly'
    });
  } catch (err) {
    console.error('CHANGE_PASSWORD_ERROR:', err.message);
    return res.status(422).json({
      success: false,
      error: safeMessage(err)
    });
  }
}

/** الأدمن يعيّن كلمة مرور لأي مستخدم */
async function setPasswordByAdmin(req, res) {
  const { targetUserId, newPassword } = req.body;
  const adminId = req.session.user.id;

  // التحقق من الصلاحية
  if (!authorizationModel.hasPermission(req.authorization, 'users.manage')) {
    return res.status(403).json({
      success: false,
      error: 'لا لديك صلاحية تغيير كلمات المرور'
    });
  }

  if (!targetUserId || !newPassword) {
    return res.status(400).json({
      success: false,
      error: 'معرف المستخدم وكلمة المرور الجديدة مطلوبتان'
    });
  }

  try {
    await userModel.setPasswordByAdmin({
      targetUserId: Number(targetUserId),
      newPassword,
      actorId: adminId
    });

    req.flash('success', 'تم تغيير كلمة المرور وتعطيل الجلسات القديمة');

    return res.json({
      success: true,
      message: 'تم تغيير كلمة المرور وتعطيل جميع جلسات المستخدم المستهدف'
    });
  } catch (err) {
    console.error('SET_PASSWORD_BY_ADMIN_ERROR:', err.message);
    return res.status(422).json({
      success: false,
      error: safeMessage(err)
    });
  }
}

module.exports = {
  changeMyPassword,
  setPasswordByAdmin
};