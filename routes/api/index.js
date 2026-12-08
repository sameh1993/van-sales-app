/**
 * JSON API لتطبيق /app (Vue + Quasar).
 * HTTP فقط — كل البيانات من models/ وservices/، وصفر SQL هنا.
 */
const express = require('express');
const router = express.Router();
const { requireApiLogin } = require('../../middleware/auth');

router.use(requireApiLogin);

// بيانات المستخدم الحالي + صلاحيته — نبض التطبيق بعد كل تحميل
router.get('/me', (req, res) => {
  const user = req.session.user;
  res.json({
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      repId: user.repId || null,
      warehouseId: user.warehouseId || null,
      treasuryId: user.treasuryId || null,
    },
  });
});

router.use('/forecasts', require('./forecasts'));

module.exports = router;
