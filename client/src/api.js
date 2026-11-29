// Session lives in localStorage ("token", "user") - handy for session-based client-side test techniques.
export const getToken = () => localStorage.getItem('token');
export const getUser = () => {
  try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
};
export const saveSession = (token, user) => {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
};
export const clearSession = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};
export const cartChanged = () => window.dispatchEvent(new Event('cart-changed'));
export const money = (n) => '$' + Number(n || 0).toFixed(2);

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Network error. Please check your connection and try again.'), { network: true });
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && getToken()) {
      clearSession();
      window.location.href = '/login?expired=1';
    }
    throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  }
  return data;
}
