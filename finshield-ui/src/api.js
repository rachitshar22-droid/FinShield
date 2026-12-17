let refreshing = null;

const raw = (path, body) =>
  fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {})
  });

const noRefresh = (p) =>
  p === '/auth/login' ||
  p === '/auth/refresh' ||
  p.startsWith('/auth/admin-') ||
  p.startsWith('/auth/signup')||
  p.startsWith('/auth/forgot');

export async function api(path, body) {
  let res = await raw(path, body);

  if (res.status === 401 && !noRefresh(path)) {
    refreshing ??= raw('/auth/refresh').finally(() => {
      refreshing = null;
    });
    const r = await refreshing;
    if (r.ok) res = await raw(path, body);
    else window.dispatchEvent(new Event('session-expired'));
  }

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}