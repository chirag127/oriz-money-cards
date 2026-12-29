import { CardFacts, documentFacts } from '@/components/cards/CardFacts';
import { CardHighlights } from '@/components/cards/CardHighlights';
import { ResearchDetails } from '@/components/cards/ResearchDetails';
import Link from '@/components/Link';
import { inr, STATUS_LABEL, TYPE_SINGULAR, visits } from '@/lib/cards/format';
import { compareHref, issuerHref } from '@/lib/cards/paths';
import type { CardDoc } from '@/lib/cards/types';

function safeUrl(url: string | null | undefined): string | null { return url && /^https?:\/\//i.test(url) ? url : null; }

/** Shared by static detail pages and the lazy-loaded legacy card route. */
export function CardDetail({ card }: { readonly card: CardDoc }) {
  const detail = card.detail;
  const links = [
    ['Official product page', safeUrl(detail ? detail.audit_and_evidence.official_product_url : card.links.product)],
    ['Official application', safeUrl(detail ? detail.eligibility_and_application.official_apply_url : card.links.apply)],
    ['MITC / key facts', safeUrl(detail ? detail.audit_and_evidence.mitc_kfs_pdf_url : card.links.mitc)],
    ['Key Fact Statement', safeUrl(card.links.kfs)],
  ].filter((entry): entry is [string, string] => entry[1] !== null);
  const sources = [...new Set(card.sources.map(safeUrl).filter((source): source is string => source !== null))];
  return <article className="cards-profile space-y-6">
    <header className="cards-page-header">
      <p className="cards-eyebrow">Card profile · {TYPE_SINGULAR[card.type]}</p>
      <h1>{card.name}</h1>
      <p>Issued by <Link href={issuerHref(card.issuerId)} className="underline">{card.issuerName}</Link>{card.networks.length > 0 && ` · ${card.networks.join(' / ')}`}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-md border px-2 py-1">{STATUS_LABEL[card.status]}</span><span className="rounded-md border px-2 py-1">{card.origin === 'legacy' ? 'Legacy catalog record' : 'Earlier source-checked catalog record'}</span>{card.lastVerified && <span className="rounded-md border px-2 py-1">Catalog date: {card.lastVerified}</span>}</div>
      {card.summary && <p>{card.summary}</p>}
      <div className="cards-actions"><Link className="cards-button cards-button-primary" href={compareHref([card.id])}>Compare this card</Link><Link className="cards-button" href={`/estimate/?card=${encodeURIComponent(card.id)}`}>Estimate card value</Link></div>
    </header>
    <section aria-labelledby="snapshot-heading" className="cards-profile-snapshot">
      <h2 id="snapshot-heading" className="text-xl font-semibold">At a glance</h2>
      <CardFacts facts={documentFacts(card, true)} className="cards-fact-grid-expanded" />
      <p className="mt-3 text-sm text-muted-foreground">Headline amounts are not a total cost. Check tax treatment, spend gates, caps, periods and exclusions in the full record. Not known is different from ₹0 or no benefit.</p>
    </section>
    {detail && <CardHighlights detail={detail} />}
    <aside className="cards-note"><strong className="text-foreground">Read the evidence, not just the label.</strong> An earlier catalog check does not verify every field or today’s terms. Enrichment records source-backed fields separately; unconfirmed values remain visible. <Link className="underline" href="/methodology/">How our research and valuation work</Link>.</aside>
    {detail ? <ResearchDetails detail={detail} /> : <section aria-labelledby="legacy-details"><h2 id="legacy-details" className="text-xl font-semibold">Legacy catalog summary</h2><p className="mt-2 text-sm text-muted-foreground">The expanded research record is not available here. These older values need confirmation with the issuer.</p><dl className="mt-4 grid gap-4 sm:grid-cols-2"><div><dt>Annual fee waiver spend</dt><dd>{inr(card.fees.waiverSpendInr)}</dd></div><div><dt>Domestic lounge</dt><dd>{visits(card.lounge.domestic)}</dd></div><div><dt>International lounge</dt><dd>{visits(card.lounge.international)}</dd></div><div><dt>Minimum annual income</dt><dd>{inr(card.eligibility.minIncomeInr)}</dd></div></dl>{card.rewards.welcome && <p className="mt-4 text-sm">Welcome benefit: {card.rewards.welcome}</p>}{card.benefits.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-2">{card.benefits.map((benefit, index) => <li key={`${benefit.title}-${index}`} className="rounded-lg border p-3"><h3 className="font-medium">{benefit.title}</h3><p className="mt-1 text-sm text-muted-foreground">{benefit.description || 'Description not recorded.'}</p></li>)}</ul>}</section>}
    <section aria-labelledby="official-links"><h2 id="official-links" className="text-xl font-semibold">Go to the source</h2><p className="mt-2 text-sm text-muted-foreground">External links open in a new tab. Confirm current terms before applying.</p><div className="cards-actions">{links.map(([label, url]) => <a key={label} className="cards-button" href={url} rel="noopener noreferrer nofollow" target="_blank">{label}<span className="sr-only"> (opens in a new tab)</span></a>)}</div>{!links.length && <p className="mt-3 text-sm text-muted-foreground">No official product or application link is recorded.</p>}</section>
    {sources.length > 0 && <details className="cards-detail-section"><summary><h2>Original catalog sources</h2><span>Retained for provenance; these links are not field-level verification.</span></summary><ul className="cards-detail-body space-y-2 pt-4 text-sm">{sources.map((source) => <li key={source}><a className="break-all underline" href={source} rel="noopener noreferrer nofollow" target="_blank">{source}<span className="sr-only"> (opens in a new tab)</span></a></li>)}</ul></details>}
  </article>;
}
