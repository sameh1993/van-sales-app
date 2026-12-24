/**
 * زيارات العملاء — كل زيارة بتربط الفاتورة والمرتجع اللي حصلوا فيها.
 */
const { db } = require('./base');
const pool = require('../config/db');
const customerModel = require('./customerModel');
const documentSequenceModel = require('./documentSequenceModel');
const settingsModel = require('./settingsModel');
const dayCloseModel = require('./dayCloseModel');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EARTH_RADIUS_M = 6371000;
const DEFAULT_GEOFENCE_RADIUS_M = 30;

/** خطأ قابل للعرض للمستخدم مع كود HTTP */
function operationalError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.isOperational = true;
  return error;
}

/** المسافة بين إحداثيين بالمتر (Haversine) */
function distanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (degrees) => (Number(degrees) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/** قراءة إعداد تفعيل النطاق ونصف القطر الموحد */
async function geofencePolicy(conn) {
  const enabled = String(await settingsModel.getSetting(conn, 'visit_geofence_enabled') ?? '0') === '1';
  const rawRadius = Number(await settingsModel.getSetting(conn, 'visit_geofence_radius_m'));
  const radiusM = Number.isFinite(rawRadius) && rawRadius >= 10
    ? Math.min(Math.round(rawRadius), 5000)
    : DEFAULT_GEOFENCE_RADIUS_M;
  return { enabled, radiusM };
}

function parseCoordinate(value, min, max, label) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw operationalError(400, 'INVALID_LOCATION', `${label} غير صحيح`);
  }
  return number;
}

/**
 * يتحقق من موقع المندوب مقابل موقع العميل.
 * التفعيل من الإعدادات ووجود إحداثيات للعميل شرط للفرض.
 */
async function checkLocation(conn, customer, location, required) {
  const policy = await geofencePolicy(conn);
  const latitude = parseCoordinate(location?.latitude, -90, 90, 'خط العرض');
  const longitude = parseCoordinate(location?.longitude, -180, 180, 'خط الطول');
  const accuracyM = parseCoordinate(location?.accuracy, 0, 100000, 'دقة الموقع');
  const checkin = { latitude, longitude, accuracyM, distanceM: null };

  const hasCustomerLocation = customer
    && customer.latitude !== null && customer.latitude !== undefined
    && customer.longitude !== null && customer.longitude !== undefined;
  if (!required || !policy.enabled || !hasCustomerLocation) return checkin;

  if (latitude === null || longitude === null) {
    throw operationalError(
      400, 'LOCATION_REQUIRED',
      'لازم تسمح للتطبيق بالوصول لموقعك وأنت قريب من العميل لفتح الزيارة'
    );
  }

  const distance = distanceMeters(
    latitude, longitude, Number(customer.latitude), Number(customer.longitude)
  );
  if (distance > policy.radiusM) {
    throw operationalError(
      422, 'OUTSIDE_GEOFENCE',
      `أنت بعيد عن موقع العميل بحوالي ${Math.round(distance)} متر. المسافة المسموحة ${policy.radiusM} متر. اقترب من العميل وحاول مرة أخرى.`
    );
  }

  checkin.distanceM = Math.round(distance * 100) / 100;
  return checkin;
}

const LIST_SQL = `SELECT v.*, c.name AS customer_name, u.name AS rep_name,
    (c.latitude IS NOT NULL AND c.longitude IS NOT NULL) AS customer_has_location,
    (SELECT COUNT(*) FROM invoices inv WHERE inv.visit_id = v.id AND inv.status IN ('draft','active')) AS invoice_count,
    (SELECT COUNT(*) FROM invoice_returns ir WHERE ir.visit_id = v.id AND ir.status IN ('draft','active')) AS return_count
  FROM visits v
  JOIN customers c ON c.id = v.customer_id
  JOIN reps r ON r.id = v.rep_id
  JOIN users u ON u.id = r.user_id`;

