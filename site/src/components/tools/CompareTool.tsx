import { XIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LoadState } from '@/components/cards/bits';
import { CardPicker } from '@/components/cards/CardPicker';
import Link from '@/components/Link';
import { AiPanel } from '@/components/tools/AiPanel';
import { Button } from '@/components/ui/button';
import { useCardIndex, useSelectedCards } from '@/lib/cards/client-data';
import { bestColumns, type CompareRow, compareRows, MAX_COMPARE } from '@/lib/cards/engine';
import { inr, NOT_KNOWN, pct, visits } from '@/lib/cards/format';
import { cardHref, compareHref } from '@/lib/cards/paths';
import { CATEGORY_21_LABELS, type BenefitRecord } from '@/lib/cards/research';
import { compareSearch, parseCompareIds } from '@/lib/cards/screener';
import type { CardDoc, IndexCard } from '@/lib/cards/types';
import { evaluateCard, SCENARIOS } from '@/lib/cards/valuation';

export interface PairLink {
  readonly title: string;
  readonly ids: readonly string[];
  readonly summary: string;
}

function show(row: CompareRow, v: number | string | boolean | null): string {
  if (v === null) return NOT_KNOWN;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string') return v;
  if (row.format === 'inr') return inr(v);
  if (row.format === 'pct') return pct(v);
  if (row.format === 'visits') return visits(v);
  return String(v);
}

