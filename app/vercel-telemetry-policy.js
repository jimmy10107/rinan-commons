// Shared, no-browser-dependency policy for vendor analytics and performance data.
// Public routes only, no raw query strings or identifiers, honoring existing opt-outs.
export const ALLOWED_PUBLIC_PATHS = new Set([
  '/', '/brand-guide/', '/about/', '/visit/', '/explore/', '/maps/', '/stories/', '/plants/',
  '/books/', '/passport/', '/copyright/', '/motion2026/', '/motion2026/market/',
  '/walk/2026/', '/exhibition/to-and-from/', '/rinan-game/', '/rinan-talk/',
]);

export function normalizedPublicPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return null;
  const canonical = path.replace(/^\/rinan-commons(?=\/|$)/, '').replace(/\/index\.html$/, '/');
  return canonical.endsWith('/') ? canonical : canonical + '/';
}

export function allowedForVercel(path) {
  const p = normalizedPublicPath(path);
  return p !== null && (
    ALLOWED_PUBLIC_PATHS.has(p) ||
    /^\/stories\/[a-z0-9-]{1,80}\/$/.test(p) ||
    /^\/brand-guide\/lesson\/(?:0[1-9]|1[0-9]|2[0-4])\/$/.test(p)
  );
}

export function allowedByPreferences({ host, path, ownPreference, consentJSON, gpc, dnt }) {
  if (host !== 'www.rinancommons.com' || !allowedForVercel(path) ||
      gpc === true || ['1', 'yes'].includes(dnt) || ownPreference === 'denied') return false;
  if (ownPreference === 'granted') return true;
  try {
    const previous = JSON.parse(consentJSON || 'null');
    if (previous?.analytics === false) return false;
  } catch { return false; }
  return true;
}

export function sanitizeEventUrl(rawUrl, expectedOrigin = 'https://www.rinancommons.com') {
  if (typeof rawUrl !== 'string') return null;
  try {
    const u = new URL(rawUrl, expectedOrigin);
    if (u.origin !== expectedOrigin || !allowedForVercel(u.pathname)) return null;
    const path = normalizedPublicPath(u.pathname);
    return path ? expectedOrigin + path : null;
  } catch {
    return null;
  }
}