async function list({ repId = null, repIds = null, status = null, type = null, from = null, to = null, limit = 100 } = {}, conn) {
  const where = [];
  const params = [];

  if (repId) { where.push('v.rep_id = ?'); params.push(repId); }
  if (repIds !== null && repIds !== undefined) {
    if (!repIds.length) where.push('1=0');
    else { where.push('v.rep_id IN (?)'); params.push(repIds); }
  }
  if (status) { where.push('v.status = ?'); params.push(status); }
  if (type) { where.push('v.visit_type = ?'); params.push(type); }
  if (from) { where.push('COALESCE(v.scheduled_for, TIMESTAMP(v.visit_date)) >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('COALESCE(v.scheduled_for, TIMESTAMP(v.visit_date)) < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(`${to} 00:00:00`); }

  const sql = LIST_SQL
    + (where.length ? ' WHERE ' + where.join(' AND ') : '')
    + ' ORDER BY COALESCE(v.scheduled_for, TIMESTAMP(v.visit_date)) DESC, v.id DESC LIMIT ?';
  params.push(Math.min(Math.max(Number(limit) || 100, 1), 200));

  const [rows] = await db(conn).query(sql, params);
  return rows;
}

async function findDetail(id, conn) {
  const [rows] = await db(conn).query(
    `${LIST_SQL} WHERE v.id = ?`, [id]
  );
  return rows[0] || null;
}

/** الزيارة مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM visits WHERE id = ? FOR UPDATE', [id]
  );
  return rows[0] || null;
}

/** زيارة مفتوحة لنفس المندوب والعميل في نفس اليوم (لو موجودة) */
/** زيارة مفتوحة لنفس المندوب (أي عميل) — 1.12.1 */
async function findOpenByRep(repId, conn, excludeVisitId = null) {
  const params = [repId];
  let extra = '';
  if (excludeVisitId) { extra = ' AND id <> ?'; params.push(Number(excludeVisitId)); }
  const [rows] = await db(conn).query(
    `SELECT id, visit_no, customer_id FROM visits
     WHERE rep_id = ? AND status = 'open'${extra}
     ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    params
  );
  return rows[0] || null;
}

/** تاريخ اليوم من الدورة نفسها */
async function currentDate(conn) {
  const [rows] = await db(conn).query('SELECT CURDATE() AS d');
  return rows[0].d;
}

/** تحديد نوع الزيارة تلقائياً من خط توزيع اليوم: إذا كان العميل على خط توزيع نشط لليوم الحالي → 'scheduled'، وإلا → 'unscheduled' */
async function resolveVisitType(customerId, conn) {
  const todayWeekday = new Date().getDay(); // 0=الأحد .. 6=السبت
  const [rows] = await db(conn).query(
    `SELECT dr.id FROM distribution_routes dr
     JOIN distribution_route_customers drc ON drc.distribution_route_id = dr.id
     WHERE dr.is_active = 1 AND dr.weekday = ? AND drc.customer_id = ?
     LIMIT 1`,
    [todayWeekday, customerId]
  );
  return rows.length > 0 ? 'scheduled' : 'unscheduled';
}

async function insert({
  visitNo, repId, customerId, visitDate, visitType = null, scheduledFor = null,
  status = 'open', clientUuid = null, notes, userId, isUrgent = false, checkin = null,
}, conn) {
  // تحديد نوع الزيارة تلقائياً من خط توزيع اليوم إذا لم يتم تحديده صراحة
  if (!visitType && customerId) {
    visitType = await resolveVisitType(customerId, conn);
  }
  if (!visitType) visitType = 'unscheduled';

  const [result] = await db(conn).query(
    `INSERT INTO visits (visit_no, rep_id, customer_id, visit_date, visit_type, scheduled_for,
       status, client_uuid, is_urgent, notes, created_by,
       checkin_latitude, checkin_longitude, checkin_accuracy_m, checkin_distance_m)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      visitNo, repId, customerId, visitDate, visitType, scheduledFor, status, clientUuid,
      isUrgent ? 1 : 0, notes || null, userId || null,
      checkin?.latitude ?? null, checkin?.longitude ?? null,
      checkin?.accuracyM ?? null, checkin?.distanceM ?? null,
    ]
  );
  return result.insertId;
}

async function markCompleted(id, userId, conn) {
  await db(conn).query(
    "UPDATE visits SET status='completed', closed_at=NOW(), completed_by=? WHERE id=? AND status='open'",
    [userId || null, id]
  );
}

async function markCancelled(id, conn) {
  await db(conn).query(
    "UPDATE visits SET status='cancelled', closed_at=NOW() WHERE id=? AND status IN ('open','scheduled')", [id]
  );
}

