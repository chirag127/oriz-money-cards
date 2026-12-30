import { describe, expect, it } from 'vitest';
import { compareRows, toIndexCard } from '@/lib/cards/engine';
import { createEmptyRecord } from '@/lib/cards/research';
import {
  compareSearch,
  DEFAULT_SCREENER,
  filterCards,
  parseCompareIds,
  parseScreenerFilters,
  screenerSearch,
} from '@/lib/cards/screener';
import type { CardDoc, IndexCard } from '@/lib/cards/types';

const CARD: IndexCard = {
  id: 'example-card',
  name: 'Example card',
  issuerId: 'example-bank',
  issuerName: 'Example Bank',
  type: 'credit',
  networks: ['RuPay'],
  status: 'active',
  confidence: 'low',
  joiningInr: null,
  annualInr: null,
  waiverSpendInr: null,
  forexPct: null,
  interestMonthlyPct: null,
  basePct: null,
  rates: {},
  pointValueInr: null,
  rewardCurrency: null,
  loungeDomestic: null,
  loungeInternational: null,
  loungeRailway: null,
  upi: null,
  minIncomeInr: null,
};

const LEGACY: CardDoc = {
  ...CARD,
  issuerKind: null,
  tier: null,
  coBrand: null,
  lastVerified: null,
  origin: 'legacy',
  filledFromLegacy: false,
  fees: { joiningInr: 0, annualInr: 0, waiverSpendInr: null, waiverText: null, forexPct: 3.5, addOnInr: null },
  interest: { monthlyPct: 3.6, annualPct: null },
  rewards: {
    currency: 'Cashback', program: null, basePct: 1.5, baseText: null,
    rates: [{ category: 'online', pct: 5, text: 'Selected merchants' }],
    pointValueInr: 1, welcome: null, welcomeValueInr: null, milestones: [], expiry: null,
  },
  lounge: { domestic: 4, international: 2, railway: 1, programs: [], notes: [] },
  eligibility: { minIncomeInr: 600000, minAge: null, maxAge: null, minCreditScore: null, notes: [] },
  features: { contactless: null, upi: true, international: null },
  insurance: [], benefits: [], sources: [], summary: null, bestFor: [],
  links: { product: null, apply: null, mitc: null, kfs: null },
};

