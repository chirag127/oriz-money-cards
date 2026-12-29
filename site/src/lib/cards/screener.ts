// Filter, sort and URL-selection helpers for the card screener and compare tool.
import { MAX_COMPARE } from './engine.ts';
import { CATEGORY_21, type Category21 } from './research.ts';
import { CARD_TYPES, type CardType, type IndexCard } from './types.ts';

export type FeeBand = 'any' | 'free' | '500' | '1500' | '5000' | 'waivable';
export type LoungeMode = 'any' | 'domestic' | 'international' | 'both';
export type SortKey = 'name' | 'annual' | 'joining' | 'forex' | 'lounge' | 'reward' | 'valuation' | 'resale';

export interface ScreenerFilters {
  readonly q: string;
  readonly type: CardType | 'any';
  readonly issuer: string;
  readonly network: string;
  readonly fee: FeeBand;
  readonly lounge: LoungeMode;
  readonly upiOnly: boolean;
  readonly checkedOnly: boolean;
  readonly category21: Category21 | 'any';
  readonly ltfOnly: boolean;
  readonly sort: SortKey;
}

export const DEFAULT_SCREENER: ScreenerFilters = {
  q: '',
  type: 'any',
  issuer: 'any',
  network: 'any',
  fee: 'any',
  lounge: 'any',
  upiOnly: false,
  checkedOnly: false,
  category21: 'any',
  ltfOnly: false,
  sort: 'name',
};

function nullLast(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * dir;
}

const loungeTotal = (c: IndexCard): number | null => {
  if (c.loungeDomestic === null && c.loungeInternational === null) return null;
  const d = c.loungeDomestic === null ? 0 : c.loungeDomestic < 0 ? 1000 : c.loungeDomestic;
  const i = c.loungeInternational === null ? 0 : c.loungeInternational < 0 ? 1000 : c.loungeInternational;
  return d + i;
};

function feeOk(c: IndexCard, fee: FeeBand): boolean {
  if (fee === 'any') return true;
  if (fee === 'waivable') return c.waiverSpendInr !== null || c.annualInr === 0;
  if (c.annualInr === null) return false;
  if (fee === 'free') return c.annualInr === 0;
  return c.annualInr <= Number(fee);
}

function loungeOk(c: IndexCard, lounge: LoungeMode): boolean {
  const dom = (c.loungeDomestic ?? 0) !== 0;
  const intl = (c.loungeInternational ?? 0) !== 0;
  if (lounge === 'any') return true;
  if (lounge === 'domestic') return dom;
  if (lounge === 'international') return intl;
  return dom && intl;
}

export function filterCards(cards: readonly IndexCard[], f: ScreenerFilters): IndexCard[] {
  const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const out = cards.filter((c) => {
    if (f.checkedOnly && c.confidence === 'low') return false;
    if (f.type !== 'any' && c.type !== f.type) return false;
    if (f.issuer !== 'any' && c.issuerId !== f.issuer) return false;
    if (f.network !== 'any' && !c.networks.includes(f.network)) return false;
    if (f.upiOnly && c.upi !== true) return false;
    if (f.category21 !== 'any' && c.category21 !== f.category21) return false;
    if (f.ltfOnly && c.isLtf !== true) return false;
    if (!feeOk(c, f.fee)) return false;
    if (!loungeOk(c, f.lounge)) return false;
    if (words.length > 0) {
      const hay = `${c.name} ${c.issuerName} ${c.networks.join(' ')} ${c.rewardCurrency ?? ''}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });

  const byName = (a: IndexCard, b: IndexCard) => a.name.localeCompare(b.name, 'en');
  out.sort((a, b) => {
    let cmp = 0;
    if (f.sort === 'annual') cmp = nullLast(a.annualInr, b.annualInr, 1);
    else if (f.sort === 'joining') cmp = nullLast(a.joiningInr, b.joiningInr, 1);
    else if (f.sort === 'forex') cmp = nullLast(a.forexPct, b.forexPct, 1);
    else if (f.sort === 'lounge') cmp = nullLast(loungeTotal(a), loungeTotal(b), -1);
    else if (f.sort === 'reward') cmp = nullLast(a.basePct, b.basePct, -1);
    else if (f.sort === 'valuation') cmp = nullLast(knownAmount(a.valuationBase), knownAmount(b.valuationBase), -1);
    else if (f.sort === 'resale') cmp = nullLast(knownAmount(a.resaleBase), knownAmount(b.resaleBase), -1);
    return cmp !== 0 ? cmp : byName(a, b);
  });
  return out;
}

function knownAmount(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function option<T extends string>(value: string | null, choices: readonly T[], fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback;
}

/** Only public catalog preferences belong here; financial inputs never enter the URL. */
export function parseScreenerFilters(search: string): ScreenerFilters {
  const params = new URLSearchParams(search);
  return {
    q: params.get('q') ?? '',
    type: option(params.get('type'), ['any', ...CARD_TYPES], 'any'),
    issuer: params.get('issuer') || 'any',
    network: params.get('network') || 'any',
    fee: option(params.get('fee'), ['any', 'free', '500', '1500', '5000', 'waivable'], 'any'),
    lounge: option(params.get('lounge'), ['any', 'domestic', 'international', 'both'], 'any'),
    sort: option(params.get('sort'), ['name', 'annual', 'joining', 'forex', 'lounge', 'reward', 'valuation', 'resale'], 'name'),
    category21: option(params.get('category'), ['any', ...CATEGORY_21], 'any'),
    upiOnly: params.get('upi') === '1',
    checkedOnly: params.get('checked') === '1',
    ltfOnly: params.get('ltf') === '1',
  };
}

/** Updates owned parameters without dropping unrelated query parameters. */
export function screenerSearch(search: string, filters: ScreenerFilters): string {
  const params = new URLSearchParams(search);
  const values: Record<string, string | null> = {
    q: filters.q || null,
    type: filters.type === 'any' ? null : filters.type,
    issuer: filters.issuer === 'any' ? null : filters.issuer,
    network: filters.network === 'any' ? null : filters.network,
    fee: filters.fee === 'any' ? null : filters.fee,
    lounge: filters.lounge === 'any' ? null : filters.lounge,
    sort: filters.sort === 'name' ? null : filters.sort,
    category: filters.category21 === 'any' ? null : filters.category21,
    upi: filters.upiOnly ? '1' : null,
    checked: filters.checkedOnly ? '1' : null,
    ltf: filters.ltfOnly ? '1' : null,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  return params.toString();
}

/** Filters catalog membership before capping, so invalid IDs do not consume a slot. */
export function parseCompareIds(search: string, availableIds?: ReadonlySet<string>): string[] {
  const raw = new URLSearchParams(search).get('cards') ?? '';
  const ids = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && (!availableIds || availableIds.has(s)));
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

export function compareSearch(search: string, ids: readonly string[], onlyDiff: boolean): string {
  const params = new URLSearchParams(search);
  const clean = parseCompareIds(`cards=${encodeURIComponent(ids.join(','))}`);
  if (clean.length > 0) params.set('cards', clean.join(','));
  else params.delete('cards');
  if (onlyDiff) params.set('diff', '1');
  else params.delete('diff');
  return params.toString();
}
