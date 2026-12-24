/**
 * محرك المزامنة الموحد (Sync Engine) لتطبيق المندوب.
 * يدير طابور المزامنة المحلي في IndexedDB للعمليات: فواتير، مرتجعات، تحصيلات.
 * المعالجة بترتيب وقت الإنشاء (الأقدم أولًا)، مع دعم إعادة المحاولة اليدوية دون حد أقصى.
 */
import { listQueue, updateQueue, enqueueInvoice } from './offlineStore';
import http from './http';

const STATUS_PENDING = 'pending';
const STATUS_SYNCED = 'synced';
const STATUS_FAILED = 'failed';
const STATUS_REVIEW = 'needs_review';

let isProcessing = false;

/**
 * معالجة جميع العمليات المعلقة في الطابور بترتيب الإنشاء.
 * تُستدعى تلقائيًا عند حدث `online` أو يدويًا عبر زر "مزامنة الآن".
 */
async function processQueue(notify = () => {}) {
  if (isProcessing) return;
  if (!navigator.onLine) {
    notify('لا يوجد اتصال بالشبكة');
    return [];
  }

  isProcessing = true;
  const results = [];

  try {
    const queue = await listQueue();
    const pending = queue.filter(
      (entry) => entry.status === STATUS_PENDING || entry.status === STATUS_FAILED
    );

    // ترتيب حسب وقت الإنشاء (الأقدم أولًا)
    pending.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    for (const entry of pending) {
      const updated = { ...entry, status: 'syncing' };
      await updateQueue(updated);
      notify(`جاري مزامنة ${entry.type} #${entry.client_uuid}...`);

      try {
        const response = await sendOperation(entry);
        await updateQueue({
          ...entry,
          status: STATUS_SYNCED,
          syncedAt: Date.now(),
          error: null
        });
        results.push({ client_uuid: entry.client_uuid, type: entry.type, status: STATUS_SYNCED });
        notify('تم المزامنة بنجاح');
      } catch (err) {
        const data = err.response ? err.response.data : {};
        const status = data.code === 'REVIEW_REQUIRED' || err.response?.status === 409
          ? STATUS_REVIEW
          : STATUS_FAILED;
        await updateQueue({
          ...entry,
          status,
          syncedAt: status === STATUS_SYNCED ? Date.now() : undefined,
          error: data.error || err.message || 'تعذر المزامنة'
        });
        results.push({ client_uuid: entry.client_uuid, type: entry.type, status });
        notify(status === STATUS_REVIEW ? 'فاتورة تحتاج مراجعة' : 'تعذر مزامنة عملية محفوظة محليًا');
      }
    }
  } finally {
    isProcessing = false;
  }

  return results;
}

/**
 * إرسال عملية إلى نقطة API المقابلة بناءً على نوعها.
 * يستخدم client_uuid لضمان عدم التكرار (idempotency) على السيرفر.
 */
async function sendOperation(entry) {
  const { type, payload } = entry;

  switch (type) {
    case 'invoice':
      return await http.post('/invoices', payload);
    case 'collection':
      return await http.post(`/visits/${payload.visit_id}/collections`, payload);
    case 'return':
      return await http.post(`/visits/${payload.visit_id}/returns`, payload);
    default:
      throw new Error(`نوع عملية غير مدعوم: ${type}`);
  }
}

/**
 * إضافة عملية جديدة إلى طابور المزامنة.
 */
async function enqueueOperation(operation) {
  const entry = {
    client_uuid: operation.client_uuid,
    type: operation.type,
    payload: operation.payload,
    status: STATUS_PENDING,
    createdAt: Date.now(),
    error: null
  };
  return await enqueueInvoice(entry);
}

/**
 * الحصول على جميع العمليات في الطابور.
 */
async function getQueue() {
  return await listQueue();
}

/**
 * تحديث إدخال في الطابور (للتعديل اليدوي أو إعادة المحاولة).
 */
async function updateEntry(entry) {
  return await updateQueue(entry);
}

/**
 * استماع لحدث عودة الشبكة وتشغيل المزامنة تلقائيًا.
 */
function setupOnlineListener(notify = () => {}) {
  if (typeof window === 'undefined') return;

  const handleOnline = () => {
    processQueue(notify);
  };

  window.addEventListener('online', handleOnline);
  return () => window.removeEventListener('online', handleOnline);
}

export {
  processQueue,
  sendOperation,
  enqueueOperation,
  getQueue,
  updateEntry,
  setupOnlineListener,
  STATUS_PENDING,
  STATUS_SYNCED,
  STATUS_FAILED,
  STATUS_REVIEW
};
