import { describe, expect, it } from 'vitest';
import { createEmptyRecord, type CardRecordV2 } from '@/lib/cards/research';
import { checkScenarios, computeScenarios, evaluateCard } from '@/lib/cards/valuation';

type Benefit = CardRecordV2['benefits_catalog'][number];

function benefit(overrides: Partial<Benefit> = {}, pricing: Partial<Benefit['pricing']> = {}): Benefit {
  return {
    benefit_id: 'annual-voucher', benefit_name: 'Annual voucher', category: 'annual_perk',
    effective_from: null, quantity_per_year: 1, unit: 'voucher',
    ...overrides,
    pricing: {
      benefit_cost_inr: 0, spend_required_to_unlock_inr: 0,
      low_end_value_inr: 50, base_case_value_inr: 100, high_end_value_inr: 150,
      resale_haircut_pct: null, resale_low_end_inr: null, resale_base_case_inr: null,
      resale_high_end_inr: null, is_transferable_or_resellable: false,
      liquidity_rating: null, valuation_confidence: null, last_price_check_date: null,
      valuation_assumption: 'Annual total', ...pricing,
    },
  };
}

function issuerTerms(overrides: Partial<NonNullable<Benefit['issuer_terms']>> = {}): NonNullable<Benefit['issuer_terms']> {
  return {
    entitlement_quantity: null, entitlement_period: null,
    qualifying_spend_inr: null, qualifying_period: null, spend_basis: null,
    excluded_transaction_types: [], choice_group_id: null, choice_limit: null,
    prerequisites: [], fulfillment: null, transfer_allowed: null,
    gifting_allowed: null, resale_allowed: null, evidence_ids: [], ...overrides,
  };
}

function card(): CardRecordV2 {
  const record = createEmptyRecord({ id: 'valuation-fixture', name: 'Valuation fixture', bank_slug: 'fixture', bank_name: 'Fixture' });
  Object.assign(record.fees_and_charges, {
    joining_fee_inr: 50, joining_fee_gst_extra: false,
    annual_fee_inr: 100, annual_fee_gst_extra: false,
    renewal_benefit_value_inr: 0,
  });
  record.rewards.reward_type = 'none';
  record.benefits_catalog = [benefit()];
  for (const scenario of Object.values(record.valuation_model.scenarios)) scenario.assumed_annual_spend_inr = 120000;
  return record;
}

