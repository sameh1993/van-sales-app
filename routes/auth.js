const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('auth/login', { error: req.flash('error') });
});

router.post('/login', async (req, res) => {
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

    req.session.user = {
      id: user.id, name: user.name, username: user.username, role: user.role
    };

    // لو الدور مندوب، هات بيانات المندوب (rep_id, warehouse_id, treasury_id)
    if (user.role === 'rep') {
      const rep = await userModel.findRepAssetsByUserId(user.id);
      if (rep) {
        req.session.user.repId = rep.id;
        req.session.user.warehouseId = rep.warehouse_id;
        req.session.user.treasuryId = rep.treasury_id;
      }
    }

    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'حدث خطأ، حاول مرة أخرى');
    res.redirect('/login');
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
