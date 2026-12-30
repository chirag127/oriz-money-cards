import { useEffect, useMemo, useState } from 'react';
import { ConfidenceBadge, LoadState } from '@/components/cards/bits';
import { BankLogo } from '@/components/cards/BankLogo';
import { CardFacts, indexFacts } from '@/components/cards/CardFacts';
import Link from '@/components/Link';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/fields';
import { NativeSelect } from '@/components/ui/primitives';
import { useCardIndex } from '@/lib/cards/client-data';
import { MAX_COMPARE } from '@/lib/cards/engine';
import { inr, STATUS_LABEL, TYPE_LABEL } from '@/lib/cards/format';
import { cardHref, compareHref } from '@/lib/cards/paths';
import { CATEGORY_21, CATEGORY_21_LABELS, type Category21 } from '@/lib/cards/research';
import {
  compareSearch,
  DEFAULT_SCREENER,
  type FeeBand,
  filterCards,
  type LoungeMode,
  parseCompareIds,
  parseScreenerFilters,
  type ScreenerFilters,
  screenerSearch,
  type SortKey,
} from '@/lib/cards/screener';
import { CARD_TYPES, type CardType } from '@/lib/cards/types';

const PAGE = 30;
const CHECKBOX = 'size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring';

function replaceSearch(search: string) {
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
}