describe('authoritative detail in finder and comparison', () => {
  it('uses corrected detail fees and rates without modifying the original catalog card', () => {
    const detail = createEmptyRecord({ id: LEGACY.id, name: LEGACY.name, bank_slug: LEGACY.issuerId, bank_name: LEGACY.issuerName });
    detail.fees_and_charges.joining_fee_inr = 500;
    detail.fees_and_charges.annual_fee_inr = 500;
    detail.fees_and_charges.annual_fee_waiver_spend_inr = 350000;
    detail.fees_and_charges.interest_rate_monthly_pct = 3.75;
    detail.rewards.base_reward_pct = 1;
    const enriched = { ...LEGACY, detail };
    const before = structuredClone(enriched);
    const projected = toIndexCard(enriched);
    expect(projected).toMatchObject({ joiningInr: 500, annualInr: 500, waiverSpendInr: 350000, interestMonthlyPct: 3.75, basePct: 1 });
    expect(filterCards([projected], { ...DEFAULT_SCREENER, fee: 'free' })).toEqual([]);
    expect(filterCards([projected], { ...DEFAULT_SCREENER, fee: 'waivable' })).toEqual([projected]);
    const rival = { ...CARD, id: 'rival', basePct: 1.25 };
    expect(filterCards([projected, rival], { ...DEFAULT_SCREENER, sort: 'reward' }).map((card) => card.id)).toEqual(['rival', projected.id]);
    const rows = compareRows([projected]);
    expect(rows.find((row) => row.label === 'Base reward rate')?.values).toEqual([1]);
    expect(rows.find((row) => row.label === 'Interest a month')?.values).toEqual([3.75]);
    expect(rows.find((row) => row.label === 'Annual fee waived on yearly spend of')?.values).toEqual([350000]);
    expect(enriched).toEqual(before);
  });

  it('keeps explicit detail unknowns rather than reviving superseded legacy values', () => {
    const detail = createEmptyRecord({ id: LEGACY.id, name: LEGACY.name, bank_slug: LEGACY.issuerId, bank_name: LEGACY.issuerName });
    const projected = toIndexCard({ ...LEGACY, detail });
    expect(projected).toMatchObject({ joiningInr: null, annualInr: null, waiverSpendInr: null, forexPct: null, interestMonthlyPct: null, basePct: null, pointValueInr: null, rewardCurrency: null, loungeDomestic: null, loungeInternational: null, loungeRailway: null, upi: null, minIncomeInr: null, networks: [], rates: {} });
    expect(filterCards([projected], { ...DEFAULT_SCREENER, fee: 'free' })).toEqual([]);
    expect(compareRows([projected]).find((row) => row.label === 'Base reward rate')?.values).toEqual([null]);
    expect(toIndexCard(LEGACY)).toMatchObject({ annualInr: 0, basePct: 1.5, interestMonthlyPct: 3.6, rates: { online: 5 } });
  });

  it('retains display-only earn wording and gated quarterly lounge terms without changing numeric filters', () => {
    const detail = createEmptyRecord({ id: LEGACY.id, name: LEGACY.name, bank_slug: LEGACY.issuerId, bank_name: LEGACY.issuerName });
    detail.rewards.base_earn_raw = '2 points per ₹100 spent';
    Object.assign(detail.lounge_access.domestic_airport, {
      enabled: true, visits_count: 2, period: 'calendar_quarter',
      spend_condition_inr: 75000, spend_condition_period: 'previous_calendar_quarter',
    });
    const projected = toIndexCard({ ...LEGACY, detail });
    expect(projected.rewardText).toBe('2 points per ₹100 spent');
    expect(projected.basePct).toBeNull();
    expect(projected.loungeDomestic).toBeNull();
    expect(projected.loungeDetails?.domestic).toMatchObject({
      enabled: true, visits_count: 2, period: 'calendar_quarter',
      spend_condition_inr: 75000, spend_condition_period: 'previous_calendar_quarter',
    });
    expect(filterCards([projected], { ...DEFAULT_SCREENER, lounge: 'domestic' })).toEqual([]);
  });

  it('does not flatten merchant-restricted or capped rates into universal rewards', () => {
    const detail = createEmptyRecord({ id: LEGACY.id, name: LEGACY.name, bank_slug: LEGACY.issuerId, bank_name: LEGACY.issuerName });
    detail.category_rates.online = { reward_pct: 5, monthly_cap_inr: null, notes: 'Only at the co-brand merchant' };
    detail.category_rates.dining = { reward_pct: 4, monthly_cap_inr: 500, notes: null };
    detail.category_rates.fuel = { reward_pct: 1, monthly_cap_inr: null, notes: null };
    detail.rewards.accelerated_rules.push({ reward_pct: 10, spend_min_inr: null, spend_max_inr: null, monthly_cap_inr: null, category: 'online', earn_rate_raw: null, period: null, conditions: 'Selected merchant only' });
    const projected = toIndexCard({ ...LEGACY, detail });
    expect(projected.rates).toEqual({ fuel: 1 });
    expect(compareRows([projected]).find((row) => row.label === 'Reward on online shopping')?.values).toEqual([null]);
  });
});