describe('evaluateCard fees and completeness', () => {
  it('distinguishes known zero fees from unknown fees and unknown GST', () => {
    const record = card();
    record.fees_and_charges.annual_fee_inr = 0;
    record.fees_and_charges.annual_fee_gst_extra = null;
    expect(evaluateCard(record).fee).toBe(0);
    record.fees_and_charges.annual_fee_inr = null;
    expect(evaluateCard(record).fee).toBeNull();
    record.fees_and_charges.annual_fee_inr = 100;
    const unknownGst = evaluateCard(record);
    expect(unknownGst.fee).toBeNull();
    expect(unknownGst.complete).toBe(false);
    expect(unknownGst.componentsComplete.fee).toBe(false);
    expect(unknownGst.componentsComplete.perks).toBe(true);
    expect(unknownGst.net).toBeNull();
  });

  it('uses only the selected fee period and charges disclosed GST once', () => {
    const record = card();
    record.valuation_model.gst_pct = 18;
    record.fees_and_charges.joining_fee_gst_extra = true;
    record.fees_and_charges.annual_fee_gst_extra = true;
    record.valuation_model.gross_fee_inr = 9999;
    record.valuation_model.fee_with_gst_inr = 9999;
    expect(evaluateCard(record, { period: 'first_year' }).fee).toBe(59);
    const renewal = evaluateCard(record, { period: 'renewal' });
    expect(renewal.fee).toBe(118);
    expect(renewal.net).toBe(-18);
  });

  it('uses researched fee GST when model GST is absent without guessing a rate', () => {
    const record = card();
    record.fees_and_charges.annual_fee_inr = 4999;
    record.fees_and_charges.annual_fee_gst_extra = true;
    record.fees_and_charges.gst_rate_pct = 18;
    expect(evaluateCard(record).fee).toBe(5898.82);
    record.fees_and_charges.gst_rate_pct = null;
    expect(evaluateCard(record).fee).toBeNull();
    record.fees_and_charges.gst_rate_pct = -1;
    expect(evaluateCard(record).fee).toBeNull();
    record.fees_and_charges.gst_rate_pct = 18;
    record.valuation_model.gst_pct = 0;
    expect(evaluateCard(record).fee).toBe(4999);
    record.valuation_model.gst_pct = -1;
    expect(evaluateCard(record).fee).toBeNull();
  });

  it('does not replace structured membership-fee conditions with a legacy amount', () => {
    const record = card();
    record.fees_and_charges.fee_rules = [{
      fee_rule_id: 'renewal-fee', fee_kind: 'annual_fee',
      conditions: {
        merchant_names: [], included_mccs: [], excluded_mccs: [], channels: [],
        requires_issuer_mid_tid_match: null, min_transaction_inr: null,
        spend_basis: null, exclusions: [], raw_terms: null,
      },
      threshold_inr: null, threshold_operator: null, charge_basis: null,
      fee_pct: null, flat_fee_inr: 100, min_fee_inr: null, max_fee_inr: null,
      cap_period: null, tax_treatment: 'unknown', tax_rate_pct: null,
      effective_from: null, effective_to: null, evidence_ids: [],
    }];
    const value = evaluateCard(record);
    expect(value.fee).toBeNull();
    expect(value.net).toBeNull();
    expect(value.warnings.some((warning) => warning.includes('structured conditions'))).toBe(true);
    expect(evaluateCard(record, { period: 'first_year' }).fee).toBe(50);
    record.fees_and_charges.fee_rules[0]!.fee_kind = 'annual_transaction_fee';
    expect(evaluateCard(record).fee).toBe(100);
    record.fees_and_charges.fee_rules[0]!.fee_kind = 'joining_fee';
    expect(evaluateCard(record).fee).toBe(100);
    expect(evaluateCard(record, { period: 'first_year' }).fee).toBeNull();
  });

  it('does not assume a GST rate when GST is extra', () => {
    const record = card();
    record.fees_and_charges.annual_fee_gst_extra = true;
    expect(evaluateCard(record).fee).toBeNull();
    record.valuation_model.gst_pct = 0;
    expect(evaluateCard(record).fee).toBe(100);
  });

  it('waives only a supported annual fee period with supported qualifying spend', () => {
    const record = card();
    record.fees_and_charges.annual_fee_waiver_spend_inr = 120000;
    record.fees_and_charges.annual_fee_waiver_period = 'membership year';
    expect(evaluateCard(record).fee).toBe(0);
    expect(evaluateCard(record, { annualSpend: 119999 }).fee).toBe(100);
    record.fees_and_charges.annual_fee_waiver_period = 'month';
    expect(evaluateCard(record).fee).toBeNull();
    record.fees_and_charges.annual_fee_waiver_period = 'year';
    record.exclusions.no_fee_waiver_categories = ['rent'];
    expect(evaluateCard(record).fee).toBeNull();
  });

  it.each(['card_year', 'card year', 'card-year'])('supports the explicit %s renewal waiver period at its annual threshold', (period) => {
    const record = card();
    record.fees_and_charges.annual_fee_waiver_spend_inr = 120000;
    record.fees_and_charges.annual_fee_waiver_period = period;
    expect(evaluateCard(record, { period: 'renewal', annualSpend: 119999 }).fee).toBe(100);
    expect(computeScenarios(record, { annualSpend: 119999 }).base_case.fee_waived).toBe(false);
    expect(evaluateCard(record, { period: 'renewal', annualSpend: 120000 }).fee).toBe(0);
    expect(computeScenarios(record, { annualSpend: 120000 }).base_case.fee_waived).toBe(true);
    record.exclusions.no_fee_waiver_categories = ['rent'];
    expect(evaluateCard(record, { annualSpend: 120000 }).fee).toBeNull();
  });

  it('does not use annual spend to satisfy a short joining-fee waiver window', () => {
    const record = card();
    record.fees_and_charges.joining_fee_waiver_spend_inr = 10000;
    record.fees_and_charges.joining_fee_waiver_days = 90;
    expect(evaluateCard(record, { period: 'first_year' }).fee).toBeNull();
    record.fees_and_charges.joining_fee_waiver_days = 365;
    expect(evaluateCard(record, { period: 'first_year' }).fee).toBe(0);
    expect(evaluateCard(record, { period: 'renewal' }).fee).toBe(100);
  });

  it('rejects negative and non-finite spend rather than treating it as zero', () => {
    for (const annualSpend of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const value = evaluateCard(card(), { annualSpend });
      expect(value.rewards).toBeNull();
      expect(value.net).toBeNull();
      expect(value.warnings.some((warning) => warning.includes('non-negative'))).toBe(true);
    }
    const record = card();
    record.fees_and_charges.annual_fee_inr = -1;
    expect(evaluateCard(record).fee).toBeNull();
  });

  it('keeps an empty benefit catalog unknown instead of declaring free perks', () => {
    const record = card();
    record.benefits_catalog = [];
    expect(evaluateCard(record).perks).toBeNull();
    expect(evaluateCard(record).directCost).toBeNull();
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBeNull();
  });
});

