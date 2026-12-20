const express = require('express');
const router = express.Router();
const passwordsController = require('../controllers/passwordsController');
const authService = require('../services/authService');

/** change my password - متاح للمستخدم المسجل (بأي دور بما فيهم المندوب) */
router.post('/change-my-password', authService.hasPermission, async (req, res) => {
  try {
    await passwordsController.changeMyPassword(req, res);
  } catch (err) {
    console.error('API change-my-password error:', err);
    res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
  }
});

/** admin sets password for any user - متاح للأدمن فقط */
router.post('/admin/set-password', authService.hasPermission, async (req, res) => {
  try {
    // pre-check: requires users.manage permission inside controller
    await passwordsController.setPasswordByAdmin(req, res);
  } catch (err) {
    console.error('API admin-set-password error:', err);
    res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
  }
});

module.exports = router;