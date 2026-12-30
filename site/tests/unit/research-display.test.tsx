import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CardHighlights } from '@/components/cards/CardHighlights';
import { ResearchDetails } from '@/components/cards/ResearchDetails';
import { createEmptyRecord, type CardRecordV2 } from '@/lib/cards/research';

function card(): CardRecordV2 {
  return createEmptyRecord({ id: 'example-card', name: 'Example Card', bank_slug: 'example-bank', bank_name: 'Example Bank' });
}

function benefit(overrides: Partial<CardRecordV2['benefits_catalog'][number]> = {}): CardRecordV2['benefits_catalog'][number] {
  return {
    benefit_id: null, benefit_name: null, category: null, effective_from: null, quantity_per_year: null, unit: null,
    pricing: {
      benefit_cost_inr: null, spend_required_to_unlock_inr: null,
      low_end_value_inr: null, base_case_value_inr: null, high_end_value_inr: null,
      resale_haircut_pct: null, resale_low_end_inr: null, resale_base_case_inr: null,
      resale_high_end_inr: null, liquidity_rating: null, valuation_confidence: null,
      last_price_check_date: null, valuation_assumption: null, is_transferable_or_resellable: null,
    },
    ...overrides,
  };
}

function rule(overrides: Partial<CardRecordV2['rewards']['accelerated_rules'][number]> = {}): CardRecordV2['rewards']['accelerated_rules'][number] {
  return {
    reward_pct: null, spend_min_inr: null, spend_max_inr: null, monthly_cap_inr: null,
    category: null, earn_rate_raw: null, period: null, conditions: null, ...overrides,
  };
}

describe('recorded research display', () => {
  it('omits empty branches and sections but retains nested zero, false, and recorded list items', () => {
    const detail = card();
    detail.identity.linked_account_names = [' ', '', 'Salary account'];
    detail.fees_and_charges.annual_fee_inr = 0;
    detail.fees_and_charges.annual_fee_gst_extra = false;
    detail.category_rates.online.reward_pct = 0;
    detail.lounge_access.domestic_airport.enabled = false;
    detail.lounge_access.domestic_airport.visits_count = 0;

    const html = renderToStaticMarkup(<ResearchDetails detail={detail} />);
    expect(html).toContain('<dt>Annual fee INR</dt><dd>₹0</dd>');
    expect(html).toContain('<dt>GST extra on annual fee</dt><dd>No</dd>');
    expect(html).toContain('<dt>Reward (%)</dt><dd>0%</dd>');
    expect(html).toContain('<dt>Enabled</dt><dd>No</dd>');
    expect(html).toContain('<dt>Visits count</dt><dd>0</dd>');
    expect(html).toContain('Salary account');
    expect(html).not.toContain('<li> </li>');
    expect(html).not.toContain('<dt>Offline</dt>');
    expect(html).not.toContain('<dt>International airport</dt>');
    expect(html).not.toContain('id="detail-insurance_and_protection"');
    expect(html).not.toContain('href="#detail-insurance_and_protection"');
    expect(html).not.toContain('id="detail-lifestyle_and_perks"');
    expect(html).not.toContain('href="#detail-lifestyle_and_perks"');
    expect(html).not.toContain('Not known');
    expect(html).toContain('Only recorded fields are shown. Omitted fields are neither zero nor proof of no benefit; the full JSON retains all fields.');
    expect(html).toContain('/money/cards/data/details/example-bank/example-card.json');
  });

  it.each(['debit', 'prepaid', 'forex'])('omits empty interest and income for %s without suppressing recorded benefits', (type) => {
    const detail = card();
    detail.identity.card_type = type;
    detail.lounge_access.domestic_airport.visits_count = 2;
    detail.rewards.base_earn_raw = 'One point per ₹100';
    const html = renderToStaticMarkup(<ResearchDetails detail={detail} />);
    expect(html).not.toContain('Interest rate monthly');
    expect(html).not.toContain('Min income salaried annual');
    expect(html).not.toContain('href="#detail-fees_and_charges"');
    expect(html).not.toContain('id="detail-eligibility_and_application"');
    expect(html).toContain('<dt>Visits count</dt><dd>2</dd>');
    expect(html).toContain('One point per ₹100');
  });

  it.each(['credit', 'debit', 'prepaid', 'forex', null])('preserves recorded interest and income when card type is %s', (type) => {
    const detail = card();
    detail.identity.card_type = type;
    detail.fees_and_charges.interest_rate_monthly_pct = 0;
    detail.eligibility_and_application.min_income_salaried_annual_inr = 500000;
    const html = renderToStaticMarkup(<ResearchDetails detail={detail} />);
    expect(html).toContain('<dt>Interest rate monthly (%)</dt><dd>0%</dd>');
    expect(html).toContain('<dt>Min income salaried annual INR</dt><dd>₹5,00,000</dd>');
  });

  it('keeps recorded evidence and unresolved gaps available', () => {
    const detail = card();
    detail.audit_and_evidence.research_gaps = [{ paths: ['lounge_access'], topic: 'Lounge access', status: 'unavailable', reason: 'Issuer terms unavailable', document_ids: [] }];
    detail.audit_and_evidence.field_evidence = [{ path: 'fees_and_charges.annual_fee_inr', source_url: 'https://example.com/terms', checked_at: '2026-01-02', source_kind: 'official', note: null, quotation: 'Annual fee is zero', status: 'supported' }];
    const html = renderToStaticMarkup(<ResearchDetails detail={detail} />);
    expect(html).toContain('Unresolved research gaps');
    expect(html).toContain('Issuer terms unavailable');
    expect(html).toContain('id="detail-audit_and_evidence"');
    expect(html).toContain('Annual fee is zero');
    expect(html).toContain('https://example.com/terms');
    expect(html).toContain('2026-01-02');
  });
});