describe('evaluateCard reward rates and monthly budgets', () => {
  it('calculates only supplied categories and applies their monthly caps', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.category_rates.online = { reward_pct: 5, monthly_cap_inr: 500, notes: null };
    record.category_rates.offline = { reward_pct: 1, monthly_cap_inr: null, notes: 'Uncapped' };
    const value = evaluateCard(record, { monthlySpend: { online: 20000, offline: 1000 } });
    expect(value.rewards).toBe(6120);
    expect(value.gross).toBe(6220);
    expect(value.net).toBe(6120);
    expect(value.complete).toBe(true);
    expect(value.warnings.some((warning) => warning.includes('repeat for all twelve months'))).toBe(true);
  });

  it('does not infer a monthly mix from an annual total', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.rewards.base_reward_pct = 1;
    record.category_rates.online = { reward_pct: 5, monthly_cap_inr: 500, notes: null };
    expect(evaluateCard(record, { annualSpend: 120000 }).rewards).toBeNull();
  });

  it('does not interpret an unknown category cap as uncapped', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.category_rates.online.reward_pct = 5;
    expect(evaluateCard(record, { monthlySpend: { online: 10000 } }).rewards).toBeNull();
    record.category_rates.online.monthly_cap_inr = 0;
    expect(evaluateCard(record, { monthlySpend: { online: 10000 } }).rewards).toBe(0);
  });

  it('honors exact excluded categories but does not guess merchant or MCC eligibility', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.exclusions.no_reward_categories = ['rent'];
    expect(evaluateCard(record, { monthlySpend: { rent: 10000 } }).rewards).toBe(0);
    record.exclusions.no_reward_mccs = ['0000'];
    expect(evaluateCard(record, { monthlySpend: { rent: 10000 } }).rewards).toBeNull();
  });

  it('rejects unsupported category conditions and inconsistent annual totals', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.category_rates.online = { reward_pct: 5, monthly_cap_inr: 500, notes: 'Selected merchants only' };
    expect(evaluateCard(record, { monthlySpend: { online: 10000 } }).rewards).toBeNull();
    record.category_rates.online.notes = null;
    const conflict = evaluateCard(record, { monthlySpend: { online: 10000 }, annualSpend: 1 });
    expect(conflict.rewards).toBeNull();
    expect(conflict.warnings.some((warning) => warning.includes('conflicts'))).toBe(true);
    expect(evaluateCard(record, { monthlySpend: { online: -10 } }).rewards).toBeNull();
  });

  it('supports an explicitly uniform uncapped annual cash reward rate', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.rewards.base_reward_pct = 1;
    for (const rate of Object.values(record.category_rates)) Object.assign(rate, { reward_pct: 1, notes: 'Uncapped' });
    expect(evaluateCard(record).rewards).toBe(1200);
  });

  it('does not invent point prices or transaction-level rounding', () => {
    const record = card();
    Object.assign(record.rewards, { reward_type: 'points', base_earn_points: 1, base_earn_spend_unit_inr: 100 });
    const unavailable = evaluateCard(record);
    expect(unavailable.rewards).toBeNull();
    expect(unavailable.warnings.some((warning) => warning.includes('redemption price'))).toBe(true);
    record.rewards.statement_credit_value_inr = 0.25;
    const rounded = evaluateCard(record);
    expect(rounded.rewards).toBeNull();
    expect(rounded.warnings.some((warning) => warning.includes('transaction-level'))).toBe(true);
  });

  it.each(['earning_rules', 'cap_groups', 'exclusions'] as const)('does not bypass structured %s with legacy reward rates or catalog prices', (kind) => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.rewards.base_reward_pct = 1;
    for (const rate of Object.values(record.category_rates)) Object.assign(rate, { reward_pct: 1, notes: 'Uncapped' });
    if (kind === 'earning_rules') {
      record.rewards.earning_rules = [{
        rule_id: 'merchant-rewards', rate_kind: 'total', earn_points: null,
        earn_spend_unit_inr: null, reward_pct: 5, cap_group_ids: [], evidence_ids: [],
        conditions: {
          merchant_names: ['Eligible merchant'], included_mccs: [], excluded_mccs: [], channels: [],
          requires_issuer_mid_tid_match: true, min_transaction_inr: null,
          spend_basis: null, exclusions: [], raw_terms: null,
        },
      }];
    } else if (kind === 'cap_groups') {
      record.rewards.cap_groups = [{
        cap_group_id: 'shared-monthly', amount: 1000, unit: 'INR',
        period: { kind: 'calendar_month', count: 1, anchor: null, relative_offset: 0 },
        applies_to_rule_ids: [], component: 'total', parent_cap_group_id: null, evidence_ids: [],
      }];
    } else {
      record.exclusions.rules = [{
        exclusion_id: 'excluded-channel', scope: 'reward', applies_to_rule_ids: [],
        mccs: [], merchant_names: [], channels: ['third_party'], transaction_types: [],
        effective_from: null, effective_to: null, evidence_ids: [], raw_terms: null,
      }];
    }
    expect(evaluateCard(record).rewards).toBeNull();
    expect(evaluateCard(record, { monthlySpend: { online: 10000 } }).rewards).toBeNull();
    record.benefits_catalog = [benefit({ category: 'rewards' }, { is_transferable_or_resellable: true, resale_base_case_inr: 60 })];
    expect(evaluateCard(record).rewards).toBeNull();
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBeNull();
    record.benefits_catalog[0]!.pricing.is_transferable_or_resellable = false;
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
  });

  it('returns zero spend rewards without guessing an earning rate', () => {
    const record = card();
    record.rewards.reward_type = null;
    expect(evaluateCard(record, { annualSpend: 0 }).rewards).toBe(0);
  });
});

