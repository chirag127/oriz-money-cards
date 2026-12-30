import { useCallback, useEffect, useRef, useState } from 'react';
import { getBankBrand } from '@/lib/cards/brand-assets';
import type { DossierCitation, DossierClaim, DossierPermission, DossierValue, ResearchDossier } from '@/lib/cards/research-dossier';
import type { CardDoc } from '@/lib/cards/types';
import { BASE_PATH } from '@/lib/site';

function value<T extends string | number>(entry: DossierValue<T>): string {
  return entry.value === null ? `Not known — ${entry.reason}` : String(entry.value);
}

function Citation({ citation }: { readonly citation: DossierCitation }) {
  return <div className="mt-2 text-sm text-muted-foreground">
    <p>Source: {citation.source_id} · Status: {citation.status.replaceAll('_', ' ')}</p>
    <p>Locator: {value(citation.locator)} · Effective from: {value(citation.effective_from)} · Until: {value(citation.effective_to)}</p>
    <p>Quotation: {value(citation.quotation)}</p>
  </div>;
}

function Claims({ title, claims }: { readonly title: string; readonly claims: readonly DossierClaim[] }) {
  return <section className="space-y-3"><h3 className="font-semibold">{title} ({claims.length})</h3>
    {claims.length ? claims.map((claim) => <article key={claim.id} className="rounded-lg border p-3">
      <p className="font-medium">{claim.domain.replaceAll('_', ' ')} · {value(claim.field_path)}</p>
      <p className="mt-1 break-words text-sm">Reported value (JSON): {value(claim.reported_value_json)}</p>
      <Citation citation={claim.citation} />
    </article>) : <p className="text-sm text-muted-foreground">None recorded; this does not establish that none exist.</p>}
  </section>;
}

function Permission({ label, permission }: { readonly label: string; readonly permission: DossierPermission }) {
  return <div className="mt-2 text-sm"><p>{label}: {permission.value ?? `Not known — ${permission.reason}`}</p>
    {permission.citations.map((citation, index) => <Citation key={`${citation.source_id}-${index}`} citation={citation} />)}
  </div>;
}