/** فواتير الزيارة */
async function invoices(visitId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name AS customer_name, p.name AS promotion_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     LEFT JOIN promotions p ON p.id = inv.promotion_id
     WHERE inv.visit_id = ?
     ORDER BY inv.id DESC`,
    [visitId]
  );
  return rows;
}

/** مرتجعات الزيارة */
async function returns(visitId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ir.*, inv.invoice_no, inv.invoice_date,
            inv.grand_total AS invoice_grand_total,
            inv.returned_amount AS invoice_returned_amount,
            inv.paid_amount AS invoice_paid_amount,
            inv.remaining_amount AS invoice_remaining_amount,
            inv.payment_status AS invoice_payment_status
     FROM invoice_returns ir
     JOIN invoices inv ON inv.id = ir.invoice_id
     WHERE ir.visit_id = ?
     ORDER BY ir.id DESC`,
    [visitId]
  );
  return rows;
}

module.exports = {
  list,
  findDetail,
  findForUpdate,
  findOpenByRep,
  currentDate,
  insert,
  markCompleted,
  markCancelled,
  invoices,
  returns,

  // ── منطق الزيارة (نُقل من services/visitService.js) ─────────

  /** يمنع فتح زيارة جديدة إذا كانت هناك زيارة مفتوحة لنفس المندوب/العميل/اليوم */
  async ensureOpenVisit(conn, { repId, customerId, visitDate, userId, notes, clientUuid = null, checkin = null }) {
    const visitModes = await settingsModel.getSetting(conn, 'visit_modes') || 'both';
    if (!['both', 'unscheduled_only'].includes(visitModes)) throw new Error('الزيارات غير المجدولة موقوفة من إعدادات النظام');
    const date = visitDate || await currentDate(conn);
    await dayCloseModel.assertDayOpen({ repId, date, conn });
    const existing = await findOpenByRep(repId, conn);
    if (existing) {
      throw operationalError(409, 'VISIT_ALREADY_OPEN', `يوجد زيارة مفتوحة لهذا المندوب بالفعل (رقم الزيارة: ${existing.visit_no}). أغلقها أو ألغها أولاً.`);
    }

    const visitNo = await documentSequenceModel.nextNumber(conn, 'VIS');
    const id = await insert(
      { visitNo, repId, customerId, visitDate: date, notes, userId, clientUuid, checkin },
      conn
    );
    return { id, created: true };
  },

  /** فتح زيارة جديدة (أو إرجاع زيارة مفتوحة موجودة لنفس اليوم) */
  async create({ repId, userId, customerId, visitDate, notes, clientUuid, location = null, requireLocation = false }) {
    const visitModes = await settingsModel.getSetting(null, 'visit_modes') || 'both';
    if (!['both', 'unscheduled_only'].includes(visitModes)) throw new Error('الزيارات غير المجدولة موقوفة من إعدادات النظام');
    if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب الزيارة غير صالح');
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const existingRequest = await module.exports.findByClientUuid(clientUuid, conn);
      if (existingRequest) {
        if (Number(existingRequest.rep_id) !== Number(repId) || Number(existingRequest.customer_id) !== Number(customerId)) {
          throw new Error('مفتاح الطلب مستخدم لزيارة أخرى');
        }
        await conn.commit();
        return { id: Number(existingRequest.id), created: false, status: existingRequest.status };
      }

      const customer = await customerModel.findActiveById(customerId, repId, conn);
      if (!customer) throw new Error('العميل غير موجود أو غير مفعل');
      const checkin = await checkLocation(conn, customer, location, requireLocation);

      const result = await module.exports.ensureOpenVisit(conn, {
        repId,
        customerId,
        visitDate: visitDate || null,
        userId,
        clientUuid,
        notes,
        checkin,
      });

      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async findByClientUuid(clientUuid, conn) {
    if (!clientUuid) return null;
    const [rows] = await db(conn).query(
      'SELECT id,visit_no,rep_id,customer_id,status FROM visits WHERE client_uuid=?', [clientUuid]
    );
    return rows[0] || null;
  },

  async scheduleOptions(allowedRepIds) {
    const repParams = [];
    let repWhere = '';
    if (Array.isArray(allowedRepIds)) {
      if (!allowedRepIds.length) return { reps: [], customers: [] };
      repWhere = ' AND r.id IN (?)';
      repParams.push(allowedRepIds);
    }
    const [reps] = await db(null).query(
      `SELECT r.id AS rep_id,u.name AS rep_name FROM reps r JOIN users u ON u.id=r.user_id
       WHERE r.is_active=1 AND u.is_active=1${repWhere} ORDER BY u.name`, repParams
    );
    let customerScope = '';
    const customerParams = [];
    if (Array.isArray(allowedRepIds)) {
      if (allowedRepIds.length) {
        customerScope = ' AND (c.default_rep_id IN (?) OR r.rep_id IN (?) OR (c.default_rep_id IS NULL AND c.route_id IS NULL))';
        customerParams.push(allowedRepIds, allowedRepIds);
      } else {
        customerScope = ' AND 1=0';
      }
    }
    const [customers] = await db(null).query(
      `SELECT c.id, c.name, c.default_rep_id, c.route_id,
              (c.latitude IS NOT NULL AND c.longitude IS NOT NULL) AS has_location
         FROM customers c LEFT JOIN routes r ON r.id=c.route_id
        WHERE c.is_active=1${customerScope}
        ORDER BY c.name LIMIT 500`, customerParams
    );
    return { reps, customers };
  },

  /** إنشاء موعد بواسطة مدير المبيعات أو مشرف ضمن نطاق مناديبه. */
  async createScheduled({ repId, customerId, scheduledFor, notes, userId, allowedRepIds, clientUuid }) {
    const visitModes = await settingsModel.getSetting(null, 'visit_modes') || 'both';
    if (!['both', 'scheduled_only'].includes(visitModes)) throw new Error('الزيارات المجدولة موقوفة من إعدادات النظام');
    const rep = Number(repId);
    const customer = Number(customerId);
    const when = String(scheduledFor || '').replace('T', ' ');
    if (!Number.isSafeInteger(rep) || rep < 1) throw new Error('اختر مندوبًا صحيحًا');
    if (!Number.isSafeInteger(customer) || customer < 1) throw new Error('اختر عميلًا صحيحًا');
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(when)) throw new Error('موعد الزيارة غير صحيح');
    if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب الزيارة غير صالح');
    if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(rep)) throw new Error('المندوب خارج نطاق صلاحيتك');

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const replay = await module.exports.findByClientUuid(clientUuid, conn);
      if (replay) {
        if (Number(replay.rep_id) !== rep || Number(replay.customer_id) !== customer) throw new Error('مفتاح الطلب مستخدم لزيارة أخرى');
        await conn.commit();
        return { id: Number(replay.id), visitNo: replay.visit_no, status: replay.status, replay: true };
      }
      const [[activeRep]] = await db(conn).query(
        'SELECT id FROM reps WHERE id=? AND is_active=1 FOR UPDATE', [rep]
      );
      const [[activeCustomer]] = await db(conn).query(
        `SELECT c.id,c.default_rep_id,c.route_id,r.rep_id AS route_rep_id
         FROM customers c LEFT JOIN routes r ON r.id=c.route_id
         WHERE c.id=? AND c.is_active=1 FOR UPDATE`, [customer]
      );
      if (!activeRep || !activeCustomer) throw new Error('المندوب أو العميل غير موجود أو غير مفعّل');
      await dayCloseModel.assertDayOpen({ repId: rep, date: when.slice(0, 10), conn });
      const customerRepId = activeCustomer.route_rep_id || activeCustomer.default_rep_id;
      if (customerRepId && Number(customerRepId) !== rep) throw new Error('العميل ليس على خط سير/عهدة هذا المندوب');
      const [[now]] = await db(conn).query("SELECT DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i') AS current_stamp");
      if (when < String(now.current_stamp).slice(0, 16)) throw new Error('موعد الزيارة لا يمكن أن يكون في الماضي');
      const visitNo = await documentSequenceModel.nextNumber(conn, 'VIS');
      const id = await insert({
        visitNo, repId: rep, customerId: customer, visitDate: null,
        visitType: 'scheduled', scheduledFor: when, status: 'scheduled',
        notes: String(notes || '').trim().slice(0, 255) || null, userId, clientUuid,
      }, conn);
      await conn.commit();
      return { id, visitNo, status: 'scheduled', scheduledFor: when };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async startScheduled({ visitId, repId, userId, location = null, requireLocation = false }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const visit = await findForUpdate(visitId, conn);
      if (!visit || Number(visit.rep_id) !== Number(repId)) throw new Error('الزيارة المجدولة غير موجودة للمندوب');
      if (visit.status !== 'scheduled') throw new Error('الزيارة ليست في حالة مجدولة');
      await dayCloseModel.assertDayOpen({ repId: visit.rep_id, conn });
      const customer = await customerModel.findLocationById(visit.customer_id, conn);
      const existingOpen = await findOpenByRep(visit.rep_id, conn, visit.id);
      if (existingOpen) {
        throw operationalError(409, 'VISIT_ALREADY_OPEN', `يوجد زيارة مفتوحة لهذا المندوب بالفعل (رقم الزيارة: ${existingOpen.visit_no}). أغلقها أو ألغها أولًا.`);
      }
      const checkin = await checkLocation(conn, customer, location, requireLocation);
      const [result] = await db(conn).query(
        `UPDATE visits SET status='open', visit_date=CURDATE(),
           checkin_latitude=?, checkin_longitude=?, checkin_accuracy_m=?, checkin_distance_m=?
         WHERE id=? AND status='scheduled'`,
        [checkin.latitude, checkin.longitude, checkin.accuracyM, checkin.distanceM, visit.id]
      );
      if (!result.affectedRows) throw new Error('تعذر بدء الزيارة');
      await conn.commit();
      return { id: Number(visit.id), status: 'open', visitDate: await currentDate(null) };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async reschedule({ visitId, scheduledFor, allowedRepIds }) {
    const when = String(scheduledFor || '').replace('T', ' ');
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(when)) throw new Error('موعد الزيارة غير صحيح');
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const visit = await findForUpdate(visitId, conn);
      if (!visit || visit.visit_type !== 'scheduled' || visit.status !== 'scheduled') throw new Error('لا يمكن تعديل موعد الزيارة بعد بدئها');
      if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(Number(visit.rep_id))) throw new Error('الزيارة خارج نطاق صلاحيتك');
      await dayCloseModel.assertDayOpen({ repId: visit.rep_id, date: when.slice(0, 10), conn });
      const [[oldDate]] = await db(conn).query(
        "SELECT DATE_FORMAT(scheduled_for, '%Y-%m-%d') AS d FROM visits WHERE id=?", [visit.id]
      );
      if (oldDate && oldDate.d) {
        await dayCloseModel.assertDayOpen({ repId: visit.rep_id, date: oldDate.d, conn });
      }
      const [[now]] = await db(conn).query("SELECT DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i') AS current_stamp");
      if (when < now.current_stamp) throw new Error('موعد الزيارة لا يمكن أن يكون في الماضي');
      await db(conn).query('UPDATE visits SET scheduled_for=? WHERE id=? AND status=\'scheduled\'', [when, visit.id]);
      await conn.commit();
      return { id: Number(visit.id), scheduledFor: when };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** إقفال الزيارة (open → completed) — ذرية بالكامل في معاملة واحدة.
   * كل الأثر التشغيلي والمالي (فواتير، تحصيل، مرتجعات) يُرحّل داخل نفس المعاملة.
   * إذا فشل أي جزء، تُعاد كل sesuatu إلى الحالة السابقة (rollback).
   */
  async close({ visitId, repId, userId, allowedRepIds, requireUrgent = false }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const visit = await findForUpdate(visitId, conn);
      if (!visit) throw new Error('الزيارة غير موجودة');
      if (requireUrgent && !visit.is_urgent) throw new Error('الزيارة العاجلة غير موجودة');
      if (repId && Number(visit.rep_id) !== Number(repId)) throw new Error('هذه الزيارة مخصصة لمندوب آخر');
      if (allowedRepIds !== null && (!allowedRepIds || !allowedRepIds.includes(Number(visit.rep_id)))) {
        throw new Error('ليس لديك صلاحية على هذه الزيارة');
      }
      if (visit.status === 'completed') {
        if (requireUrgent) throw new Error('الزيارة العاجلة تم تنفيذها أو إلغاؤها بالفعل');
        await conn.commit();
        return { id: Number(visit.id), status: 'completed', alreadyClosed: true };
      }
      if (visit.status !== 'open') throw new Error('ابدأ الزيارة المجدولة قبل إقفالها');
      await dayCloseModel.assertDayOpen({
        repId: visit.rep_id,
        date: visit.visit_date || await dayCloseModel.currentDate(conn),
        conn,
      });

      // تأجيل كل أثر تشغيلي ومالي إلى هذه المعاملة الواحدة.
      const invoiceModel = require('./invoiceModel');
      const collectionModel = require('./collectionModel');
      const invoiceReturnModel = require('./invoiceReturnModel');
      await invoiceModel.postDraftsForVisit(conn, visit, userId);
      await collectionModel.postDraftsForVisit(conn, visit, userId);
      await invoiceReturnModel.postDraftsForVisit(conn, visit, userId);
      await markCompleted(visit.id, userId, conn);
      await conn.commit();
      return { id: Number(visit.id), status: 'completed', alreadyClosed: false };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** مناديب يمكن تكليفهم حسب نطاق الصلاحية */
  async urgentAssignmentReps(allowedRepIds) {
    if (Array.isArray(allowedRepIds) && !allowedRepIds.length) return [];
    const params = [];
    let scope = '';
    if (Array.isArray(allowedRepIds)) {
      scope = ' AND r.id IN (?)';
      params.push(allowedRepIds);
    }
    const [rows] = await db(null).query(
      `SELECT r.id AS rep_id, u.name AS rep_name
       FROM reps r JOIN users u ON u.id=r.user_id
       WHERE r.is_active=1 AND u.is_active=1${scope}
       ORDER BY u.name`, params,
    );
    return rows;
  },

  /** عملاء نشطون يمكن للمندوب المستهدف خدمتهم */
  async urgentAssignmentCustomers(repId) {
    const [rows] = await db(null).query(
      `SELECT c.id, c.name FROM customers c
       LEFT JOIN routes r ON r.id=c.route_id
       WHERE c.is_active=1 AND (c.default_rep_id=? OR r.rep_id=? OR (c.default_rep_id IS NULL AND c.route_id IS NULL))
       ORDER BY c.name`, [repId, repId],
    );
    return rows;
  },

  /** قائمة الإدارة محكومة بنطاق المندوبين المسموح */
  async urgentManagedList(allowedRepIds) {
    if (Array.isArray(allowedRepIds) && !allowedRepIds.length) return [];
    const params = [];
    let scope = '';
    if (Array.isArray(allowedRepIds)) {
      scope = ' AND v.rep_id IN (?)';
      params.push(allowedRepIds);
    }
    const [rows] = await db(null).query(
      `SELECT v.id,v.visit_no,v.rep_id,v.customer_id,v.visit_date,v.status,v.notes,
              v.created_at,v.closed_at,v.completed_by,c.name AS customer_name,
              u.name AS rep_name, creator.name AS assigned_by_name, finisher.name AS completed_by_name
       FROM visits v
       JOIN customers c ON c.id=v.customer_id
       JOIN reps r ON r.id=v.rep_id JOIN users u ON u.id=r.user_id
       LEFT JOIN users creator ON creator.id=v.created_by
       LEFT JOIN users finisher ON finisher.id=v.completed_by
       WHERE v.is_urgent=1${scope}
       ORDER BY (v.status='open') DESC,v.visit_date DESC,v.id DESC LIMIT 100`, params,
    );
    return rows;
  },

  /** إنشاء تكليف عاجل داخل معاملة وبعد التحقق من نطاق المشرف */
  async createUrgent({ repId, customerId, notes, userId, allowedRepIds }) {
    const visitModes = await settingsModel.getSetting(null, 'visit_modes') || 'both';
    if (!['both', 'unscheduled_only'].includes(visitModes)) throw new Error('الزيارات غير المجدولة والعاجلة موقوفة من إعدادات النظام');
    const rep = Number(repId);
    const customer = Number(customerId);
    const memo = String(notes || '').trim();
    if (!Number.isSafeInteger(rep) || rep < 1) throw new Error('اختر مندوبًا صحيحًا');
    if (!Number.isSafeInteger(customer) || customer < 1) throw new Error('اختر عميلًا صحيحًا');
    if (memo.length < 5 || memo.length > 255) throw new Error('اكتب سبب الزيارة العاجلة (من 5 إلى 255 حرفًا)');
    if (!Array.isArray(allowedRepIds) && allowedRepIds !== null) throw new Error('نطاق تكليف المندوب غير محدد');
    if (Array.isArray(allowedRepIds) && !allowedRepIds.includes(rep)) throw new Error('المندوب خارج نطاق صلاحيتك');

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[activeRep]] = await conn.query(
        `SELECT r.id FROM reps r JOIN users u ON u.id=r.user_id
         WHERE r.id=? AND r.is_active=1 AND u.is_active=1 FOR UPDATE`, [rep],
      );
      if (!activeRep) throw new Error('المندوب غير موجود أو غير مفعل');
      await dayCloseModel.assertDayOpen({ repId: rep, conn });

      const [[activeCustomer]] = await db(conn).query(
        `SELECT c.id,c.default_rep_id,c.route_id,r.rep_id AS route_rep_id
         FROM customers c LEFT JOIN routes r ON r.id=c.route_id
         WHERE c.id=? AND c.is_active=1 FOR UPDATE`, [customer],
      );
      if (!activeCustomer) throw new Error('العميل غير مفعّل');
      const customerRepId = activeCustomer.route_rep_id || activeCustomer.default_rep_id;
      if (customerRepId && Number(customerRepId) !== rep) {
        throw new Error('العميل ليس على خط سير/عهدة هذا المندوب');
      }

      const visitDate = await currentDate(conn);
      const visitNo = await documentSequenceModel.nextNumber(conn, 'VIS');
      const id = await insert({
        visitNo, repId: rep, customerId: customer, visitDate, notes: memo,
        userId, isUrgent: true,
      }, conn);
      await conn.commit();
      return { id, visitNo, visitDate };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** قائمة المهام المفتوحة المخصصة للمندوب الحالي فقط */
  async urgentForRep(repId) {
    const [rows] = await db(null).query(
      `SELECT v.id,v.visit_no,v.customer_id,v.visit_date,v.notes,v.status,c.name AS customer_name
       FROM visits v JOIN customers c ON c.id=v.customer_id
       WHERE v.is_urgent=1 AND v.rep_id=? AND v.status='open'
       ORDER BY v.visit_date ASC,v.id ASC`, [repId],
    );
    return rows;
  },

  /** إكمال زيارة عاجلة لا يقبل إلا المندوب المكلف نفسه */
  async completeUrgent({ visitId, repId, userId }) {
    return module.exports.close({ visitId, repId, userId, allowedRepIds: [Number(repId)], requireUrgent: true });
  },

  /** إلغاء زيارة مفتوحة — ممنوع لو فيها فواتير أو مرتجعات نشطة */
  async cancel({ visitId, repId, allowedRepIds }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const visit = await findForUpdate(visitId, conn);
      if (!visit) throw new Error('الزيارة غير موجودة');
      if (allowedRepIds !== null && (!allowedRepIds || !allowedRepIds.includes(Number(visit.rep_id)))) {
        throw new Error('ليس لديك صلاحية على هذه الزيارة');
      }
      if (!['open', 'scheduled'].includes(visit.status)) throw new Error('الزيارة مش مفتوحة');
      await dayCloseModel.assertDayOpen({
        repId: visit.rep_id,
        date: visit.visit_date || visit.scheduled_for || await dayCloseModel.currentDate(conn),
        conn,
      });

      const [visitInvoices, visitReturns] = await Promise.all([
        invoices(visit.id, conn),
        returns(visit.id, conn),
      ]);

      const [[receiptCount]] = await db(conn).query(
        "SELECT COUNT(*) AS count FROM customer_receipts WHERE visit_id=? AND status<>'cancelled'", [visit.id]
      );
      if (visitInvoices.some((inv) => inv.status !== 'cancelled')
        || visitReturns.some((r) => r.status !== 'cancelled') || Number(receiptCount.count) > 0) {
        throw new Error('الزيارة فيها فاتورة أو مرتجع، ماينفعش تتلغي');
      }

      await markCancelled(visit.id, conn);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  /** بيانات شاشة الزيارة الجديدة: عملاء نشطين + زيارات مفتوحة للمندوب */
  async formData(repId) {
    const [customers, openVisits, today] = await Promise.all([
      customerModel.findActiveForSale(repId),
      list({ repId, status: 'open' }),
      currentDate(null),
    ]);
    return { customers, openVisits, today };
  },

  /** تفاصيل زيارة + الفواتير والمرتجعات المرتبطة بيها */
  async detail(id) {
    const visit = await findDetail(id);
    if (!visit) return null;
    const policy = await geofencePolicy(null);

    const [visitInvoices, visitReturns, visitReceipts] = await Promise.all([
      invoices(id),
      returns(id),
      db(null).query(
        `SELECT cr.id,cr.receipt_no,cr.amount,cr.status,cr.receipt_date,cr.notes,
                COALESCE(SUM(ra.amount),0) AS allocated_amount
         FROM customer_receipts cr LEFT JOIN receipt_allocations ra ON ra.receipt_id=cr.id
         WHERE cr.visit_id=? GROUP BY cr.id ORDER BY cr.id DESC`, [id]
      ).then(([rows]) => rows),
    ]);
    const [openInvoices] = await Promise.all([
      require('./collectionModel').openInvoices(visit.customer_id, visit.rep_id, id),
    ]);
    const [returnableLines] = await db(null).query(
      `SELECT inv.id AS invoice_id, inv.invoice_no, inv.invoice_date,
              inv.grand_total AS invoice_grand_total,
              inv.returned_amount AS invoice_returned_amount,
              inv.paid_amount AS invoice_paid_amount,
              inv.remaining_amount AS invoice_remaining_amount,
              inv.payment_status AS invoice_payment_status,
              ii.id AS invoice_item_id, ii.item_id, i.name,
              ii.qty, ii.sale_unit, ii.unit_price, ii.line_total, ii.is_bonus,
              COALESCE((SELECT SUM(iri.qty) FROM invoice_return_items iri
                JOIN invoice_returns ir ON ir.id=iri.invoice_return_id
                WHERE iri.invoice_item_id=ii.id AND ir.status IN ('active','draft')),0) AS returned_qty,
              GREATEST(ii.qty-COALESCE((SELECT SUM(iri.qty) FROM invoice_return_items iri
                JOIN invoice_returns ir ON ir.id=iri.invoice_return_id
                WHERE iri.invoice_item_id=ii.id AND ir.status IN ('active','draft')),0),0) AS remaining_qty
       FROM invoices inv JOIN invoice_items ii ON ii.invoice_id=inv.id JOIN items i ON i.id=ii.item_id
       WHERE inv.customer_id=? AND inv.rep_id=?
         AND (inv.status='active' OR (inv.status='draft' AND inv.visit_id=?))
       ORDER BY inv.invoice_date DESC,inv.id DESC,ii.id`, [visit.customer_id, visit.rep_id, id]
    );

    // جلب سطور الأصناف لكل فاتورة ومرتجع مرتبط بالزيارة
    for (const inv of visitInvoices) {
      inv.lines = await module.exports.getInvoiceLines(inv.id, null);
    }
    for (const ret of visitReturns) {
      ret.lines = await module.exports.getReturnLines(ret.id, null);
    }
    for (const rec of visitReceipts) {
      rec.allocations = await module.exports.getReceiptAllocations(rec.id, null);
    }

    return {
      visit, invoices: visitInvoices, returns: visitReturns, receipts: visitReceipts,
      openInvoices, returnableLines,
      location: {
        required: policy.enabled && !!Number(visit.customer_has_location || 0),
        radiusM: policy.radiusM,
      },
    };
  },

  /** سطور أصناف فاتورة لعرضها في صفحة الزيارة */
  async getInvoiceLines(invoiceId, conn) {
    const [rows] = await db(conn).query(
      `SELECT ii.id, ii.item_id, i.name AS item_name, ii.qty, ii.sale_unit, ii.unit_price,
              ii.discount, ii.line_total, ii.tax_rate, ii.tax_total, ii.is_bonus
       FROM invoice_items ii JOIN items i ON i.id = ii.item_id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`,
      [invoiceId]
    );
    return rows;
  },

  /** سطور أصناف مرتجع لعرضها في صفحة الزيارة */
  async getReturnLines(returnId, conn) {
    const [rows] = await db(conn).query(
      `SELECT iri.id, iri.invoice_item_id, iri.item_id, i.name AS item_name, iri.qty, iri.unit_price, iri.line_total
       FROM invoice_return_items iri JOIN items i ON i.id = iri.item_id
       WHERE iri.invoice_return_id = ?
       ORDER BY iri.id`,
      [returnId]
    );
    return rows;
  },

  /** توزيعات التحصيل لعرضها وتعبئتها عند التعديل في صفحة الزيارة */
  async getReceiptAllocations(receiptId, conn) {
    const [rows] = await db(conn).query(
      `SELECT ra.invoice_id, ra.amount, inv.invoice_no
       FROM receipt_allocations ra
       JOIN invoices inv ON inv.id = ra.invoice_id
       WHERE ra.receipt_id = ?
       ORDER BY ra.id`,
      [receiptId]
    );
    return rows;
  },

  /** إعدادات التحقق الجغرافي الحالية (للـ API) */
  /** إعادة استخدام زيارة مفتوحة (غير مستخدم في API) */
  geofencePolicy,
  distanceMeters,
};