describe('recorded benefit highlights', () => {
  it('omits empty benefits and rules rather than repeating unknown cards', () => {
    const detail = card();
    detail.benefits_catalog = [benefit(), benefit({ benefit_id: 'orphan-id' }), benefit({ category: 'Shopping' })];
    detail.rewards.accelerated_rules = [rule(), rule({ category: 'Travel' })];
    detail.rewards.base_earn_raw = '  ';
    detail.fees_and_charges.renewal_benefit_description = '';
    expect(renderToStaticMarkup(<CardHighlights detail={detail} />)).toBe('');
  });

  it('renders recorded quantities, zero costs, gates, full conditions and rule limits', () => {
    const detail = card();
    const recordedBenefit = benefit({
      benefit_name: 'Annual voucher', category: 'Shopping', quantity_per_year: 0, unit: 'voucher',
      issuer_terms: {
        entitlement_quantity: 2, entitlement_period: { kind: 'membership_year', count: 1, anchor: null, relative_offset: null },
        qualifying_spend_inr: 25000, qualifying_period: null, spend_basis: null, excluded_transaction_types: ['Rent'],
        choice_group_id: null, choice_limit: null, prerequisites: ['Activate in app'],
        fulfillment: { claim_channel: 'App', delay: null, claim_window: null, usage_validity: null, restrictions: ['Selected merchants only'] },
        transfer_allowed: false, gifting_allowed: null, resale_allowed: null, evidence_ids: [],
      },
    });
    recordedBenefit.pricing.benefit_cost_inr = 0;
    recordedBenefit.pricing.spend_required_to_unlock_inr = 10000;
    recordedBenefit.pricing.valuation_assumption = 'Only if redeemed in full';
    detail.benefits_catalog = [benefit(), recordedBenefit];
    detail.rewards.accelerated_rules = [rule(), rule({ category: 'Travel', reward_pct: 0, spend_min_inr: 1000, monthly_cap_inr: 500, quarterly_cap_inr: 1200, min_transaction_inr: 200, conditions: 'Booking through issuer portal only', mccs: ['4511'] })];
    detail.fees_and_charges.renewal_benefit_value_inr = 0;
    const html = renderToStaticMarkup(<CardHighlights detail={detail} />);
    expect(html).toContain('Annual voucher');
    expect(html).toContain('<dt>Quantity per year</dt><dd>0</dd>');
    expect(html).toContain('<dt>Benefit cost INR</dt><dd>₹0</dd>');
    expect(html).toContain('<dt>Spend required to unlock INR</dt><dd>₹10,000</dd>');
    expect(html).toContain('<dt>Qualifying spend INR</dt><dd>₹25,000</dd>');
    expect(html).toContain('Activate in app');
    expect(html).toContain('Selected merchants only');
    expect(html).toContain('<dt>Transfer allowed</dt><dd>No</dd>');
    expect(html).toContain('Only if redeemed in full');
    expect(html).toContain('<dt>Reward (%)</dt><dd>0%</dd>');
    expect(html).toContain('<dt>Quarterly cap INR</dt><dd>₹1,200</dd>');
    expect(html).toContain('<dt>Min transaction INR</dt><dd>₹200</dd>');
    expect(html).toContain('Booking through issuer portal only');
    expect(html).toContain('4511');
    expect(html).toContain('<dt>Renewal benefit value INR</dt><dd>₹0</dd>');
    expect(html).not.toContain('Not known');
    expect(html).not.toContain('Recorded benefit</h3>');
    expect(html).not.toContain('Recorded reward rule</h3>');
  });
});
