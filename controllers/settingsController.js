const settingsModel = require('../models/settingsModel');
const taxModel = require('../models/taxModel');

exports.index = async (req, res, next) => {
  try {
    const [visitModes, offlineModeEnabled, geofenceEnabled, geofenceRadiusM] = await Promise.all([
      settingsModel.getSetting(null, 'visit_modes'),
      settingsModel.getSetting(null, 'offline_mode_enabled'),
      settingsModel.getSetting(null, 'visit_geofence_enabled'),
      settingsModel.getSetting(null, 'visit_geofence_radius_m'),
    ]);
    res.render('settings/index', {
      pageTitle: 'إعدادات الزيارات وOffline', active: 'settings',
      visitModes: visitModes || 'both',
      offlineModeEnabled: offlineModeEnabled || '0',
      geofenceEnabled: geofenceEnabled || '0',
      geofenceRadiusM: geofenceRadiusM || '30',
      today: settingsModel.toDateString(),
    });
  } catch (err) { next(err); }
};

exports.taxRates = async (req, res, next) => {
  try {
    const rates = await taxModel.list(null);
    res.render('settings/tax-rates', {
      pageTitle: 'إدارة معدلات الضريبة', active: 'settings',
      rates,
      today: settingsModel.toDateString(),
    });
  } catch (err) { next(err); }
};

exports.setTaxRate = async (req, res, next) => {
  try {
    const { tax_code, rate, effective_from } = req.body;
    await taxModel.setRate({
      taxCode: tax_code,
      rate,
      effectiveFrom: effective_from,
      updatedBy: req.session.user.id,
    });
    req.flash('success', 'تم تحديث معدل الضريبة');
  } catch (err) { req.flash('error', err.message || 'تعذر تحديث معدل الضريبة'); }
  res.redirect('/settings/tax-rates');
};

exports.updateOffline = async (req, res) => {
  try {
    await settingsModel.setSetting(null, {
      key: 'offline_mode_enabled', value: req.body.offline_mode_enabled === '1' ? '1' : '0',
      effectiveFrom: req.body.effective_from, updatedBy: req.session.user.id,
    });
    req.flash('success', 'تم تحديث وضع العمل دون اتصال');
  } catch (err) { req.flash('error', err.message || 'تعذر تحديث إعداد Offline'); }
  res.redirect('/settings');
};

exports.updateGeofence = async (req, res) => {
  try {
    await settingsModel.setSetting(null, {
      key: 'visit_geofence_enabled',
      value: req.body.visit_geofence_enabled === '1' ? '1' : '0',
      effectiveFrom: req.body.effective_from,
      updatedBy: req.session.user.id,
    });
    await settingsModel.setSetting(null, {
      key: 'visit_geofence_radius_m',
      value: String(req.body.visit_geofence_radius_m),
      effectiveFrom: req.body.effective_from,
      updatedBy: req.session.user.id,
    });
    req.flash('success', 'تم تحديث إعداد نطاق زيارة العميل');
  } catch (err) {
    req.flash('error', err.message || 'تعذر تحديث إعداد النطاق');
  }
  res.redirect('/settings');
};

exports.updateVisits = async (req, res) => {
  try {
    const value = String(req.body.visit_modes || '');
    await settingsModel.setSetting(null, {
      key: 'visit_modes', value, effectiveFrom: req.body.effective_from,
      updatedBy: req.session.user.id,
    });
    req.flash('success', 'تم تحديث خيارات الزيارات');
    res.redirect('/settings');
  } catch (err) {
    req.flash('error', err.message || 'تعذر تحديث الإعداد');
    res.redirect('/settings');
  }
};
