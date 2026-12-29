import { describe, expect, it } from 'vitest';
import { toIndexCard } from '@/lib/cards/engine';
import { explainCard } from '@/lib/cards/explainer';
import { getIssuers, getPopularPairs, loadAllCards } from '@/lib/cards/loader';
import {
  checkedVisits,
  fillFromLegacy,
  fromChecked,
  fromLegacy,
  legacyVisits,
  matchKey,
  mergeDatasets,
} from '@/lib/cards/migrate';
import { cardHref, hasStaticPage } from '@/lib/cards/paths';
import { DEFAULT_SCREENER, filterCards, parseCompareIds } from '@/lib/cards/screener';

const CHECKED = {
  schemaVersion: '1.1',
  id: 'hdfc-bank-millennia-credit-card',
  meta: {
    status: 'active',
    lastVerified: '2026-12-09',
    confidence: 'low',
    sources: [{ url: 'https://x.test' }],
  },
  identity: {
    name: 'Millennia Credit Card',
    issuer: { id: 'hdfc-bank', name: 'HDFC Bank' },
    type: 'credit',
    network: [{ scheme: 'Mastercard' }],
  },
  fees: [
    { kind: 'annual', amount: { inr: 1000 }, waiver: { condition: 'Spend 1L', spendThresholdInr: 100000 } },
  ],
  rewards: { currency: 'cashback', baseRate: null, accelerated: [] },
  lounge: { domestic: { visits: 2, period: { per: 'calendar-quarter' } } },
  editorial: { summary: '[VERIFIED] Good for online spend.' },
};

const LEGACY = {
  id: 'hdfc-millennia',
  name: 'Millennia Credit Card',
  bank: 'HDFC Bank',
  cardType: 'credit',
  network: 'MasterCard',
  charges: [
    { label: 'Joining Fee', amount: 1000 },
    { label: 'Annual Fee', amount: 1000 },
  ],
  transactionCharges: { currencyMarkupPercent: 3.5, interestRatePerMonth: 3.75 },
  rewardProgram: {
    name: 'CashBack',
    effectiveCashbackPercent: 1,
    pointValue: 1,
    bonusCategories: [{ category: 'Amazon & Flipkart', multiplier: 5, description: '5% on partner online' }],
  },
  loungeAccess: { domestic: { count: 2, frequency: 'Per quarter' } },
};

