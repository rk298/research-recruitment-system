// Grab the CSRF cookie Django set, so our POSTs are accepted.
export function csrfToken() {
  const m = document.cookie.match(/csrftoken=([^;]+)/);
  return m ? m[1] : '';
}

// Small wrapper around fetch. Returns [ok, status, data].
export async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: { 'X-CSRFToken': csrfToken() }, credentials: 'same-origin' };
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch(url, opts);
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return [res.ok, res.status, data];
}

// Turn a DRF error object into one readable line.
export function errorText(status, data) {
  if (!data) return 'Request failed (' + status + ').';
  if (data.detail) return data.detail;
  return Object.entries(data).map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.join(' ') : v)).join('  |  ');
}
