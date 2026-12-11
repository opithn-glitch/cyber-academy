/* تنقّل بسيط عبر hash — متوافق مع GitHub Pages دون إعادة كتابة على الخادم. */
export const ROUTES = new Set(['home', 'lectures', 'assistant', 'videos', 'tools', 'memories']);

export function parseHash(hash = window.location.hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [routePart, queryPart = ''] = raw.split('?');
  const route = ROUTES.has(routePart) ? routePart : 'home';
  const params = {};
  try {
    const search = new URLSearchParams(queryPart);
    search.forEach((value, key) => { params[key] = value; });
  } catch {
    /* ignore */
  }
  return { route, params };
}

export function buildHash(route, params = {}) {
  const cleanRoute = ROUTES.has(route) ? route : 'home';
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  });
  const query = search.toString();
  return `#${cleanRoute}${query ? `?${query}` : ''}`;
}

export function navigate(route, params = {}, { replace = false } = {}) {
  const hash = buildHash(route, params);
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

export function currentRoute() {
  return parseHash();
}

export function goBack(fallback = 'home') {
  if (window.history.length > 1) window.history.back();
  else navigate(fallback);
}
