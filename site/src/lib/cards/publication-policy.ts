import { isIP } from 'node:net';

// This document is marked confidential and restricted against reproduction in
// public-employer-research.json. Conservatively cover the known Kotak host variants.
const restrictedHosts: Record<string, true> = { 'kotak.bank.in': true, 'www.kotak.bank.in': true, 'kotak.com': true, 'www.kotak.com': true };
const restrictedPath = '/content/dam/kotak/graphics/microsites/microsite-t-n-c.pdf';

function normalizedPath(pathname: string): string {
  let path = pathname;
  for (let i = 0; i < 8; i++) {
    const decoded = decodeURIComponent(path);
    if (decoded === path) {
      const segments: string[] = [];
      for (const part of path.replaceAll('\\', '/').toLowerCase().split('/')) {
        const segment = part.split(';', 1)[0]!;
        if (!segment || segment === '.') continue;
        if (segment === '..') segments.pop();
        else segments.push(segment);
      }
      return `/${segments.join('/')}`;
    }
    path = decoded;
  }
  throw new Error('Excessively encoded URL path');
}

/** Returns a safe URL, or null. Leads may discard tracking; published evidence may not. */
export function publicPublicationUrl(value: unknown, lead = false): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || isIP(host) || !host.includes('.') ||
      ['localhost', 'local', 'internal', 'lan', 'home', 'test', 'invalid'].some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) return null;
    const path = normalizedPath(url.pathname);
    if (Object.hasOwn(restrictedHosts, host) && path === restrictedPath) return null;
    if (/(?:^|\/)(?:login|log-in|signin|sign-in|auth|oauth|account|accounts|profile|profiles|dashboard|private|admin|session|token|user|users|u|member|members|customer|customers|my-account|my-profile|me|@[^/]+)(?:\/|$|[.?;])/i.test(path)) return null;
    const youtube = host === 'www.youtube.com' || host === 'youtube.com';
    if (youtube && /^\/(?:channel|c)(?:\/|$)/.test(path)) return null;
    const video = youtube && path === '/watch';
    const values = url.searchParams.getAll('v');
    const videoId = video && values.length === 1 && /^[a-zA-Z0-9_-]{11}$/.test(values[0]!) ? values[0]! : null;
    if (!lead && (url.hash || (url.search && (!videoId || [...url.searchParams].some(([key]) => key !== 'v'))))) return null;
    if (lead) {
      url.search = '';
      if (videoId) url.searchParams.set('v', videoId);
      url.hash = '';
    }
    return url.href;
  } catch {
    return null;
  }
}