describe('migrate', () => {
  it('reads checked lounge periods and legacy frequency text', () => {
    expect(checkedVisits({ visits: 2, period: { per: 'calendar-quarter' } })).toBe(8);
    expect(checkedVisits({ unlimited: true })).toBe(-1);
    expect(legacyVisits({ count: 2, frequency: 'Per quarter' })).toBe(8);
    expect(legacyVisits({ count: -1, frequency: 'Unlimited' })).toBe(-1);
    expect(legacyVisits({ frequency: 'Not available' })).toBe(0);
  });

  it('maps both shapes and strips evidence tags from summaries', () => {
    const c = fromChecked(CHECKED);
    expect(c?.fees.annualInr).toBe(1000);
    expect(c?.fees.waiverSpendInr).toBe(100000);
    expect(c?.lounge.domestic).toBe(8);
    expect(c?.summary).toBe('Good for online spend.');
    const l = fromLegacy(LEGACY, () => 'hdfc-bank');
    expect(l?.networks).toEqual(['Mastercard']);
    expect(l?.rewards.rates).toEqual([
      { category: 'online', pct: 5, text: 'Amazon & Flipkart: 5% on partner online' },
    ]);
    expect(l?.confidence).toBe('low');
  });

  it('reads cashback percents from text and never multiplies a percent by a percent', () => {
    const airtel = {
      ...LEGACY,
      id: 'axis-airtel',
      name: 'Airtel Axis Bank Credit Card',
      bank: 'Axis Bank',
      rewardProgram: {
        name: 'Airtel Axis Cashback',
        earnRate: '1%–25% cashback',
        effectiveCashbackPercent: 25,
        bonusCategories: [
          { category: 'Airtel bills', multiplier: 25, description: '25% cashback' },
          { category: 'Zomato & Blinkit', multiplier: 10, description: '10% cashback' },
          { category: 'Shopping', multiplier: 90, description: 'bonus' },
        ],
      },
    };
    const l = fromLegacy(airtel, () => 'axis-bank');
    expect(l?.rewards.basePct).toBe(1);
    expect(l?.rewards.rates.map((r) => r.pct)).toEqual([25, 10, null]);
  });

  it('turns coin percents into value percents for checked records', () => {
    const scapia = {
      ...CHECKED,
      id: 'scapia-visa',
      rewards: {
        currency: 'coins',
        baseRate: {
          effectivePct: 10,
          notes: '10% rewards in Scapia Coins on eligible spends (about 2% value at 5 coins = Rs 1)',
        },
        accelerated: [
          { category: 'other', effectivePct: 20, notes: '20% rewards (Scapia Coins) on travel bookings' },
          { category: 'other', effectivePct: 20, notes: '20% rewards (4% value back) on flight bookings' },
        ],
      },
    };
    const c = fromChecked(scapia);
    expect(c?.rewards.basePct).toBe(2);
    expect(c?.rewards.rates.map((r) => r.pct)).toEqual([4, 4]);
  });

  it('fills gaps in unchecked records only', () => {
    const c = fromChecked(CHECKED);
    const l = fromLegacy(LEGACY, () => 'hdfc-bank');
    if (!c || !l) throw new Error('mapping failed');
    const filled = fillFromLegacy(c, l);
    expect(filled.rewards.basePct).toBe(1);
    expect(filled.fees.forexPct).toBe(3.5);
    expect(filled.filledFromLegacy).toBe(true);
    const checkedHigh = { ...c, confidence: 'high' as const };
    expect(fillFromLegacy(checkedHigh, l)).toBe(checkedHigh);
  });

  it('merges by name match and keeps legacy-only cards', () => {
    expect(matchKey('HDFC Bank', 'Millennia Credit Card')).toBe(matchKey('HDFC', 'Millennia'));
    const r = mergeDatasets([CHECKED], [LEGACY, { ...LEGACY, id: 'other-card', name: 'Other Card' }]);
    expect(r.matched).toBe(1);
    expect(r.legacyOnly).toBe(1);
    expect(r.cards.find((c) => c.id === 'other-card')?.issuerId).toBe('hdfc-bank');
  });

  it('never files a bank under a co-brand partner id that happens to carry its name', () => {
    const cobrand = {
      ...CHECKED,
      id: 'phonepe-hdfc-card',
      identity: {
        ...CHECKED.identity,
        name: 'PhonePe HDFC Card',
        issuer: { id: 'phonepe', name: 'HDFC Bank' },
      },
    };
    const r = mergeDatasets([cobrand], [{ ...LEGACY, id: 'hdfc-regalia', name: 'Regalia Credit Card' }]);
    expect(r.cards.find((c) => c.id === 'hdfc-regalia')?.issuerId).toBe('hdfc-bank');
  });

  it('maps a bank onto a checked id given as its initials', () => {
    const sbi = {
      ...CHECKED,
      id: 'sbi-debit',
      identity: {
        ...CHECKED.identity,
        name: 'SBI Debit',
        issuer: { id: 'sbi', name: 'State Bank of India' },
      },
    };
    const r = mergeDatasets(
      [sbi],
      [{ ...LEGACY, id: 'sbi-classic', name: 'Classic Debit', bank: 'State Bank of India' }],
    );
    expect(r.cards.find((c) => c.id === 'sbi-classic')?.issuerId).toBe('sbi');
  });
});

