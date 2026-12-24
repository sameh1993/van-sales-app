/**
 * خدمة الفاتورة غير المتصلة (Offline Invoice Service).
 * تتعامل مع حفظ الفواتير محليًا في IndexedDB عند انقطاع الشبكة،
 * مع التحقق من وضع الأوفلاين والرصيد المحلي قبل الحفظ.
 */
import { enqueueInvoice, putMeta, getMeta } from './offlineStore';
import { enqueueOperation } from './syncEngine';
import http from './http';

let offlineEnabled = false;

/**
 * جلب حالة وضع الأوفلاين من السيرفر.
 */
async function loadOfflineConfig() {
  try {
    const { data } = await http.get('/offline/config');
    offlineEnabled = Boolean(data && data.enabled);
    await putMeta('offline_mode_enabled', offlineEnabled ? '1' : '0');
    return offlineEnabled;
  } catch (err) {
    // في حال عدم الاتصال، اعتمد على القيمة المخزنة محليًا
    const stored = await getMeta('offline_mode_enabled');
    offlineEnabled = stored === '1';
    return offlineEnabled;
  }
}

/**
 * التحقق من تفعيل وضع الأوفلاين.
 */
function isOfflineEnabled() {
  return offlineEnabled;
}

/**
 * التحقق من الرصيد المحلي المتاح للصنف قبل الحفظ.
 * يمنع البيع فوق الرصيد المحلي المتاح.
 */
function checkLocalStock(itemId, requestedQty, localStock) {
  const available = Number(localStock[itemId] || 0);
  if (Number(requestedQty) > available) {
    return { allowed: false, available };
  }
  return { allowed: true, available };
}

/**
 * حفظ فاتورة محليًا وإدخالها طابور المزامنة.
 * يستخدم client_uuid فريد لضمان عدم التكرار عند إعادة الإرسال.
 */
async function saveOfflineInvoice(invoiceData, localStock) {
  if (!offlineEnabled) {
    throw new Error('العمل دون اتصال غير مفعل من الإدارة');
  }

  if (!navigator.onLine) {
    throw new Error('لا يوجد اتصال بالشبكة');
  }

  // التحقق من الرصيد المحلي لكل صنف
  for (const item of invoiceData.items || []) {
    const check = checkLocalStock(item.item_id, item.qty, localStock);
    if (!check.allowed) {
      throw new Error(
        `الكمية المطلوبة تزيد عن الرصيد المحلي المتاح للصنف ${item.item_id}. المتاح: ${check.available}`
      );
    }
  }

  const clientUuid = invoiceData.client_uuid || (typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const entry = {
    client_uuid: clientUuid,
    type: 'invoice',
    payload: invoiceData,
    status: 'pending',
    createdAt: Date.now(),
    error: null
  };

  await enqueueInvoice(entry);
  return { client_uuid: clientUuid, status: 'pending' };
}

/**
 * تعديل فاتورة معلقة قبل المزامنة (يحتفظ بنفس client_uuid).
 */
async function updateOfflineInvoice(clientUuid, updatedData) {
  if (!offlineEnabled) {
    throw new Error('العمل دون اتصال غير مفعل من الإدارة');
  }

  const entry = {
    client_uuid: clientUuid,
    type: 'invoice',
    payload: updatedData,
    status: 'pending',
    createdAt: Date.now(),
    error: null
  };

  await enqueueInvoice(entry);
  return { client_uuid: clientUuid, status: 'pending' };
}

export {
  loadOfflineConfig,
  isOfflineEnabled,
  checkLocalStock,
  saveOfflineInvoice,
  updateOfflineInvoice,
  enqueueOperation
};
