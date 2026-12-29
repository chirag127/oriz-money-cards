import { getIssuers, loadAllCards } from '@/lib/cards/loader';
import { issuerHref } from '@/lib/cards/paths';
import { CARD_TOOLS, toolHref } from '@/lib/cards/registry';
import { CATEGORY_21 } from '@/lib/cards/research';
import { absoluteUrl } from '@/lib/site';

export function GET(): Response {
  const paths = [
    '/',
    ...CARD_TOOLS.map((t) => toolHref(t.slug)),
    '/issuers/',
    ...getIssuers().map((i) => issuerHref(i.id)),
    '/banks/',
    ...getIssuers().map((i) => `/banks/${i.id}/`),
    '/categories/',
    ...CATEGORY_21.map((category) => `/categories/${category}/`),
    '/methodology/',
    '/estimate/',
    ...loadAllCards()
      .filter((c) => c.confidence !== 'low')
      .map((c) => `/c/${c.id}/`),
    '/privacy/',
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(paths)]
    .map((p) => `<url><loc>${absoluteUrl(p)}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'content-type': 'application/xml' } });
}
