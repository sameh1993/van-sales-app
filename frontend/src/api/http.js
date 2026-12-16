import axios from 'axios';

/**
 * عميل API — نفس سياق Express ونفس session cookie.
 * 401 معناها انتهاء الجلسة، فنُعيد المستخدم لصفحة الدخول الحالية.
 */
const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

let csrfToken = null;
let csrfRequest = null;
http.interceptors.request.use(async (config) => {
  const method = String(config.method || 'get').toLowerCase();
  if (!['post', 'put', 'patch', 'delete'].includes(method)) return config;

  if (!csrfToken) {
    csrfRequest ||= axios.get('/api/csrf', { withCredentials: true })
      .then((response) => { csrfToken = response.data.csrfToken; return csrfToken; })
      .finally(() => { csrfRequest = null; });
    await csrfRequest;
  }
  config.headers = config.headers || {};
  config.headers['X-CSRF-Token'] = csrfToken;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

/** استخراج رسالة عربية من رد السيرفر بدون تسريب axios العام */
export function apiError(error, fallback = 'حدث خطأ غير متوقع') {
  return (error && error.response && error.response.data && error.response.data.error) || fallback;
}

/** UUID آمن حتى على HTTP (سياق غير آمن) حيث crypto.randomUUID قد لا يتوفر */
export function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default http;