const normalize = (value: string | null) => (value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
const SCENARIO_LABELS = { low_end: 'Low-end', base_case: 'Base-case', high_end: 'High-end' } as const;

function benefitText(benefit: BenefitRecord): string {
  if (/insurance|protection|accident cover/.test(normalize(benefit.category))) return 'Insurance cover only — excluded from cash value';
  const pricing = benefit.pricing;
  const resale = pricing.is_transferable_or_resellable === false ? 'Not transferable / resellable' : pricing.is_transferable_or_resellable === true ? inr(pricing.resale_base_case_inr) : NOT_KNOWN;
  return [
    `${benefit.quantity_per_year ?? NOT_KNOWN} ${benefit.unit ?? 'units'} / year`,
    `Stated base price: ${inr(pricing.base_case_value_inr)}`,
    `Stated direct cost: ${inr(pricing.benefit_cost_inr)}`,
    `Unlock spend: ${inr(pricing.spend_required_to_unlock_inr)}`,
    `Stated base resale price: ${resale}`,
    pricing.valuation_assumption,
  ].filter(Boolean).join(' · ');
}

/** Match IDs or normalized names; repeated source entries are shown once and never summed. */
function benefitRows(picked: readonly IndexCard[], full: ReadonlyMap<string, CardDoc>): CompareRow[] {
  type Group = { ids: Set<string>; names: Set<string>; label: string; members: Map<string, BenefitRecord[]> };
  const groups: Group[] = [];
  for (const card of picked) {
    for (const benefit of full.get(card.id)?.detail?.benefits_catalog ?? []) {
      const id = normalize(benefit.benefit_id);
      const name = normalize(benefit.benefit_name);
      const matches = groups.filter((group) => (id && group.ids.has(id)) || (name && group.names.has(name)));
      let group = matches[0];
      if (!group) {
        group = { ids: new Set(), names: new Set(), label: benefit.benefit_name || benefit.benefit_id || 'Unnamed benefit', members: new Map() };
        groups.push(group);
      }
      for (const other of matches.slice(1)) {
        for (const value of other.ids) group.ids.add(value);
        for (const value of other.names) group.names.add(value);
        for (const [cardId, entries] of other.members) group.members.set(cardId, [...(group.members.get(cardId) ?? []), ...entries]);
        groups.splice(groups.indexOf(other), 1);
      }
      if (id) group.ids.add(id);
      if (name) group.names.add(name);
      group.members.set(card.id, [...(group.members.get(card.id) ?? []), benefit]);
    }
  }
  return groups.map((group) => ({
    label: `Benefit · ${group.label}`,
    format: 'text',
    better: null,
    values: picked.map((card) => {
      const entries = group.members.get(card.id);
      if (!entries?.length) return null;
      if (entries.length > 1) return 'Unknown — repeated ID or name; source entries are not added together';
      return benefitText(entries[0]!);
    }),
  }));
}

function detailComparison(picked: readonly IndexCard[], docs: readonly CardDoc[]): { rows: CompareRow[]; warnings: string[] } {
  const full = new Map(docs.map((card) => [card.id, card]));
  const warnings = new Set<string>();
  const rows: CompareRow[] = [
    { label: 'Research category', values: picked.map((card) => card.category21 ? CATEGORY_21_LABELS[card.category21] : null), better: null, format: 'text' },
    { label: 'Confirmed lifetime free', values: picked.map((card) => card.isLtf ?? null), better: null, format: 'text' },
  ];
  for (const scenario of SCENARIOS) {
    const evaluated = picked.map((card) => {
      const record = full.get(card.id)?.detail;
      if (!record) return null;
      const use = evaluateCard(record, { scenario, mode: 'use' });
      const resale = evaluateCard(record, { scenario, mode: 'resale' });
      for (const warning of [...use.warnings, ...resale.warnings]) warnings.add(`${card.name}: ${warning}`);
      return { record, use, resale };
    });
    const label = SCENARIO_LABELS[scenario];
    rows.push(
      { label: `${label} · assumed annual spend`, values: evaluated.map((value) => value?.record.valuation_model.scenarios[scenario].assumed_annual_spend_inr ?? null), better: null, format: 'inr' },
      { label: `${label} · renewal fee incl. known tax`, values: evaluated.map((value) => value?.use.fee ?? null), better: 'lower', format: 'inr' },
      { label: `${label} · direct benefit cost (use)`, values: evaluated.map((value) => value?.use.directCost ?? null), better: 'lower', format: 'inr' },
      { label: `${label} · rewards`, values: evaluated.map((value) => value?.use.rewards ?? null), better: 'higher', format: 'inr' },
      { label: `${label} · perks and milestones`, values: evaluated.map((value) => value?.use.perks ?? null), better: 'higher', format: 'inr' },
      { label: `${label} · gross use value`, values: evaluated.map((value) => value?.use.gross ?? null), better: 'higher', format: 'inr' },
      { label: `${label} · net use value`, values: evaluated.map((value) => value?.use.net ?? null), better: 'higher', format: 'inr' },
      { label: `${label} · gross resale proceeds`, values: evaluated.map((value) => value?.resale.resale ?? null), better: 'higher', format: 'inr' },
      { label: `${label} · direct benefit cost (resale)`, values: evaluated.map((value) => value?.resale.directCost ?? null), better: 'lower', format: 'inr' },
      { label: `${label} · net resale value`, values: evaluated.map((value) => value?.resale.netResale ?? null), better: 'higher', format: 'inr' },
    );
  }
  rows.push(...benefitRows(picked, full));
  return { rows, warnings: [...warnings] };
}

type CompareGroup = { readonly label: string; readonly note: string; readonly tone: string; readonly rows: readonly CompareRow[] };
const CARD_TONES = ['violet', 'blue', 'emerald', 'violet'] as const;
const PRIMARY_GROUPS = [
  { label: 'Fees', note: 'Published charges and waiver thresholds', tone: 'violet' },
  { label: 'Rewards', note: 'Known rates, before caps and exclusions', tone: 'emerald' },
  { label: 'Access', note: 'Lounge visits and income requirement', tone: 'blue' },
  { label: 'Evidence', note: 'Identity, research category and data status', tone: 'violet' },
] as const;

function primaryGroup(row: CompareRow): string {
  if (row.label === 'Base reward rate' || row.label === 'Reward type' || row.label.startsWith('Reward on ')) return 'Rewards';
  if (row.format === 'visits' || row.label === 'Minimum income a year') return 'Access';
  if (row.label.includes('fee') || row.label === 'Forex markup' || row.label === 'Interest a month' || row.label === 'Confirmed lifetime free') return 'Fees';
  return 'Evidence';
}

function scenarioLabel(row: CompareRow): string | undefined {
  return Object.values(SCENARIO_LABELS).find((label) => row.label.startsWith(`${label} · `));
}

function knownLabel(row: CompareRow, tied: boolean): string {
  return `${tied ? 'Joint ' : ''}${row.better === 'lower' ? 'lowest' : 'highest'} known`;
}

function ComparisonTable({ picked, groups, onlyDiff, label, describedBy, primary = false, onRemove }: {
  readonly picked: readonly IndexCard[];
  readonly groups: readonly CompareGroup[];
  readonly onlyDiff: boolean;
  readonly label: string;
  readonly describedBy: string;
  readonly primary?: boolean;
  readonly onRemove?: (id: string) => void;
}) {
  const visible = groups.map((group) => ({ ...group, rows: onlyDiff ? group.rows.filter((row) => new Set(row.values).size > 1) : group.rows })).filter((group) => group.rows.length > 0);
  return (
    <div role="region" aria-label={label} aria-describedby={describedBy} tabIndex={0} className="cards-compare-scroll">
      <table className="cards-compare-table" data-testid={primary ? 'compare-table' : undefined}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col" className="cards-compare-feature">{primary ? 'At a glance' : 'Detail'}</th>
            {picked.map((card, column) => (
              <th key={card.id} scope="col" className={`cards-compare-card cards-compare-tone-${CARD_TONES[column]}`}>
                <div className="cards-compare-card-heading">
                  <div>
                    {primary && <span className="cards-compare-card-meta">{card.issuerName} · {card.type}</span>}
                    <Link href={cardHref(card)}>{card.name}</Link>
                  </div>
                  {onRemove && <button type="button" className="cards-compare-remove" aria-label={`Remove ${card.name}`} onClick={() => onRemove(card.id)}><XIcon className="size-4" aria-hidden="true" /></button>}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        {visible.map((group) => (
          <tbody key={group.label}>
            <tr className={`cards-compare-group cards-compare-tone-${group.tone}`}>
              <th scope="rowgroup" colSpan={picked.length + 1}>{group.label}<span>{group.note}</span></th>
            </tr>
            {group.rows.map((row, index) => {
              const best = bestColumns(row);
              return (
                <tr key={`${index}-${row.label}`}>
                  <th scope="row" className="cards-compare-row-label">{row.label}</th>
                  {row.values.map((value, column) => (
                    <td key={picked[column]?.id ?? column} className={best.includes(column) ? 'cards-compare-best' : undefined}>
                      <span className={value === null ? 'cards-compare-unknown' : undefined}>{row.label === 'Data checked' && value !== null ? (value === true ? 'Checked' : 'Not checked') : show(row, value)}</span>
                      {best.includes(column) && <span className="cards-compare-best-label">{knownLabel(row, best.length > 1)}</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        ))}
        {visible.length === 0 && <tbody><tr><td colSpan={picked.length + 1} className="cards-compare-empty">{picked.length < 2 ? 'Add another card to see differences.' : 'No differences in this section’s available data. Unknown values do not establish equivalence.'}</td></tr></tbody>}
      </table>
    </div>
  );
}

export default function CompareTool({ pairs }: { readonly pairs: readonly PairLink[] }) {
  const { cards, error, loading } = useCardIndex();
  const [ids, setIds] = useState<string[]>([]);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const byId = useMemo(() => new Map((cards ?? []).map((card) => [card.id, card])), [cards]);

  useEffect(() => {
    const available = cards ? new Set(cards.map((card) => card.id)) : undefined;
    const restore = () => {
      setIds(parseCompareIds(window.location.search, available));
      setOnlyDiff(new URLSearchParams(window.location.search).get('diff') === '1');
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [cards]);

  const update = (next: readonly string[], diff = onlyDiff) => {
    const clean = parseCompareIds(`cards=${encodeURIComponent(next.join(','))}`, new Set(byId.keys()));
    setIds(clean);
    setOnlyDiff(diff);
    const search = compareSearch(window.location.search, clean, diff);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
  };
  const picked = useMemo(() => ids.map((id) => byId.get(id)).filter((card): card is IndexCard => card !== undefined), [ids, byId]);
  const selected = useSelectedCards(picked);
  const baseRows = useMemo(() => compareRows(picked), [picked]);
  const detail = useMemo(() => detailComparison(picked, selected.cards), [picked, selected.cards]);
  const primaryRows = [...baseRows, ...detail.rows.filter((row) => !scenarioLabel(row) && !row.label.startsWith('Benefit · '))];
  const primaryGroups = PRIMARY_GROUPS.map((group) => ({ ...group, rows: primaryRows.filter((row) => primaryGroup(row) === group.label) }));
  const scenarioGroups = Object.values(SCENARIO_LABELS).map((label) => ({ label, note: 'Documented assumptions; use and resale are alternatives', tone: 'blue', rows: detail.rows.filter((row) => scenarioLabel(row) === label) }));
  const benefits = detail.rows.filter((row) => row.label.startsWith('Benefit · '));
  const highlights = baseRows.filter((row) => ['Annual fee (before GST)', 'Forex markup', 'Base reward rate', 'Domestic lounge visits'].includes(row.label)).flatMap((row) => {
    const best = bestColumns(row);
    if (!best.length) return [];
    return [{ label: row.label, text: `${best.map((column) => picked[column]?.name).join(' / ')}: ${show(row, row.values[best[0]!]!)} (${knownLabel(row, best.length > 1)})` }];
  });
  // Preserve the original public, deterministic context and the existing opt-in AI privacy controls.
  const context = picked.length >= 2 ? baseRows.map((row) => `${row.label}: ${row.values.map((value) => show(row, value)).join(' | ')}`).join('\n') : '';

  return (
    <div className="cards-compare min-w-0 space-y-4">
      <LoadState error={error} loading={loading} />
      <section aria-label="Choose comparison cards" className="cards-compare-picker space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium" aria-live="polite">{picked.length} of {MAX_COMPARE} cards selected</p>
          {picked.length > 0 && <Button variant="ghost" size="sm" onClick={() => update([], false)}>Clear all</Button>}
        </div>
        {picked.length < MAX_COMPARE ? (
          <CardPicker cards={cards} label={`Add a card (${picked.length} of ${MAX_COMPARE})`} exclude={picked.map((card) => card.id)} onPick={(card) => update([...picked.map((item) => item.id), card.id])} />
        ) : <p className="text-sm text-muted-foreground">Comparison is full. Remove a card below to add another.</p>}
        <p className="text-xs text-muted-foreground">Selections and differences are saved in this URL. Full data is loaded only for your chosen issuers.</p>
      </section>

      {picked.length === 0 && pairs.length > 0 && (
        <section aria-labelledby="pairs" className="space-y-3">
          <h2 id="pairs" className="text-lg font-semibold">Popular pairs</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {pairs.map((pair) => (
              <li key={pair.title} className="min-w-0 rounded-xl border bg-card p-4 text-sm">
                <Link className="break-words rounded font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href={compareHref(pair.ids)} onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  update(pair.ids);
                }}>{pair.title}</Link>
                <p className="mt-2 text-xs text-muted-foreground">{pair.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {picked.length === 0 && !loading && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Choose up to four cards to compare fees, rewards, benefits and supported valuation scenarios.</p>}

      {picked.length > 0 && (
        <>
          <section aria-labelledby="compare-primary-heading" className="cards-compare-primary">
            <div className="cards-compare-toolbar">
              <h2 id="compare-primary-heading">Your cards, side by side</h2>
              <label>
                <input name="diff" className="size-4 accent-primary" type="checkbox" checked={onlyDiff} onChange={(event) => update(ids, event.target.checked)} />Show differences only
              </label>
            </div>
            <p id="compare-key" className="cards-compare-key">Lowest / highest known compares reported numbers in a row, not an overall winning card. Unknown is not zero. Swipe, or focus a table and use the arrow keys, to scroll sideways.</p>
            <ComparisonTable picked={picked} groups={primaryGroups} onlyDiff={onlyDiff} label="Scrollable card comparison" describedBy="compare-key" primary onRemove={(id) => update(ids.filter((value) => value !== id))} />
          </section>
          {picked.length >= 2 && <section aria-labelledby="compare-highlights-heading" className="cards-compare-highlights" data-testid="compare-summary">
            <h2 id="compare-highlights-heading">Best-known figures, not a verdict</h2>
            {highlights.length > 0 ? <ul>{highlights.map((highlight) => <li key={highlight.label}><strong>{highlight.label}</strong><span>{highlight.text}</span></li>)}</ul> : <p>No distinct best-known figures for annual fee, forex markup, base reward rate or domestic lounge visits.</p>}
            <p>These signals compare at least two known values. Missing values, eligibility, caps and conditions can change what suits you.</p>
          </section>}
          <section aria-labelledby="compare-detail-heading" className="cards-compare-details">
            <h2 id="compare-detail-heading">Scenarios & benefit details</h2>
            <p className="cards-compare-detail-intro">Open a section for the full figures. The differences filter applies here too.</p>
            <LoadState error={selected.error} loading={selected.loading} />
            <details className="cards-compare-disclosure">
              <summary>How to read valuation scenarios</summary>
              <p id="compare-assumptions" className="cards-compare-disclosure-body">Scenarios use each card’s documented annual-spend assumptions and renewal fees. Use and resale are alternatives, never added. Benefit prices follow the stated unit and valuation assumption, not guaranteed savings. Missing data is unknown; absence is not zero. Compare assumptions before comparing net values.</p>
            </details>
            {scenarioGroups.map((group) => <details key={group.label} className="cards-compare-disclosure">
              <summary>{group.label} scenario <span>{group.rows.length} figures · use and resale shown separately</span></summary>
              <div className="cards-compare-disclosure-body">
                <p id={`compare-scenario-${group.label}`} className="cards-compare-detail-intro">Compare each card’s assumed annual spend first. Known row values are not like-for-like savings when assumptions differ; use and resale are alternatives, never added.</p>
                <ComparisonTable picked={picked} groups={[group]} onlyDiff={onlyDiff} label={`${group.label} scenario comparison`} describedBy={`compare-scenario-${group.label}`} />
              </div>
            </details>)}
            <details className="cards-compare-disclosure">
              <summary>Benefit-level pricing <span>{benefits.length} matched benefits · stated prices and conditions</span></summary>
              <div className="cards-compare-disclosure-body">
                <p id="compare-benefit-note" className="cards-compare-detail-intro">Stated prices follow the source’s unit and valuation assumption, not guaranteed savings. Repeated IDs or names are not added together. Insurance cover is excluded from cash value.</p>
                {benefits.length > 0 ? <ComparisonTable picked={picked} groups={[{ label: 'Benefits', note: 'Stated quantities, direct costs, unlock spend and resale', tone: 'emerald', rows: benefits }]} onlyDiff={onlyDiff} label="Benefit-level pricing comparison" describedBy="compare-benefit-note" /> : <p className="cards-compare-detail-intro">{selected.loading ? 'Loading benefit-level pricing…' : selected.error ? 'Benefit-level pricing could not be loaded. See the data error above.' : 'Benefit-level pricing is not yet available for these selections. Unknown scenarios are not estimates of zero.'}</p>}
              </div>
            </details>
            {detail.warnings.length > 0 && <details className="cards-compare-disclosure cards-compare-warnings"><summary>Valuation assumptions and gaps <span>{detail.warnings.length} warnings to review before using scenario values</span></summary><ul className="cards-compare-warning-list">{detail.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
          </section>
          {context && <AiPanel feature="cards.compare" title="Explain this comparison (optional AI)" instruction="You explain a side-by-side comparison of Indian cards in plain English, in under 120 words." context={context} label="Explain" />}
        </>
      )}
    </div>
  );
}
