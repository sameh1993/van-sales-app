const DB_NAME = 'van-sales-offline';
const DB_VERSION = 2;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('sync_queue')) db.createObjectStore('sync_queue', { keyPath: 'client_uuid' });
      for (const store of ['customers', 'items', 'prices', 'promotions', 'stock', 'categories', 'outstanding_invoices', 'app_meta']) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheInvoiceMeta(data) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'customers', 'items', 'prices', 'promotions', 'stock'], 'readwrite');
    tx.objectStore('meta').put({ key: 'invoice-meta', value: data, savedAt: Date.now() });
    for (const customer of data.customers || []) tx.objectStore('customers').put(customer);
    for (const item of data.custody || []) {
      tx.objectStore('items').put({ id: item.item_id, ...item });
      tx.objectStore('stock').put({ id: item.item_id, ...item });
    }
    for (const [listId, list] of Object.entries(data.prices || {})) {
      tx.objectStore('prices').put({ id: String(listId), listId, prices: list });
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function putMeta(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key, value, savedAt: Date.now() });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMeta(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('meta').objectStore('meta').get(key);
    request.onsuccess = () => resolve(request.result?.value ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueInvoice(payload) {
  const db = await openDb();
  const entry = { client_uuid: payload.client_uuid, type: 'invoice', payload, status: 'pending', createdAt: Date.now(), error: null };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').put(entry);
    tx.oncomplete = () => resolve(entry);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listQueue() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('sync_queue').objectStore('sync_queue').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function updateQueue(entry) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').put(entry);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function cacheCategories(categories) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('categories', 'readwrite');
    for (const cat of categories) tx.objectStore('categories').put(cat);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCategories() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('categories').objectStore('categories').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheOutstandingInvoices(invoices) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('outstanding_invoices', 'readwrite');
    for (const inv of invoices) tx.objectStore('outstanding_invoices').put(inv);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOutstandingInvoices() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('outstanding_invoices').objectStore('outstanding_invoices').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheAppMeta(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('app_meta', 'readwrite');
    tx.objectStore('app_meta').put({ key, value, savedAt: Date.now() });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAppMeta(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction('app_meta').objectStore('app_meta').get(key);
    request.onsuccess = () => resolve(request.result ? request.result.value : null);
    request.onerror = () => reject(request.error);
  });
}

export async function syncQueue(http, notify = () => {}) {
  if (!navigator.onLine) return [];
  const queue = (await listQueue()).filter((entry) => entry.status === 'pending' || entry.status === 'failed');
  const results = [];
  for (const entry of queue.sort((a, b) => a.createdAt - b.createdAt)) {
    try {
      await http.post('/invoices', entry.payload);
      await updateQueue({ ...entry, status: 'synced', syncedAt: Date.now(), error: null });
      results.push({ uuid: entry.client_uuid, status: 'synced' });
    } catch (error) {
      const status = error?.response?.status === 409 || error?.response?.data?.code === 'REVIEW_REQUIRED' ? 'review' : 'failed';
      await updateQueue({ ...entry, status, error: error?.response?.data?.error || error.message });
      results.push({ uuid: entry.client_uuid, status });
      notify(status === 'review' ? 'فاتورة تحتاج مراجعة' : 'تعذر مزامنة فاتورة محفوظة محليًا');
    }
  }
  return results;
}
