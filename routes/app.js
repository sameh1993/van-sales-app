/** نقطة تجميع كل مسارات تطبيق المبيعات الميداني. */
const express = require('express');
const appController = require('../controllers/app');

const router = express.Router();

// واجهة Vue/Quasar ومساراتها الداخلية (SPA fallback).
router.get(['/app', '/app/*'], appController.serve);

// API التطبيق تحت نفس نقطة التجميع، مع بقاء العناوين الخارجية /api/... كما هي.
router.use('/api', require('./api/app'));

module.exports = router;
