import { useCallback, useState } from 'react';

// Small wrapper around fetch, using the token saved by the Login page.
// Returns [ok, status, data].
export async function api(url, method = 'GET', body = null) {
  const token = localStorage.getItem('token');
  const headers = {};

  if (token && token !== 'undefined' && token !== 'null') {
    headers['Authorization'] = `Token ${token}`;
  }
  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const opts = { method, headers, credentials: 'include', };
  if (body) {
    opts.body = JSON.stringify(body);
  }

  const cleanPath = url.replace(/^\/+/, '').replace(/^api\//, '');
  const targetUrl = `/api/${cleanPath}`;

  let res;
  try {
    res = await fetch(targetUrl, opts);
  } catch (e) {
    return [false, 0, { detail: 'Network error' }];
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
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