export default function FinderTool() {
  const { cards, error, loading } = useCardIndex();
  const [f, setF] = useState<ScreenerFilters>(DEFAULT_SCREENER);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    const available = cards ? new Set(cards.map((card) => card.id)) : undefined;
    const restore = () => {
      setF(parseScreenerFilters(window.location.search));
      setPicked(parseCompareIds(window.location.search, available));
      setLimit(PAGE);
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [cards]);

  const changeFilters = (next: ScreenerFilters) => {
    setF(next);
    setLimit(PAGE);
    replaceSearch(screenerSearch(window.location.search, next));
  };
  const set = <K extends keyof ScreenerFilters>(key: K, value: ScreenerFilters[K]) => changeFilters({ ...f, [key]: value });
  const reset = () => changeFilters(DEFAULT_SCREENER);
  const select = (next: string[]) => {
    setPicked(next);
    replaceSearch(compareSearch(window.location.search, next, new URLSearchParams(window.location.search).get('diff') === '1'));
  };
  const toggle = (id: string) => select(picked.includes(id)
    ? picked.filter((item) => item !== id)
    : picked.length < MAX_COMPARE ? [...picked, id] : picked);

  const issuers = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cards ?? []) map.set(c.issuerId, c.issuerName);
    return [...map].sort((a, b) => a[1].localeCompare(b[1], 'en'));
  }, [cards]);
  const networks = useMemo(() => [...new Set((cards ?? []).flatMap((c) => c.networks))].sort(), [cards]);
  const byId = useMemo(() => new Map((cards ?? []).map((card) => [card.id, card])), [cards]);
  const results = useMemo(() => (cards ? filterCards(cards, f) : []), [cards, f]);
  const hasFilters = Object.keys(DEFAULT_SCREENER).some((key) => f[key as keyof ScreenerFilters] !== DEFAULT_SCREENER[key as keyof ScreenerFilters]);

  return (
    <div className="cards-finder min-w-0 space-y-5">
      <LoadState error={error} loading={loading} />
      <section aria-labelledby="finder-filters" className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="finder-filters" className="font-semibold">Find your shortlist</h2>
            <p className="mt-1 text-xs text-muted-foreground">Choose what matters. Unknown information is never treated as free or unavailable.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={reset} disabled={!hasFilters}>Reset filters</Button>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="finder-q">Search cards</Label>
            <Input id="finder-q" type="search" value={f.q} placeholder="Bank, card name, network or reward type" onChange={(e) => set('q', e.target.value)} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finder-type">Card type</Label>
            <NativeSelect id="finder-type" className="w-full min-w-0" value={f.type} onChange={(e) => set('type', e.target.value as CardType | 'any')}>
              <option value="any">All types</option>
              {CARD_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABEL[type]}</option>)}
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finder-issuer">Issuer</Label>
            <NativeSelect id="finder-issuer" className="w-full min-w-0" value={f.issuer} onChange={(e) => set('issuer', e.target.value)}>
              <option value="any">All issuers</option>
              {f.issuer !== 'any' && !issuers.some(([id]) => id === f.issuer) && <option value={f.issuer}>{f.issuer} (not in catalog)</option>}
              {issuers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="finder-category">Category</Label>
            <NativeSelect id="finder-category" className="w-full min-w-0" value={f.category21} onChange={(e) => set('category21', e.target.value as Category21 | 'any')}>
              <option value="any">All 21 categories + unclassified</option>
              {CATEGORY_21.map((category) => <option key={category} value={category}>{CATEGORY_21_LABELS[category]}</option>)}
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finder-network">Network</Label>
            <NativeSelect id="finder-network" className="w-full min-w-0" value={f.network} onChange={(e) => set('network', e.target.value)}>
              <option value="any">All networks</option>
              {f.network !== 'any' && !networks.includes(f.network) && <option value={f.network}>{f.network} (not in catalog)</option>}
              {networks.map((network) => <option key={network} value={network}>{network}</option>)}
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finder-fee">Annual fee</Label>
            <NativeSelect id="finder-fee" className="w-full min-w-0" value={f.fee} onChange={(e) => set('fee', e.target.value as FeeBand)}>
              <option value="any">Any fee</option>
              <option value="free">₹0 annual fee</option>
              <option value="500">Up to ₹500</option>
              <option value="1500">Up to ₹1,500</option>
              <option value="5000">Up to ₹5,000</option>
              <option value="waivable">Free or waivable</option>
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finder-lounge">Lounge access</Label>
            <NativeSelect id="finder-lounge" className="w-full min-w-0" value={f.lounge} onChange={(e) => set('lounge', e.target.value as LoungeMode)}>
              <option value="any">Any</option><option value="domestic">Domestic</option><option value="international">International</option><option value="both">Both</option>
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="finder-sort">Sort by</Label>
            <NativeSelect id="finder-sort" className="w-full min-w-0" value={f.sort} onChange={(e) => set('sort', e.target.value as SortKey)}>
              <option value="name">Name</option><option value="annual">Lowest annual fee</option><option value="joining">Lowest joining fee</option><option value="forex">Lowest forex markup</option><option value="lounge">Most lounge visits</option><option value="reward">Highest base reward</option>
              <option value="valuation">Highest base-case net use value (known)</option><option value="resale">Highest base-case net resale value (known)</option>
            </NativeSelect>
          </div>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-3 text-sm">
          <legend className="sr-only">Additional filters</legend>
          <label className="inline-flex min-h-10 items-center gap-2"><input className={CHECKBOX} type="checkbox" checked={f.upiOnly} onChange={(e) => set('upiOnly', e.target.checked)} />RuPay on UPI only</label>
          <label className="inline-flex min-h-10 items-center gap-2"><input className={CHECKBOX} type="checkbox" checked={f.checkedOnly} onChange={(e) => set('checkedOnly', e.target.checked)} />Checked cards only</label>
          <label className="inline-flex min-h-10 items-center gap-2"><input className={CHECKBOX} type="checkbox" checked={f.ltfOnly} onChange={(e) => set('ltfOnly', e.target.checked)} />Confirmed lifetime free</label>
        </fieldset>
        <p className="text-xs text-muted-foreground">A ₹0 annual fee is not a lifetime-free claim. Value sorts use supported renewal assumptions; unknown values appear last, not as zero.</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {cards && <p className="text-sm text-muted-foreground" data-testid="finder-count" aria-live="polite">{results.length.toLocaleString('en-IN')} of {cards.length.toLocaleString('en-IN')} cards match.</p>}
        <p id="finder-selection-limit" className="text-xs text-muted-foreground">Select up to {MAX_COMPARE} cards to compare.</p>
      </div>
      {picked.length > 0 && (
        <section aria-label="Comparison shortlist" className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span aria-live="polite" className="font-medium">{picked.length} of {MAX_COMPARE} selected</span>
            <Link className="rounded font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href={compareHref(picked)}>Compare now</Link>
            <Button variant="ghost" size="sm" onClick={() => select([])}>Clear selection</Button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {picked.map((id) => <li key={id}><Button variant="outline" size="sm" className="h-auto min-h-9 max-w-full whitespace-normal text-left" onClick={() => toggle(id)} aria-label={`Remove ${byId.get(id)?.name ?? id} from comparison`}>{byId.get(id)?.name ?? id} ×</Button></li>)}
          </ul>
          {picked.length === MAX_COMPARE && <p className="text-xs text-muted-foreground">Shortlist full. Remove a card to choose another.</p>}
        </section>
      )}

      {cards && results.length === 0 && (
        <section className="rounded-2xl border border-dashed p-8 text-center" aria-labelledby="finder-empty">
          <h2 id="finder-empty" className="font-semibold">No cards match these filters</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">Try a broader category or fewer filters. Unverified and unclassified cards stay in the catalog, but do not match confirmed facts.</p>
          <Button variant="outline" className="mt-4" onClick={reset}>Reset filters</Button>
        </section>
      )}
      <ul className="cards-finder-grid" aria-label="Matching cards">
        {results.slice(0, limit).map((c) => {
          const selected = picked.includes(c.id);
          const facts = indexFacts(c);
          return (
            <li key={c.id} className={`cards-finder-card ${selected ? 'cards-finder-card-selected' : ''}`}>
              <div className="cards-finder-card-heading cards-tone-blue">
                <div className="min-w-0">
                  <h3><Link className="break-words rounded font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href={cardHref(c)}>{c.name}</Link></h3>
                  <p className="cards-issuer-line"><BankLogo issuerId={c.issuerId} issuerName={c.issuerName} /><span>{c.issuerName} · {TYPE_LABEL[c.type]}{c.networks.length > 0 && ` · ${c.networks.join(', ')}`}</span></p>
                  <div className="cards-finder-card-meta"><span>{STATUS_LABEL[c.status]}</span><ConfidenceBadge confidence={c.confidence} /></div>
                  {c.category21 && <p className="cards-finder-category">{CATEGORY_21_LABELS[c.category21]}</p>}
                </div>
              </div>
              <div className="cards-finder-card-body">
                {facts.length > 0 && <CardFacts facts={facts.slice(0, 4)} />}
                {facts.length < 4 && <p className="text-xs text-muted-foreground">More details need checking; missing information does not mean ₹0 or no benefit.</p>}
                {facts.length > 4 && <details className="cards-card-more">
                  <summary>More details</summary>
                  <CardFacts facts={facts.slice(4)} />
                </details>}
                {(f.sort === 'valuation' || f.sort === 'resale') && <p className="text-xs text-muted-foreground">Base-case net {f.sort === 'valuation' ? 'use' : 'resale'} value: <span className="font-medium text-foreground">{inr((f.sort === 'valuation' ? c.valuationBase : c.resaleBase) ?? null)}</span></p>}
                <div className="cards-finder-card-actions">
                  <label>
                    <input className={CHECKBOX} type="checkbox" checked={selected} disabled={!selected && picked.length >= MAX_COMPARE} aria-label={`Compare ${c.name}`} aria-describedby="finder-selection-limit" onChange={() => toggle(c.id)} />
                    {selected ? 'Selected' : 'Compare'}
                  </label>
                  <Link href={cardHref(c)} aria-label={`View card: ${c.name}`}>View card</Link>
                  <Link href={`/estimate/?card=${encodeURIComponent(c.id)}`} aria-label={`Estimate value of ${c.name}`}>Estimate</Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {results.length > limit && <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>Show {Math.min(PAGE, results.length - limit)} more</Button>}
    </div>
  );
}
