import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CardDetail } from '@/components/cards/CardDetail';
import { CardFacts, documentFacts, indexFacts } from '@/components/cards/CardFacts';
import FinderTool from '@/components/tools/FinderTool';
import { useCardIndex } from '@/lib/cards/client-data';
import { createEmptyRecord } from '@/lib/cards/research';
import type { CardDoc, IndexCard } from '@/lib/cards/types';

vi.mock('@/lib/cards/client-data', () => ({ useCardIndex: vi.fn() }));

const index: IndexCard = {
  id: 'sample-card', name: 'Sample Card', issuerId: 'sample-bank', issuerName: 'Sample Bank',
  type: 'credit', networks: [], status: 'unknown', confidence: 'low',
  joiningInr: null, annualInr: null, waiverSpendInr: null, forexPct: null,
  interestMonthlyPct: null, basePct: null, rates: {}, pointValueInr: null,
  rewardCurrency: null, loungeDomestic: null, loungeInternational: null, loungeRailway: null,
  upi: null, minIncomeInr: null,
};

const card: CardDoc = {
  id: index.id, name: index.name, issuerId: index.issuerId, issuerName: index.issuerName,
  issuerKind: null, type: 'credit', networks: [], tier: null, coBrand: null, status: 'unknown',
  confidence: 'low', lastVerified: null, origin: 'legacy', filledFromLegacy: false,
  fees: { joiningInr: null, annualInr: null, waiverSpendInr: null, waiverText: null, forexPct: null, addOnInr: null },
  interest: { monthlyPct: null, annualPct: null },
  rewards: { currency: null, program: null, basePct: null, baseText: null, rates: [], pointValueInr: null, welcome: null, welcomeValueInr: null, milestones: [], expiry: null },
  lounge: { domestic: null, international: null, railway: null, programs: [], notes: [] },
  eligibility: { minIncomeInr: null, minAge: null, maxAge: null, minCreditScore: null, notes: [] },
  features: { contactless: null, upi: null, international: null }, insurance: [], benefits: [],
  links: { product: null, apply: null, mitc: null, kfs: null }, sources: [], summary: null, bestFor: [],
};

function finder(item: IndexCard): string {
  vi.mocked(useCardIndex).mockReturnValue({ cards: [item], error: null, loading: false });
  return renderToStaticMarkup(<FinderTool />);
}

function snapshot(item: CardDoc): string {
  const html = renderToStaticMarkup(<CardDetail card={item} showDossier={false} />);
  return html.split('id="snapshot-heading"')[1]!.split('</section>')[0]!;
}

