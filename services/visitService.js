/**
 * خدمة الزيارات.
 *
 * الزيارة بتتفتح لمندوب عند عميل، وأثناءها بتتسجل الفواتير والمرتجعات.
 * لو الفاتورة أو المرتجع اتعملوا من غير ما يختاروا زيارة، بنستخدم
 * الزيارة المفتوحة لنفس المندوب والعميل في نفس اليوم، ولو مفيش بنفتح واحدة.
 */
const pool = require('../config/db');
const visitModel = require('../models/visitModel');
const customerModel = require('../models/customerModel');
const { nextNumber } = require('./numbering');

/** يجيب زيارة مفتوحة لنفس المندوب/العميل/اليوم أو يفتح واحدة جديدة */
async function ensureOpenVisit(conn, { repId, customerId, visitDate, userId, notes }) {
  const date = visitDate || await visitModel.currentDate(conn);
  const existing = await visitModel.findOpenByRepCustomer(repId, customerId, date, conn);
  if (existing) return { id: existing.id, created: false };

  const visitNo = await nextNumber(conn, 'VIS');
  const id = await visitModel.insert(
    { visitNo, repId, customerId, visitDate: date, notes, userId },
    conn
  );
  return { id, created: true };
}

/** فتح زيارة جديدة (أو إرجاع زيارة مفتوحة موجودة لنفس اليوم) */
async function create({ repId, userId, customerId, visitDate, notes }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const customer = await customerModel.findActiveById(customerId, conn);
    if (!customer) throw new Error('العميل غير موجود أو غير مفعل');

    const result = await ensureOpenVisit(conn, {
      repId,
      customerId,
      visitDate: visitDate || null,
      userId,
      notes,
    });

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** قفل الزيارة (open → completed) */
async function close({ visitId, repId, userRole }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const visit = await visitModel.findForUpdate(visitId, conn);
    if (!visit) throw new Error('الزيارة غير موجودة');
    if (userRole === 'rep' && visit.rep_id !== repId) {
      throw new Error('ليس لديك صلاحية على هذه الزيارة');
    }
    if (visit.status !== 'open') throw new Error('الزيارة مش مفتوحة');

    await visitModel.markCompleted(visit.id, conn);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** إلغاء زيارة مفتوحة — ممنوع لو فيها فواتير أو مرتجعات نشطة */
async function cancel({ visitId, repId, userRole }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const visit = await visitModel.findForUpdate(visitId, conn);
    if (!visit) throw new Error('الزيارة غير موجودة');
    if (userRole === 'rep' && visit.rep_id !== repId) {
      throw new Error('ليس لديك صلاحية على هذه الزيارة');
    }
    if (visit.status !== 'open') throw new Error('الزيارة مش مفتوحة');

    const [invoices, returns] = await Promise.all([
      visitModel.invoices(visit.id, conn),
      visitModel.returns(visit.id, conn),
    ]);

    if (invoices.some((inv) => inv.status === 'active') || returns.some((r) => r.status === 'active')) {
      throw new Error('الزيارة فيها فاتورة أو مرتجع، ماينفعش تتلغي');
    }

    await visitModel.markCancelled(visit.id, conn);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** بيانات شاشة الزيارة الجديدة: عملاء نشطين + زيارات مفتوحة للمندوب */
async function formData(repId) {
  const [customers, openVisits, today] = await Promise.all([
    customerModel.findActiveForSale(),
    visitModel.list({ repId, status: 'open' }),
    visitModel.currentDate(null),
  ]);
  return { customers, openVisits, today };
}

/** تفاصيل زيارة + الفواتير والمرتجعات المرتبطة بيها */
async function detail(id) {
  const visit = await visitModel.findDetail(id);
  if (!visit) return null;

  const [invoices, returns] = await Promise.all([
    visitModel.invoices(id),
    visitModel.returns(id),
  ]);
  return { visit, invoices, returns };
}

module.exports = { ensureOpenVisit, create, close, cancel, formData, detail };