describe('evaluateCard perks and resale', () => {
  it('keeps consumption and resale mutually exclusive', () => {
    const record = card();
    record.benefits_catalog = [benefit({}, { benefit_cost_inr: 10, is_transferable_or_resellable: true, resale_base_case_inr: 60 })];
    const use = evaluateCard(record);
    expect(use.net).toBe(-10);
    expect(use.resale).toBeNull();
    expect(use.netResale).toBeNull();
    const resale = evaluateCard(record, { mode: 'resale' });
    expect(resale.resale).toBe(60);
    expect(resale.directCost).toBe(10);
    expect(resale.netResale).toBe(-50);
    expect(resale.rewards).toBeNull();
    expect(resale.perks).toBeNull();
    expect(resale.gross).toBeNull();
    expect(resale.net).toBeNull();
    expect(resale.complete).toBe(true);
  });

  it('makes a transfer prohibition decisive even when price and conditions are unknown', () => {
    const record = card();
    record.benefits_catalog = [benefit({ category: null, quantity_per_year: null }, {
      base_case_value_inr: null, benefit_cost_inr: null, spend_required_to_unlock_inr: null,
      resale_base_case_inr: 600,
    })];
    const value = evaluateCard(record, { mode: 'resale' });
    expect(value.resale).toBe(0);
    expect(value.directCost).toBe(0);
    expect(value.netResale).toBe(-100);
  });

  it('keeps unknown transfer permission unavailable rather than false', () => {
    const record = card();
    record.benefits_catalog = [benefit({}, { is_transferable_or_resellable: null, resale_base_case_inr: 60 })];
    const value = evaluateCard(record, { mode: 'resale' });
    expect(value.resale).toBeNull();
    expect(value.netResale).toBeNull();
    expect(value.warnings.some((warning) => warning.includes('permission is unknown'))).toBe(true);
  });

  it('uses only an explicit resale price or haircut, never a guessed haircut', () => {
    const record = card();
    record.valuation_model.resale_haircut_pct = 20;
    record.benefits_catalog = [benefit({}, { is_transferable_or_resellable: true })];
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBeNull();
    record.benefits_catalog[0]!.pricing.resale_haircut_pct = 25;
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(75);
    record.benefits_catalog[0]!.pricing.resale_base_case_inr = 40;
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(40);
  });

  it.each([[15, 85], [0.15, 99.85]])('interprets a haircut of %s as percentage points without rescaling', (haircut, expected) => {
    const record = card();
    record.benefits_catalog = [benefit({}, { is_transferable_or_resellable: true, resale_haircut_pct: haircut })];
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(expected);
  });

  it('excludes insurance face amounts from both modes', () => {
    const record = card();
    record.insurance_and_protection.air_accident_cover_inr = 10000000;
    record.benefits_catalog.push(benefit({ benefit_id: 'cover', category: 'insurance' }, {
      base_case_value_inr: 10000000, is_transferable_or_resellable: true, resale_base_case_inr: 10000000,
    }));
    expect(evaluateCard(record).perks).toBe(100);
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
  });

  it('includes welcome and renewal benefits only in their correct periods', () => {
    const record = card();
    record.benefits_catalog = [
      benefit({ benefit_id: 'welcome', category: 'welcome' }, { base_case_value_inr: 200 }),
      benefit({ benefit_id: 'renewal', category: 'renewal' }, { base_case_value_inr: 300 }),
      benefit(),
    ];
    expect(evaluateCard(record, { period: 'first_year' }).perks).toBe(300);
    expect(evaluateCard(record, { period: 'renewal' }).perks).toBe(400);
    expect(evaluateCard(record).perks).toBe(400);
  });

  it('requires explicit annual spend gates and does not apply monthly gates from annual spend', () => {
    const record = card();
    record.benefits_catalog = [benefit({}, {
      spend_required_to_unlock_inr: 100000, valuation_assumption: 'Annual total; unlocked with annual spend',
    })];
    expect(evaluateCard(record).perks).toBe(100);
    expect(evaluateCard(record, { annualSpend: 100000 }).perks).toBe(100);
    expect(evaluateCard(record, { annualSpend: 99999 }).perks).toBe(0);
    record.benefits_catalog[0]!.pricing.valuation_assumption = 'Annual total; unlocked with monthly spend';
    expect(evaluateCard(record).perks).toBeNull();
    record.benefits_catalog[0]!.pricing.spend_required_to_unlock_inr = null;
    expect(evaluateCard(record).perks).toBeNull();
  });

  it('does not establish four quarterly milestone gates from annual spend or quantity', () => {
    const record = card();
    record.benefits_catalog = [benefit({ category: 'milestone', quantity_per_year: 4 }, {
      spend_required_to_unlock_inr: 100000,
      valuation_assumption: 'Annual total; unlocked with quarterly spend',
    })];
    expect(evaluateCard(record, { annualSpend: 99999 }).perks).toBe(0);
    for (const annualSpend of [100000, 400000]) {
      const value = evaluateCard(record, { annualSpend });
      expect(value.perks).toBeNull();
      expect(value.net).toBeNull();
    }
    expect(computeScenarios(record, { annualSpend: 400000 }).base_case.perks_and_milestones_value_inr).toBeNull();
  });

  it('does not multiply a documented annual total by its annual quantity', () => {
    const record = card();
    record.benefits_catalog = [benefit({ quantity_per_year: 4 })];
    expect(evaluateCard(record).perks).toBe(100);
    record.benefits_catalog[0]!.pricing.valuation_assumption = 'Per use';
    expect(evaluateCard(record).perks).toBe(400);
    record.benefits_catalog[0]!.pricing.valuation_assumption = null;
    expect(evaluateCard(record).perks).toBeNull();
  });

  it.each([1, 4])('rejects conflicting per-use and annual-total prices and costs for quantity %s', (quantity) => {
    const record = card();
    record.benefits_catalog = [benefit({ quantity_per_year: quantity }, {
      benefit_cost_inr: 10, valuation_assumption: 'Per use; annual total',
      is_transferable_or_resellable: true, resale_base_case_inr: 60,
    })];
    const use = evaluateCard(record);
    expect(use.perks).toBeNull();
    expect(use.directCost).toBeNull();
    expect(use.net).toBeNull();
    expect(use.warnings.some((warning) => warning.includes('conflicting per-use and annual-total'))).toBe(true);
    const resale = evaluateCard(record, { mode: 'resale' });
    expect(resale.resale).toBeNull();
    expect(resale.directCost).toBeNull();
    expect(resale.netResale).toBeNull();
    record.benefits_catalog[0]!.pricing.is_transferable_or_resellable = false;
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
  });

  it.each(['fuel_surcharge_waiver', 'fuel', 'annual_perk'])('keeps %s waiver value unknown without transaction and monthly-cap eligibility', (category) => {
    const record = card();
    Object.assign(record.fees_and_charges, {
      fuel_surcharge_waiver_pct: 1, fuel_surcharge_min_txn_inr: 400,
      fuel_surcharge_max_txn_inr: 5000, fuel_surcharge_monthly_cap_inr: 250,
    });
    record.benefits_catalog = [benefit({ category, benefit_name: 'Fuel surcharge waiver', quantity_per_year: 12 }, {
      valuation_assumption: 'Per use', base_case_value_inr: 50,
    })];
    for (const options of [{ annualSpend: 120000 }, { monthlySpend: { fuel: 10000 } }]) {
      const value = evaluateCard(record, options);
      expect(value.perks).toBeNull();
      expect(value.directCost).toBeNull();
      expect(value.gross).toBeNull();
      expect(value.net).toBeNull();
      expect(value.warnings.some((warning) => warning.includes('transaction-level'))).toBe(true);
    }
    record.benefits_catalog[0]!.quantity_per_year = 1;
    record.benefits_catalog[0]!.pricing.valuation_assumption = 'Annual total';
    expect(evaluateCard(record).perks).toBeNull();
    record.fees_and_charges.fuel_surcharge_waiver_pct = null;
    expect(evaluateCard(record).perks).toBeNull();
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
    record.fees_and_charges.fuel_surcharge_waiver_pct = 0;
    expect(evaluateCard(record).perks).toBe(0);
    expect(evaluateCard(record).directCost).toBe(0);
  });

  it('keeps structured value and cost bases independent and explicit unknowns unavailable', () => {
    const record = card();
    record.benefits_catalog = [benefit({ quantity_per_year: 4 }, {
      valuation_assumption: null, value_basis: 'annual_total', cost_basis: 'per_unit', benefit_cost_inr: 10,
    })];
    const value = evaluateCard(record);
    expect(value.perks).toBe(100);
    expect(value.directCost).toBe(40);
    expect(value.net).toBe(-40);
    record.benefits_catalog[0]!.pricing.cost_basis = null;
    const unknownCost = evaluateCard(record);
    expect(unknownCost.perks).toBe(100);
    expect(unknownCost.directCost).toBeNull();
    expect(unknownCost.net).toBeNull();
    record.benefits_catalog[0]!.pricing.value_basis = null;
    expect(evaluateCard(record).perks).toBeNull();
  });

  it('honors explicit applicability and rejects conflicting welcome applicability', () => {
    const record = card();
    record.benefits_catalog = [benefit({ applicability: 'first_year' })];
    expect(evaluateCard(record, { period: 'first_year' }).perks).toBe(100);
    expect(evaluateCard(record).perks).toBe(0);
    record.benefits_catalog[0]!.applicability = null;
    expect(evaluateCard(record).perks).toBeNull();
    record.benefits_catalog[0]!.category = 'welcome';
    record.benefits_catalog[0]!.applicability = 'recurring';
    expect(evaluateCard(record).perks).toBeNull();
  });

  it('does not infer structured quarterly entitlements or choice-group use from annual spend', () => {
    const record = card();
    record.benefits_catalog = [benefit({
      issuer_terms: issuerTerms({
        entitlement_quantity: 1,
        entitlement_period: { kind: 'calendar_quarter', count: 1, anchor: null, relative_offset: 0 },
        qualifying_spend_inr: 100000,
        qualifying_period: { kind: 'calendar_quarter', count: 1, anchor: null, relative_offset: 0 },
        choice_group_id: 'quarterly-choice', choice_limit: 1,
      }),
      quantity_per_year: 4,
    })];
    expect(evaluateCard(record, { annualSpend: 400000 }).perks).toBeNull();
    expect(evaluateCard(record, { annualSpend: 400000 }).net).toBeNull();
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
  });

  it('keeps resale prohibition decisive and never treats gifting as resale permission', () => {
    const record = card();
    record.benefits_catalog = [benefit({ issuer_terms: issuerTerms({ gifting_allowed: true }) }, {
      is_transferable_or_resellable: true, resale_base_case_inr: 60,
    })];
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBeNull();
    record.benefits_catalog[0]!.issuer_terms!.resale_allowed = false;
    const prohibited = evaluateCard(record, { mode: 'resale' });
    expect(prohibited.resale).toBe(0);
    expect(prohibited.directCost).toBe(0);
    record.benefits_catalog[0]!.issuer_terms!.resale_allowed = true;
    record.benefits_catalog[0]!.issuer_terms!.transfer_allowed = false;
    expect(evaluateCard(record, { mode: 'resale' }).resale).toBe(0);
  });

  it('does not treat scenario utilization as issuer eligibility', () => {
    const record = card();
    record.benefits_catalog[0]!.pricing.utilization_quantity = { low_end: 0, base_case: 1, high_end: 4 };
    expect(evaluateCard(record).perks).toBeNull();
    expect(evaluateCard(record).net).toBeNull();
  });

  it('does not turn null eligibility booleans into disabled perks', () => {
    const record = card();
    record.benefits_catalog = [benefit({ category: 'domestic_lounge' })];
    expect(evaluateCard(record).perks).toBeNull();
    record.lounge_access.domestic_airport.enabled = false;
    expect(evaluateCard(record).perks).toBe(0);
  });

  it('checks lounge visit caps and spend periods without inventing monthly use', () => {
    const record = card();
    record.benefits_catalog = [benefit({ category: 'domestic_lounge', quantity_per_year: 5 })];
    Object.assign(record.lounge_access.domestic_airport, { enabled: true, spend_condition_inr: 0, visits_count: 1, period: 'quarter' });
    expect(evaluateCard(record).perks).toBeNull();
    record.benefits_catalog[0]!.quantity_per_year = 4;
    expect(evaluateCard(record).perks).toBe(100);
    Object.assign(record.lounge_access.domestic_airport, { spend_condition_inr: 1000, spend_condition_period: 'previous quarter' });
    expect(evaluateCard(record).perks).toBeNull();
  });

  it('rejects negative prices and keeps direct cost completeness separate', () => {
    const record = card();
    record.benefits_catalog[0]!.pricing.base_case_value_inr = -1;
    expect(evaluateCard(record).perks).toBeNull();
    record.benefits_catalog[0]!.pricing.base_case_value_inr = 100;
    record.benefits_catalog[0]!.pricing.benefit_cost_inr = null;
    const value = evaluateCard(record);
    expect(value.perks).toBe(100);
    expect(value.directCost).toBeNull();
    expect(value.net).toBeNull();
    expect(value.componentsComplete.perks).toBe(true);
    expect(value.componentsComplete.directCost).toBe(false);
  });

  it('does not sum duplicate benefits or overlapping reward aggregates', () => {
    const record = card();
    record.benefits_catalog.push(benefit());
    expect(evaluateCard(record).perks).toBeNull();
    record.benefits_catalog = [benefit({ category: 'rewards' }), benefit({ benefit_id: 'another-reward', category: 'cashback' })];
    expect(evaluateCard(record).rewards).toBeNull();
  });

  it('replaces reward-rate totals with catalog rewards and avoids renewal double-counting', () => {
    const record = card();
    record.rewards.reward_type = 'cashback';
    record.rewards.base_reward_pct = 10;
    record.fees_and_charges.renewal_benefit_value_inr = 100;
    record.benefits_catalog = [benefit({ category: 'rewards' }), benefit({ benefit_id: 'renewal', category: 'renewal' })];
    const value = evaluateCard(record);
    expect(value.rewards).toBe(100);
    expect(value.perks).toBe(100);
    expect(value.gross).toBe(200);
    expect(value.net).toBe(100);
  });
});