describe('useful card facts', () => {
  it('omits unknowns and orphan reward currencies without implying zero or no benefit', () => {
    for (const rewardCurrency of [null, 'none', 'cashback']) {
      expect(indexFacts({ ...index, rewardCurrency })).toEqual([]);
    }
    expect(documentFacts(card, true)).toEqual([]);
    const html = finder({ ...index, rewardCurrency: 'cashback' });
    expect(html).toContain('More details need checking; missing information does not mean ₹0 or no benefit.');
    expect(html).not.toContain('More details</summary>');
    expect(html).not.toContain('Base reward</span>');
    expect(html).toContain('aria-label="Compare Sample Card"');
    expect(html).toContain('View card');
    const glance = snapshot(card);
    expect(glance).toContain('More details need checking');
    expect(glance).not.toContain('Not known');
    expect(glance).not.toContain('<dl');
  });

  it('retains real zero, false and unlimited values in the displayed facts', () => {
    const facts = indexFacts({ ...index, annualInr: 0, basePct: 0, forexPct: 0, loungeDomestic: 0, loungeInternational: -1, upi: false, isLtf: false });
    expect(facts.map((fact) => fact.kind)).toEqual(['annual', 'reward', 'forex', 'domestic', 'international', 'upi', 'lifetime']);
    expect(facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'annual', value: '₹0' }),
      expect.objectContaining({ kind: 'reward', value: '0%' }),
      expect.objectContaining({ kind: 'forex', value: '0%' }),
      expect.objectContaining({ kind: 'domestic', value: 'None' }),
      expect.objectContaining({ kind: 'international', value: 'Unlimited' }),
      expect.objectContaining({ kind: 'upi', value: 'No' }),
      expect.objectContaining({ kind: 'lifetime', value: 'No' }),
    ]));
    const html = renderToStaticMarkup(<CardFacts facts={facts} />);
    expect(html).toContain('₹0');
    expect(html).toContain('Unlimited');
    expect(html).toContain('>No</dd>');
    expect(html).not.toContain('Not known');
  });

  it('fills four headline positions in priority order and places only remaining facts in More details', () => {
    const complete = { ...index, annualInr: 0, basePct: 1, forexPct: 2, loungeDomestic: 4, joiningInr: 500 };
    expect(indexFacts(complete).map((fact) => fact.kind)).toEqual(['annual', 'reward', 'forex', 'domestic', 'joining']);
    const completeHtml = finder(complete);
    const headline = completeHtml.split('<details class="cards-card-more"')[0]!;
    expect(headline.indexOf('Annual fee')).toBeLessThan(headline.indexOf('Base reward'));
    expect(headline.indexOf('Base reward')).toBeLessThan(headline.indexOf('Forex markup'));
    expect(headline.indexOf('Forex markup')).toBeLessThan(headline.indexOf('Domestic lounge'));
    expect(headline).not.toContain('Joining fee');
    expect(completeHtml.split('<details class="cards-card-more"')[1]).toContain('Joining fee');
    const item = { ...index, forexPct: 2, joiningInr: 500, waiverSpendInr: 100000, upi: false, isLtf: true };
    expect(indexFacts(item).map((fact) => fact.kind)).toEqual(['forex', 'joining', 'waiver', 'upi', 'lifetime']);
    const html = finder(item);
    const beforeMore = html.split('<details class="cards-card-more"')[0]!;
    const more = html.split('<details class="cards-card-more"')[1]!.split('</details>')[0]!;
    expect(beforeMore).toContain('Forex markup');
    expect(beforeMore).toContain('Joining fee');
    expect(beforeMore).toContain('Fee waiver spend');
    expect(beforeMore).toContain('UPI enabled');
    expect(beforeMore).not.toContain('Lifetime free');
    expect(more).toContain('Lifetime free');
    expect(more).not.toContain('Not known');
    expect(finder({ ...index, joiningInr: 500 })).not.toContain('More details</summary>');
  });

  it.each(['debit', 'prepaid', 'forex'] as const)('preserves recorded facilities for %s without inferring them from type', (type) => {
    const row = { ...index, type, minIncomeInr: 500000, interestMonthlyPct: 3, loungeDomestic: 4 };
    expect(indexFacts({ ...index, type })).toEqual([]);
    expect(indexFacts(row).map((fact) => fact.kind)).toEqual(['domestic', 'income', 'interest']);
    const doc = { ...card, type, eligibility: { ...card.eligibility, minIncomeInr: 500000 }, interest: { ...card.interest, monthlyPct: 3 }, lounge: { ...card.lounge, domestic: 4 } };
    expect(documentFacts(doc, true).map((fact) => fact.kind)).toEqual(['domestic', 'income', 'interest']);
  });

  it.each(['credit', 'corporate'] as const)('shows only recorded income and interest for %s', (type) => {
    expect(indexFacts({ ...index, type }).map((fact) => fact.kind)).not.toContain('interest');
    expect(indexFacts({ ...index, type, minIncomeInr: 500000, interestMonthlyPct: 3 }).map((fact) => fact.kind)).toEqual(['income', 'interest']);
  });

  it('preserves explicit lounge availability, periods, spend gates and unlimited visits', () => {
    const item: IndexCard = { ...index, loungeDetails: {
      domestic: { enabled: true, visits_count: 2, period: 'quarter', spend_condition_inr: 5000, spend_condition_period: 'quarter', visits_unlimited: false },
      international: { enabled: false, visits_count: null, period: null, spend_condition_inr: null, spend_condition_period: null, visits_unlimited: null },
      railway: { enabled: true, visits_count: null, period: 'year', spend_condition_inr: null, spend_condition_period: null, visits_unlimited: true },
    } };
    const facts = indexFacts(item);
    expect(facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'domestic', value: '2 visits / quarter', note: 'Spend ₹5,000 / quarter' }),
      expect.objectContaining({ kind: 'international', value: 'Not available' }),
      expect.objectContaining({ kind: 'railway', value: 'Unlimited / year' }),
    ]));
    expect(facts.find((fact) => fact.kind === 'domestic')?.value).not.toContain('year');
    expect(indexFacts({ ...index, loungeDomestic: 8, loungeDetails: { domestic: { enabled: null, visits_count: null, period: null, spend_condition_inr: null, spend_condition_period: null } } })).toEqual([]);
  });

  it('labels older catalog descriptions separately from current profile facts', () => {
    const html = renderToStaticMarkup(<CardDetail card={{ ...card, summary: 'Older unlimited lounge claim' }} showDossier={false} />);
    const disclosure = html.split('<summary>Original catalog description</summary>')[1]!.split('</details>')[0]!;
    expect(disclosure).toContain('Older unlimited lounge claim');
    expect(disclosure).toContain('may differ from the source-backed terms below');
    expect(snapshot({ ...card, summary: 'Older unlimited lounge claim' })).not.toContain('Older unlimited lounge claim');
  });

  it('uses raw earn rules without inventing a percentage and keeps detail nulls authoritative', () => {
    const detail = createEmptyRecord({ id: card.id, name: card.name, bank_slug: card.issuerId, bank_name: card.issuerName });
    detail.rewards.base_earn_raw = '2 points per ₹100 spent';
    detail.lounge_access.domestic_airport.enabled = false;
    const stale = { ...card, fees: { ...card.fees, annualInr: 1234 }, rewards: { ...card.rewards, basePct: 7, baseText: 'stale rule' }, lounge: { ...card.lounge, domestic: 8 }, detail };
    expect(documentFacts(stale, true)).toEqual([
      expect.objectContaining({ kind: 'reward', value: '2 points per ₹100 spent' }),
      expect.objectContaining({ kind: 'domestic', value: 'Not available' }),
    ]);
    expect(indexFacts({ ...index, rewardText: '2 points per ₹100 spent', rewardCurrency: 'points' })).toEqual([
      expect.objectContaining({ kind: 'reward', value: '2 points per ₹100 spent' }),
    ]);
    const glance = snapshot(stale);
    expect(glance).toContain('2 points per ₹100 spent');
    expect(glance).toContain('Not available');
    expect(glance).not.toContain('₹1,234');
    expect(glance).not.toContain('7%');
    expect(glance).not.toContain('Not known');
    detail.rewards.base_earn_raw = null;
    detail.lounge_access.domestic_airport.enabled = null;
    expect(documentFacts(stale, true)).toEqual([]);
  });
});
