import { useCallback, useState } from 'react';

// Same backend address the rest of the team app uses.
const API_BASE = 'http://127.0.0.1:8000';

// Small wrapper around fetch, using the token saved by the Login page.
// Returns [ok, status, data].
export async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: { 'Authorization': `Token ${localStorage.getItem('token')}` } };
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try {
    res = await fetch(API_BASE + url, opts);
  } catch (e) {
    return [false, 0, { detail: 'Could not reach the server.' }];
  }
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

// The green/red message box shown at the top of a page.
export function useMessage() {
  const [msg, setMsg] = useState({ text: '', kind: '' });
  const show = useCallback((text, kind) => {
    setMsg({ text, kind });
    window.scrollTo(0, 0);
  }, []);
  return [msg, show];
}
