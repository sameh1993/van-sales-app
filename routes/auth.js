const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');
const authorizationModel = require('../models/authorizationModel');
const asyncHandler = require('../middleware/asyncHandler');
const { loginRateLimit } = require('../middleware/rateLimit');

router.get('/login', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.session.user) return res.redirect('/dashboard');
  // رسائل الفلاش تُقرأ مرة واحدة في middleware العام (res.locals.messages)،
  // لذلك نعرضها من هناك بدل قراءتها مرة ثانية فترجع فارغة.
  res.render('auth/login', { error: res.locals.messages.error, changed: req.query.changed === '1' });
});

router.post('/login', loginRateLimit(), asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await userModel.findActiveByUsername(username);
    if (!user) {
      req.flash('error', 'اسم المستخدم أو كلمة المرور غير صحيحة');
      return res.redirect('/login');
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      req.flash('error', 'اسم المستخدم أو كلمة المرور غير صحيحة');
      return res.redirect('/login');
    }

    const rep = await userModel.findRepAssetsByUserId(user.id);
    const authz = await authorizationModel.getUserAuthorization(user.id);
    req.session.regenerate((sessionErr) => {
      if (sessionErr) {
        req.flash('error', 'تعذر بدء جلسة آمنة، حاول مرة أخرى');
        return res.redirect('/login');
      }
      req.session.user = {
        id: user.id, name: user.name, username: user.username, role: user.role,
        repId: rep ? rep.id : null,
        warehouseId: rep ? rep.warehouse_id : null,
        treasuryId: rep ? rep.treasury_id : null,
        permissions: Object.keys(authz.grants),
      };
      res.redirect('/dashboard');
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'حدث خطأ، حاول مرة أخرى');
    res.redirect('/login');
  }
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