/** The server supplies null for an absent dossier; undefined means the legacy route must fetch on disclosure. */
export function ResearchDossierPanel({ card, dossier: initialDossier }: { readonly card: CardDoc; readonly dossier?: ResearchDossier | null }) {
  const [dossier, setDossier] = useState<ResearchDossier | null | undefined>(initialDossier);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);
  const disclosureRef = useRef<HTMLDetailsElement>(null);
  const [opened, setOpened] = useState(false);
  const [coverageOpened, setCoverageOpened] = useState(false);

  const loadDossier = useCallback(() => {
    if (dossier !== undefined || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError(null);
    fetch(`${BASE_PATH}/data/dossiers/${encodeURIComponent(card.id)}.json`)
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<ResearchDossier>;
      })
      .then(setDossier)
      .catch(() => setError('Could not load the research dossier. Please retry.'))
      .finally(() => { pending.current = false; setLoading(false); });
  }, [card.id, dossier]);

  useEffect(() => {
    // The native disclosure can be opened before this island hydrates.
    if (disclosureRef.current?.open) {
      setOpened(true);
      loadDossier();
    }
  }, [loadDossier]);

  function download() {
    const assets = {
      bankLogo: getBankBrand(card.issuerId, card.issuerName) ?? null,
      cardArtwork: {
        value: null,
        reason: 'No redistributable card-face image has been verified for this export. Bank logos are not card artwork.',
        officialProductUrl: card.detail?.audit_and_evidence.official_product_url ?? card.links.product,
      },
    };
    const blob = new Blob([JSON.stringify({ card, dossier: dossier ?? null, assets }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${card.id}-research.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const coverageCounts = dossier && dossier.coverage.reduce((counts, item) => {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
    return counts;
  }, {} as Record<string, number>);

  return <section aria-labelledby="dossier-heading">
    <div className="cards-section-head"><div><p className="cards-eyebrow">Independent research</p><h2 id="dossier-heading">Sources, offers &amp; estimates</h2>
      <p>Personal eligibility is unknown{dossier ? `: ${dossier.personal_eligibility.reason}` : '; an issuer must assess your circumstances'}. Public employer offers are not a personal eligibility decision.</p>
      {dossier && <p className="mt-2 text-sm">{dossier.sources.length} sources · {dossier.official_facts.length} official-source claims · {dossier.unofficial_reports.length} unofficial reports · {dossier.coverage.length} schema paths. {(['reviewed', 'partial', 'not_reviewed', 'unavailable', 'conflicting'] as const).map((status) => `${status.replaceAll('_', ' ')}: ${coverageCounts?.[status] ?? 0}`).join(' · ')}</p>}
    </div></div>
    <details ref={disclosureRef} className="cards-detail-section" onToggle={(event) => { if (event.target !== event.currentTarget) return; const isOpen = event.currentTarget.open; setOpened(isOpen); if (isOpen) loadDossier(); else setCoverageOpened(false); }}>
      <summary><h3>Open research dossier</h3><span>Sources, coverage, claims, public offers and modeled values</span></summary>
      <div className="cards-detail-body space-y-6">
        {loading && <p role="status">Loading research dossier…</p>}
        {error && <p role="alert">{error} <button type="button" className="underline" onClick={loadDossier}>Retry</button></p>}
        {dossier === null && <p className="cards-note">No sourced dossier is available for this card. Its research coverage is unknown; this is not a claim that the card has no benefits or offers.</p>}
        {dossier && opened && <>
          <aside className="cards-note">These source reports and editorial hypotheses are independent of the official card record and calculator. Source dates, statuses and conditions matter; verify current terms. Public exports omit unreviewed source prose and unsupported mappings; omissions do not establish that a benefit is absent. Selected attributed excerpts support specific facts, not general reproduction rights. Asking prices are not completed sales, and modeled values are not guaranteed proceeds.</aside>
          <section><h3 className="font-semibold">Coverage and gaps</h3>
            <p className="mt-2 text-sm">{dossier.sources.length} sources · {dossier.official_facts.length} official-source claims · {dossier.unofficial_reports.length} unofficial reports · {dossier.coverage.length} schema paths</p>
            <p className="mt-1 text-sm">{(['reviewed', 'partial', 'not_reviewed', 'unavailable', 'conflicting'] as const).map((status) => `${status.replaceAll('_', ' ')}: ${coverageCounts?.[status] ?? 0}`).join(' · ')}</p>
            <details className="mt-3" onToggle={(event) => { if (event.target === event.currentTarget) setCoverageOpened(event.currentTarget.open); }}><summary className="cursor-pointer font-medium">View each coverage path and reason</summary>{coverageOpened && <ul className="mt-3 space-y-2 text-sm">{dossier.coverage.map((item, index) => <li key={`${item.domain}-${index}`} className="rounded-lg border p-3"><p className="break-words">{value(item.field_path)} · {item.status.replaceAll('_', ' ')}</p><p>Reason: {value(item.reason)} · Sources: {item.source_ids.join(', ') || 'none recorded'}</p></li>)}</ul>}</details>
          </section>
          <section><h3 className="font-semibold">Sources ({dossier.sources.length})</h3><ul className="mt-3 space-y-3">{dossier.sources.map((source) => <li key={source.id} className="rounded-lg border p-3 text-sm"><a className="break-words underline" href={source.url} target="_blank" rel="noopener noreferrer nofollow">{source.title}<span className="sr-only"> (opens in a new tab)</span></a><p>{source.id} · {source.kind} · checked {source.checked_at}</p>{source.video && <p>Video link only · {source.video.platform} · Channel: {value(source.video.channel)} · Published: {value(source.video.published_on)} · Duration (seconds): {value(source.video.duration_seconds)}</p>}</li>)}</ul></section>
          <Claims title="Official-source claims" claims={dossier.official_facts} />
          <Claims title="Unofficial reports" claims={dossier.unofficial_reports} />
          <section className="space-y-3"><h3 className="font-semibold">Benefit permissions ({dossier.benefits.length})</h3><p className="text-sm text-muted-foreground">Transfer, gifting and resale are distinct. An unknown permission does not mean allowed.</p>{dossier.benefits.length ? dossier.benefits.map((benefit) => <article key={benefit.benefit_id} className="rounded-lg border p-3"><h4 className="font-medium">{benefit.name} ({benefit.benefit_id})</h4><Permission label="Transfer" permission={benefit.transfer} /><Permission label="Gifting" permission={benefit.gifting} /><Permission label="Resale" permission={benefit.resale} /></article>) : <p className="text-sm text-muted-foreground">No benefit permissions recorded.</p>}</section>
          <section className="space-y-3"><h3 className="font-semibold">Market observations ({dossier.market_observations.length})</h3>{dossier.market_observations.length ? dossier.market_observations.map((observation) => <article key={observation.id} className="rounded-lg border p-3 text-sm"><p className="font-medium">{observation.kind.replaceAll('_', ' ')} · {observation.benefit_id} · {observation.observed_on}</p><p>{value(observation.amount)} {value(observation.currency)} / {observation.unit}</p><p>Conditions: {value(observation.conditions)}</p><Citation citation={observation.citation} /></article>) : <p className="text-sm text-muted-foreground">No market observations recorded.</p>}</section>
          <section className="space-y-3"><h3 className="font-semibold">Model estimates ({dossier.model_estimates.length})</h3><p className="text-sm text-muted-foreground">Hypotheses, not issuer facts or guaranteed prices. Executable resale depends on the recorded permissions; hypothetical resale need not be permitted.</p>{dossier.model_estimates.length ? dossier.model_estimates.map((estimate) => <article key={estimate.id} className="rounded-lg border p-3 text-sm"><p className="font-medium">{estimate.kind.replaceAll('_', ' ')} · {estimate.benefit_id} · {estimate.status}</p><p>Minimum: {value(estimate.minimum)} · Base: {value(estimate.base)} · Maximum: {value(estimate.maximum)} · Currency: {value(estimate.currency)} / {estimate.unit}</p><p>As of: {value(estimate.as_of)} · {estimate.rationale}</p><p>Sources: {estimate.source_ids.join(', ') || 'none recorded'} · Observations: {estimate.observation_ids.join(', ') || 'none recorded'}</p></article>) : <p className="text-sm text-muted-foreground">No model estimates recorded.</p>}</section>
          <section className="space-y-3"><h3 className="font-semibold">Public employer offers ({dossier.public_employer_offers.length})</h3><p className="text-sm text-muted-foreground">Public descriptions and conditions are separate from your personal eligibility. Confirm availability and all terms with the issuer.</p>{dossier.public_employer_offers.length ? dossier.public_employer_offers.map((offer) => <article key={offer.id} className="rounded-lg border p-3 text-sm"><p className="font-medium">{offer.employer}</p><p>{offer.description}</p><p>Conditions: {offer.conditions.length ? offer.conditions.join('; ') : 'None recorded; not proof of no conditions.'}</p><p>Starts: {value(offer.starts_on)} · Ends: {value(offer.ends_on)}</p><Citation citation={offer.citation} /></article>) : <p className="text-sm text-muted-foreground">No public employer offers recorded.</p>}</section>
          <section className="space-y-3"><h3 className="font-semibold">Asset records ({dossier.assets.length})</h3>{dossier.assets.length ? dossier.assets.map((asset) => <article key={asset.id} className="rounded-lg border p-3 text-sm"><p>{asset.kind.replaceAll('_', ' ')} · Reuse: {asset.reuse_status}</p><p>License: {value(asset.license)} · Attribution: {value(asset.attribution)}</p><a className="break-all underline" href={asset.asset_url} target="_blank" rel="noopener noreferrer nofollow">Asset source<span className="sr-only"> (opens in a new tab)</span></a><Citation citation={asset.citation} /></article>) : <p className="text-sm text-muted-foreground">No asset records recorded.</p>}</section>
        </>}
        {dossier !== undefined && <div><button type="button" className="cards-button" onClick={download}>Download complete card and research JSON</button><p className="mt-2 text-sm text-muted-foreground">Generated in your browser from the loaded card and optional dossier; nothing is uploaded.</p></div>}
      </div>
    </details>
  </section>;
}