describe('committed catalog', () => {
  const all = loadAllCards();

  it('has unique, URL-safe ids and the expected size', () => {
    expect(all.length).toBeGreaterThan(2500);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) expect(c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(getIssuers().length).toBeGreaterThan(150);
  });

  it('never stores negative fees and keeps checked records sourced', () => {
    for (const c of all) {
      for (const v of [c.fees.joiningInr, c.fees.annualInr, c.fees.forexPct]) {
        if (v !== null) expect(v).toBeGreaterThanOrEqual(0);
      }
      if (c.origin === 'checked-2026') expect(c.sources.length).toBeGreaterThan(0);
    }
  });

  it('explains every card without throwing and links each to a page', () => {
    for (const c of all) {
      const ex = explainCard(c);
      expect(ex.fees.length).toBeGreaterThan(10);
      expect(cardHref(c)).toMatch(hasStaticPage(c) ? /^\/c\// : /^\/card\/\?id=/);
    }
  });

  it('screener filters the real index', () => {
    const index = all.map(toIndexCard);
    const free = filterCards(index, { ...DEFAULT_SCREENER, type: 'credit', fee: 'free' });
    expect(free.length).toBeGreaterThan(10);
    expect(free.every((c) => c.annualInr === 0 && c.type === 'credit')).toBe(true);
    const sorted = filterCards(index, { ...DEFAULT_SCREENER, sort: 'forex' });
    expect(sorted[0]?.forexPct).toBe(
      Math.min(...index.flatMap((c) => (c.forexPct === null ? [] : [c.forexPct]))),
    );
  });

  it('builds popular pairs from exact catalog identities rather than similar product names', () => {
    const pairs = getPopularPairs();
    expect(pairs.map((p) => ({ title: p.title, ids: p.ids }))).toEqual([
      { title: 'HDFC Millennia vs SBI Cashback', ids: ['hdfc-millennia-credit-card', 'sbi-card-cashback'] },
      { title: 'HDFC Regalia Gold vs Axis Atlas', ids: ['hdfc-regalia-gold-credit-card', 'axis-atlas-credit-card'] },
      { title: 'Amazon Pay ICICI vs Flipkart Axis', ids: ['icici-amazon-pay-credit-card', 'axis-flipkart-credit-card'] },
      { title: 'HDFC Infinia vs ICICI Emeralde Private', ids: ['hdfc-infinia-credit-card', 'icici-emeralde-private-metal-credit-card'] },
      { title: 'SBI SimplyCLICK vs SBI SimplySAVE', ids: ['sbi-card-simplyclick', 'sbi-card-simply-save'] },
      { title: 'Amex Membership Rewards vs Amex Platinum Travel', ids: ['american-express-membership-rewards-credit-card', 'american-express-platinum-travel-credit-card'] },
      { title: 'HDFC Swiggy vs Axis Airtel', ids: ['hdfc-swiggy-credit-card', 'axis-airtel-credit-card'] },
      { title: 'IDFC First Millennia vs Kotak 811', ids: ['idfc-first-bank-first-millennia', 'kotak-kotak-811-credit-card'] },
    ]);
    for (const p of pairs) {
      expect(p.ids.every((id) => all.some((c) => c.id === id && c.type === 'credit'))).toBe(true);
      expect(p.summary).toMatch(/known (values|comparable values)/);
      expect(p.summary).not.toMatch(/is ahead|wins/);
    }
  });

  it('omits the private Emeralde pair when that variant is unavailable instead of substituting Emirates', () => {
    const index = all.findIndex((c) => c.id === 'icici-emeralde-private-metal-credit-card');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(all.some((c) => c.id === 'icici-emirates-emeralde-credit-card')).toBe(true);
    const removed = all.splice(index, 1);
    try {
      expect(getPopularPairs().some((p) => p.title === 'HDFC Infinia vs ICICI Emeralde Private')).toBe(false);
      expect(getPopularPairs().some((p) => p.title === 'HDFC Millennia vs SBI Cashback')).toBe(true);
    } finally {
      all.splice(index, 0, ...removed);
    }
  });
});

describe('parseCompareIds', () => {
  it('keeps up to four clean unique ids', () => {
    expect(parseCompareIds('?cards=a,b,a,BAD!,c,d,e')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseCompareIds('')).toEqual([]);
  });
});
