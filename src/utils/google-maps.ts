export function isGoogleMapsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const { protocol, hostname, pathname, port, username, password, search } = new URL(value);
    if (protocol !== 'https:' || port || username || password) return false;
    if (hostname === 'maps.app.goo.gl') return /^\/[\w-]+\/?$/.test(pathname);
    if (hostname === 'goo.gl') return /^\/maps\/[\w-]+\/?$/.test(pathname);
    if (!/^(?:www\.|maps\.)?google\.com(?:\.sv)?$/.test(hostname)) return false;
    if (hostname.startsWith('maps.') && pathname === '/') return Boolean(search);
    return /^\/maps(?:\/.+|\/?$)/.test(pathname) && (pathname.length > 6 || Boolean(search));
  } catch {
    return false;
  }
}
