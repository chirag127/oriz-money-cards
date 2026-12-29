import { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { CardPicker } from '@/components/cards/CardPicker';
import { LoadState } from '@/components/cards/bits';
import Link from '@/components/Link';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/primitives';
import { useCardIndex, useSelectedCards } from '@/lib/cards/client-data';
import { inr } from '@/lib/cards/format';
import { cardHref } from '@/lib/cards/paths';
import { SCENARIOS, evaluateCard, type Scenario } from '@/lib/cards/valuation';

const ScenarioChart = lazy(() => import('./ScenarioChart'));
const BUCKETS = ['online', 'offline', 'dining', 'travel', 'utilities', 'fuel', 'upi', 'forex', 'rent', 'education'] as const;
const LABELS: Record<(typeof BUCKETS)[number], string> = { online: 'Online shopping', offline: 'Other offline purchases', dining: 'Dining', travel: 'Travel', utilities: 'Utilities', fuel: 'Fuel', upi: 'Other UPI purchases', forex: 'Other foreign-currency purchases', rent: 'Rent', education: 'Education' };
const SCENARIO_LABELS: Record<Scenario, string> = { low_end: 'Low end', base_case: 'Base case', high_end: 'High end' };
const COMPONENTS = [ ['fee', 'Card fee'], ['directCost', 'Benefit costs'], ['rewards', 'Rewards'], ['perks', 'Perks and milestones'], ['gross', 'Gross use value'], ['resale', 'Resale proceeds'], ['net', 'Net use value'], ['netResale', 'Net resale value'] ] as const;

export default function EstimateTool() {
  const id = useId();
  const { cards: index, loading, error } = useCardIndex();
  const [cardId, setCardId] = useState('');
  const [monthly, setMonthly] = useState<Record<string, string>>({});
  const [period, setPeriod] = useState<'first_year' | 'renewal'>('renewal');
  const [mode, setMode] = useState<'use' | 'resale'>('use');
  const [scenario, setScenario] = useState<Scenario>('base_case');
  useEffect(() => { const restore = () => setCardId(new URLSearchParams(window.location.search).get('card') ?? ''); restore(); window.addEventListener('popstate', restore); return () => window.removeEventListener('popstate', restore); }, []);
  const picked = useMemo(() => index?.filter((card) => card.id === cardId) ?? [], [index, cardId]);
  const full = useSelectedCards(picked);
  const card = full.cards.find((entry) => entry.id === cardId);
  const invalid = BUCKETS.some((key) => monthly[key] !== undefined && monthly[key] !== '' && (!Number.isFinite(Number(monthly[key])) || Number(monthly[key]) < 0));
  const monthlySpend = useMemo(() => Object.fromEntries(BUCKETS.map((key) => [key, monthly[key] === '' || monthly[key] === undefined ? 0 : Number(monthly[key])])), [monthly]);
  const total = Object.values(monthlySpend).reduce((sum, value) => sum + value, 0);
  const results = useMemo(() => card?.detail && !invalid ? SCENARIOS.map((key) => ({ key, result: evaluateCard(card.detail!, { monthlySpend, period, mode, scenario: key }) })) : [], [card, monthlySpend, period, mode, invalid]);
  const current = results.find((entry) => entry.key === scenario)?.result;
  const chartRows = results.map(({ key, result }) => ({ name: SCENARIO_LABELS[key], value: mode === 'use' ? result.net : result.netResale }));
  const choose = (next: string) => { setCardId(next); const url = new URL(window.location.href); if (next) url.searchParams.set('card', next); else url.searchParams.delete('card'); window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`); };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <p className="mb-4 text-sm text-muted-foreground">Your spending stays in this tab. Only the public card ID is shareable. No account, saved profile or upload is required.</p>
        <LoadState error={error} loading={loading} />
        <CardPicker cards={index} label="Choose a card to estimate" onPick={(item) => choose(item.id)} />
        {cardId && index && picked.length === 0 && <p role="status" className="mt-3 text-sm">That card is not in this catalog. Search for another card above.</p>}
        {picked[0] && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 p-4"><div><p className="font-semibold">{picked[0].name}</p><p className="text-sm text-muted-foreground">{picked[0].issuerName}</p></div><Link href={cardHref(picked[0])} className="text-sm font-medium underline underline-offset-4">Read card evidence</Link></div>}
      </div>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby={`${id}-spend`}>
          <h2 id={`${id}-spend`} className="text-xl font-semibold">Your monthly spending</h2>
          <p className="mt-2 text-sm text-muted-foreground">Count each purchase once. Use the UPI and foreign-currency buckets only for purchases not already assigned elsewhere. Blank amounts mean no planned spend.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {BUCKETS.map((key) => <div key={key} className="grid gap-1.5"><label htmlFor={`${id}-${key}`} className="text-sm font-medium">{LABELS[key]} (₹)</label><input id={`${id}-${key}`} name={`monthly-${key}`} type="number" inputMode="decimal" autoComplete="off" min="0" step="1" value={monthly[key] ?? ''} placeholder="0" aria-invalid={monthly[key] !== undefined && monthly[key] !== '' && (!Number.isFinite(Number(monthly[key])) || Number(monthly[key]) < 0)} onChange={(event) => setMonthly((previous) => ({ ...previous, [key]: event.target.value }))} className="min-h-11 min-w-0 rounded-md border border-input bg-background px-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>)}
          </div>
          {invalid && <p role="alert" className="mt-3 text-sm text-destructive">Enter nonnegative finite amounts to calculate a scenario.</p>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm">Monthly total <strong className="tabular-nums">{invalid ? 'Unavailable' : inr(total)}</strong></p><Button type="button" variant="outline" onClick={() => setMonthly({})}>Clear spending</Button></div>
        </section>
        <section className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby={`${id}-result`}>
          <h2 id={`${id}-result`} className="text-xl font-semibold">Calculated scenarios</h2>
          <p className="mt-2 text-sm text-muted-foreground">Issuer terms, recorded editorial assumptions and your hypothetical spending are different inputs. A calculated amount does not verify those inputs or confirm eligibility.</p>
          <div className="my-5 grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5"><label htmlFor={`${id}-period`} className="text-sm font-medium">Fee period</label><NativeSelect id={`${id}-period`} className="w-full" value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}><option value="renewal">Renewal year</option><option value="first_year">First year</option></NativeSelect></div>
            <div className="grid gap-1.5"><label htmlFor={`${id}-mode`} className="text-sm font-medium">Value mode</label><NativeSelect id={`${id}-mode`} className="w-full" value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="use">Use benefits</option><option value="resale">Resale proceeds</option></NativeSelect></div>
            <div className="grid gap-1.5"><label htmlFor={`${id}-scenario`} className="text-sm font-medium">Scenario</label><NativeSelect id={`${id}-scenario`} className="w-full" value={scenario} onChange={(event) => setScenario(event.target.value as Scenario)}>{SCENARIOS.map((key) => <option key={key} value={key}>{SCENARIO_LABELS[key]}</option>)}</NativeSelect></div>
          </div>
          <LoadState loading={full.loading} error={full.error} />
          {!cardId && <p role="status" className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">Choose a card to explore its recorded fees, rewards, benefit assumptions and calculation limits.</p>}
          {card && !card.detail && <p role="status">Detailed evidence is unavailable for this card.</p>}
          {current && <><div className="mb-5 rounded-xl bg-muted/50 p-4" aria-live="polite"><p className="text-sm text-muted-foreground">{SCENARIO_LABELS[scenario]} · {period === 'first_year' ? 'first year' : 'renewal year'} · {mode === 'use' ? 'net use value' : 'net resale value'}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{inr(mode === 'use' ? current.net : current.netResale)}</p><p className="mt-2 text-xs text-muted-foreground">{current.complete ? 'Numerically complete for this calculation: every required component has an amount.' : 'Numerically incomplete: unknown or unsupported amounts remain unavailable, not zero.'} Numerical completeness is not issuer verification, complete research coverage or a guarantee of realizable value. Check the card’s evidence, research gaps and assumptions.</p></div><Suspense fallback={<p role="status" className="text-sm">Loading chart… The exact amounts are in the table below.</p>}><ScenarioChart rows={chartRows} tableId={`${id}-table`} /></Suspense></>}
        </section>
      </div>
      {results.length > 0 && <section className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6"><h2 className="mb-4 text-xl font-semibold">Exact scenario breakdown</h2><div role="region" aria-label="Scenario data table" tabIndex={0} className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring"><table id={`${id}-table`} className="w-full min-w-[36rem] text-sm tabular-nums"><caption className="pb-4 text-left text-muted-foreground">Annual amounts in Indian rupees. Use value and resale proceeds are alternatives, never added together.</caption><thead><tr className="border-b"><th scope="col" className="p-3 text-left">Component</th>{results.map(({ key }) => <th scope="col" key={key} className="p-3 text-right">{SCENARIO_LABELS[key]}</th>)}</tr></thead><tbody>{COMPONENTS.filter(([key]) => mode === 'use' ? key !== 'netResale' && key !== 'resale' : key !== 'net' && key !== 'gross').map(([key, label]) => <tr key={key} className="border-b last:border-0"><th scope="row" className="p-3 text-left font-medium">{label}</th>{results.map(({ key: scenarioKey, result }) => <td key={scenarioKey} className="whitespace-nowrap p-3 text-right">{inr(result[key])}</td>)}</tr>)}</tbody></table></div>{current && current.warnings.length > 0 && <details className="mt-5 rounded-xl border p-4" open><summary className="cursor-pointer font-medium">Evidence limits and assumptions</summary><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{current.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}</section>}
    </div>
  );
}
