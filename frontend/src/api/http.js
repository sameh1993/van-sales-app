import axios from 'axios';

/**
 * عميل الـ API — نفس سيرفر Express ونفس session cookie.
 * 401 معناه الجلسة انتهت، فبنرجع المستخدم لصفحة الدخول الحالية.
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

/** رسالة عربية من رد السيرفر بدل رسائل axios الجافة */
export function apiError(error, fallback = 'حدث خطأ غير متوقع') {
  return (error && error.response && error.response.data && error.response.data.error) || fallback;
}

export default http;
