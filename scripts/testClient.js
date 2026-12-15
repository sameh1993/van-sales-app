/** HTTP test client with the same cookie and CSRF flow as browser clients. */
function createTestClient(baseUrl) {
  const cookies = new Map();
  let csrfToken = null;

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookies.size) headers.cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers, redirect: 'manual' });
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    for (const cookie of setCookies) {
      const [pair] = cookie.split(';');
      const split = pair.indexOf('=');
      cookies.set(pair.slice(0, split), pair.slice(split + 1));
    }
    return response;
  }

  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    const response = await request('/api/csrf');
    const body = await response.json();
    if (!response.ok || !body.csrfToken) throw new Error(`تعذر تجهيز CSRF token: ${response.status}`);
    csrfToken = body.csrfToken;
    return csrfToken;
  }

  async function login(username, password = '123456') {
    const page = await request('/login');
    const html = await page.text();
    const token = html.match(/name="_csrf" value="([^"]+)"/)?.[1];
    if (!page.ok || !token) throw new Error(`صفحة الدخول لم تُرجع CSRF token: ${page.status}`);
    const response = await request('/login', {
      method: 'POST',
      body: new URLSearchParams({ username, password, _csrf: token }),
    });
    // Login regenerates the session, so discard the anonymous-session token.
    csrfToken = null;
    return response;
  }

  async function post(path, data = {}) {
    const token = await ensureCsrf();
    const body = data instanceof URLSearchParams ? data : new URLSearchParams();
    if (!(data instanceof URLSearchParams)) {
      for (const [name, value] of Object.entries(data)) {
        if (value === undefined || value === null) continue;
        if (Array.isArray(value)) value.forEach((entry) => body.append(name, entry));
        else body.append(name, value);
      }
    }
    return request(path, {
      method: 'POST',
      headers: { 'X-CSRF-Token': token },
      body,
    });
  }

  async function postJson(path, data = {}) {
    const token = await ensureCsrf();
    const response = await request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
      body: JSON.stringify(data),
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, data: body, response };
  }

  async function getJson(path) {
    const response = await request(path);
    const body = await response.json().catch(() => null);
    return { status: response.status, data: body, response };
  }

  return { request, login, post, postJson, get: request, getJson };
}

module.exports = { createTestClient };