describe('finder URL preferences', () => {
  it('restores all public preferences and retains unrelated parameters', () => {
    const filters = {
      ...DEFAULT_SCREENER,
      q: 'Rewards & travel',
      type: 'credit' as const,
      issuer: 'example-bank',
      network: 'RuPay',
      fee: 'waivable' as const,
      lounge: 'both' as const,
      category21: 'travel_airlines_credit' as const,
      ltfOnly: true,
      upiOnly: true,
      checkedOnly: true,
      sort: 'resale' as const,
    };
    const query = screenerSearch('?ref=guide&cards=example-card&diff=1', filters);
    expect(parseScreenerFilters(query)).toEqual(filters);
    const params = new URLSearchParams(query);
    expect(params.get('ref')).toBe('guide');
    expect(params.get('cards')).toBe('example-card');
    expect(params.get('diff')).toBe('1');
    const reset = new URLSearchParams(screenerSearch(query, DEFAULT_SCREENER));
    expect([...reset.entries()]).toEqual([
      ['ref', 'guide'],
      ['cards', 'example-card'],
      ['diff', '1'],
    ]);
  });

  it('rejects unrecognized choices and does not interpret arbitrary strings as checked', () => {
    expect(parseScreenerFilters('?type=loan&fee=-1&lounge=vip&category=made-up&sort=guess&ltf=true&upi=0&checked=yes'))
      .toEqual(DEFAULT_SCREENER);
  });
});

describe('finder known values', () => {
  it('does not infer lifetime-free status or a category from zero annual fees', () => {
    const annualFree = { ...CARD, id: 'annual-free', annualInr: 0 };
    const confirmed = { ...CARD, id: 'confirmed', isLtf: true, category21: 'ltf_credit' as const };
    expect(filterCards([annualFree, confirmed], { ...DEFAULT_SCREENER, fee: 'free' }).map((card) => card.id))
      .toEqual(['annual-free']);
    expect(filterCards([annualFree, confirmed], { ...DEFAULT_SCREENER, ltfOnly: true }).map((card) => card.id))
      .toEqual(['confirmed']);
    expect(filterCards([annualFree, confirmed], { ...DEFAULT_SCREENER, category21: 'ltf_credit' }).map((card) => card.id))
      .toEqual(['confirmed']);
  });

  it('orders known net amounts descending, including negative values, before all unknowns', () => {
    const cards: IndexCard[] = [
      { ...CARD, id: 'unknown', name: 'A unknown' },
      { ...CARD, id: 'negative', name: 'Negative', valuationBase: -100, resaleBase: -100 },
      { ...CARD, id: 'zero', name: 'Zero', valuationBase: 0, resaleBase: 0 },
      { ...CARD, id: 'positive', name: 'Positive', valuationBase: 500, resaleBase: 500 },
      { ...CARD, id: 'invalid', name: 'B invalid', valuationBase: Number.NaN, resaleBase: Number.POSITIVE_INFINITY },
      { ...CARD, id: 'null', name: 'C null', valuationBase: null, resaleBase: null },
    ];
    for (const sort of ['valuation', 'resale'] as const) {
      expect(filterCards(cards, { ...DEFAULT_SCREENER, sort }).map((card) => card.id))
        .toEqual(['positive', 'zero', 'negative', 'unknown', 'invalid', 'null']);
    }
  });
});

describe('comparison URL preferences', () => {
  it('discards invalid, absent and duplicate IDs before applying the four-card limit', () => {
    const available = new Set(['a', 'b', 'c', 'd', 'e']);
    expect(parseCompareIds('?cards=missing,a,BAD!,a,b,c,d,e', available)).toEqual(['a', 'b', 'c', 'd']);
    expect(parseCompareIds('?cards=a,%20b%20,a,BAD!,c,d,e')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseCompareIds('')).toEqual([]);
  });

  it('restores differences and preserves unrelated parameters through update and clear', () => {
    const query = compareSearch('?ref=guide&category=ltf_credit&cards=old&diff=0', ['b', 'a', 'b', 'bad!', 'c', 'd', 'e'], true);
    expect(parseCompareIds(query)).toEqual(['b', 'a', 'c', 'd']);
    const params = new URLSearchParams(query);
    expect(params.get('diff')).toBe('1');
    expect(params.get('ref')).toBe('guide');
    expect(params.get('category')).toBe('ltf_credit');
    const cleared = new URLSearchParams(compareSearch(query, [], false));
    expect(cleared.has('cards')).toBe(false);
    expect(cleared.has('diff')).toBe(false);
    expect(cleared.get('ref')).toBe('guide');
    expect(cleared.get('category')).toBe('ltf_credit');
  });
});