describe('conservative scenario helpers', () => {
  it('recomputes outputs instead of accepting stored totals or waived flags', () => {
    const record = card();
    Object.assign(record.valuation_model.scenarios.base_case, { rewards_value_inr: 1000000, net_benefit_inr: 1000000, fee_waived: true });
    const scenarios = computeScenarios(record);
    expect(scenarios.base_case.rewards_value_inr).toBe(0);
    expect(scenarios.base_case.net_benefit_inr).toBe(0);
    expect(scenarios.base_case.fee_waived).toBe(false);
    expect(scenarios.low_end.perks_and_milestones_value_inr).toBe(50);
    expect(scenarios.high_end.perks_and_milestones_value_inr).toBe(150);
    expect(checkScenarios(record).some((warning) => warning.includes('net_benefit_inr'))).toBe(true);
    record.valuation_model.scenarios = scenarios;
    expect(checkScenarios(record)).toEqual([]);
  });

  it('recomputes using the stored period and keeps use and resale direct costs separate', () => {
    const record = card();
    record.benefits_catalog = [benefit({ category: 'welcome' }, { benefit_cost_inr: 10 })];
    for (const scenario of Object.values(computeScenarios(record))) {
      expect(scenario.period).toBe('renewal');
      expect(scenario.net_fee_paid_inr).toBe(100);
      expect(scenario.perks_and_milestones_value_inr).toBe(0);
    }
    record.valuation_model.scenarios.base_case.period = 'first_year';
    const scenarios = computeScenarios(record);
    expect(scenarios.base_case.period).toBe('first_year');
    expect(scenarios.base_case.net_fee_paid_inr).toBe(50);
    expect(scenarios.base_case.perks_and_milestones_value_inr).toBe(100);
    expect(scenarios.base_case.benefit_direct_cost_inr).toBe(10);
    expect(scenarios.base_case.resale_benefit_direct_cost_inr).toBe(0);
    expect(scenarios.low_end.period).toBe('renewal');
    expect(scenarios.low_end.perks_and_milestones_value_inr).toBe(0);
    expect(evaluateCard(record, { period: 'renewal' }).perks).toBe(0);
    record.valuation_model.scenarios.base_case.period = null;
    const unknown = evaluateCard(record);
    expect(unknown.fee).toBeNull();
    expect(unknown.perks).toBeNull();
    expect(unknown.net).toBeNull();
    const unknownScenario = computeScenarios(record).base_case;
    expect(unknownScenario.period).toBeNull();
    expect(unknownScenario.fee_waived).toBeNull();
    expect(unknownScenario.net_fee_paid_inr).toBeNull();
    expect(unknownScenario.net_benefit_inr).toBeNull();
    const explicitRenewal = computeScenarios(record, { period: 'renewal' }).base_case;
    expect(explicitRenewal.period).toBe('renewal');
    expect(explicitRenewal.net_fee_paid_inr).toBe(100);
    expect(explicitRenewal.perks_and_milestones_value_inr).toBe(0);
  });

  it('does not label a zero published fee as a spend waiver', () => {
    const record = card();
    record.fees_and_charges.annual_fee_inr = 0;
    expect(computeScenarios(record).base_case.fee_waived).toBe(false);
  });
});
