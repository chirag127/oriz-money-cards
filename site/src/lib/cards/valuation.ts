import type { CardRecordV2 } from './research.ts';

export const SCENARIOS = ['low_end', 'base_case', 'high_end'] as const;
export type Scenario = (typeof SCENARIOS)[number];
export type ValuationOptions = {
  annualSpend?: number;
  monthlySpend?: Partial<Record<keyof CardRecordV2['category_rates'], number>>;
  scenario?: Scenario;
  mode?: 'use' | 'resale';
  period?: 'first_year' | 'renewal';
};
type Amount = number | null;
type Component = 'fee' | 'directCost' | 'rewards' | 'perks' | 'gross' | 'resale' | 'net' | 'netResale';
export type CardValuation = Record<Component, Amount> & {
  complete: boolean;
  componentsComplete: Record<Component, boolean>;
  warnings: string[];
};
type Benefit = CardRecordV2['benefits_catalog'][number];
type Warn = (message: string) => void;

const round = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
const nonnegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const percentage = (value: unknown): value is number => nonnegative(value) && value <= 100;
const sum = (values: Amount[]): Amount =>
  values.some((value) => value === null) ? null : round(values.reduce<number>((total, value) => total + (value ?? 0), 0));
const normalize = (value: string | null | undefined): string => (value ?? '').toLowerCase().replace(/[_-]+/g, ' ').trim();
const annualPeriod = (value: string | null | undefined): boolean =>
  /^(annual|annually|year|yearly|per year|card year|calendar year|membership year|anniversary year|12 months|365 days)$/.test(normalize(value));

function spendFor(record: CardRecordV2, options: ValuationOptions, warn: Warn): Amount {
  let value = options.annualSpend ?? record.valuation_model.scenarios[options.scenario ?? 'base_case'].assumed_annual_spend_inr;
  if (options.monthlySpend !== undefined) {
    let monthlyTotal = 0;
    for (const [category, amount] of Object.entries(options.monthlySpend)) {
      if (!Object.hasOwn(record.category_rates, category) || !nonnegative(amount)) {
        warn('Monthly spend must use supported categories and finite, non-negative amounts.');
        return null;
      }
      monthlyTotal += amount;
    }
    const annualized = round(monthlyTotal * 12);
    if (options.annualSpend !== undefined && (!nonnegative(options.annualSpend) || round(options.annualSpend) !== annualized)) {
      warn('Annual spend conflicts with the supplied monthly category budget.');
      return null;
    }
    value = annualized;
    warn('The supplied monthly category budget is assumed to repeat for all twelve months.');
  }
  if (!nonnegative(value)) {
    warn(value == null ? 'Annual spend is unknown.' : 'Annual spend must be a finite, non-negative number.');
    return null;
  }
  return value;
}

function feeFor(record: CardRecordV2, spend: Amount, period: 'first_year' | 'renewal' | null, warn: Warn): Amount {
  if (period === null) return null;
  const fees = record.fees_and_charges;
  const joining = period === 'first_year';
  const amount = joining ? fees.joining_fee_inr : fees.annual_fee_inr;
  const label = joining ? 'Joining' : 'Renewal';
  const relevantFeeKind = joining ? /^joining fee$/ : /^(annual fee|renewal fee)$/;
  if (fees.fee_rules?.some((rule) => rule.fee_kind == null || relevantFeeKind.test(normalize(rule.fee_kind)))) {
    warn(`${label} fee has structured conditions that cannot be replaced by legacy fee or waiver amounts.`);
    return null;
  }
  if (!nonnegative(amount)) {
    warn(`${label} fee is unknown or invalid.`);
    return null;
  }
  if (amount === 0) return 0;
  const threshold = joining ? fees.joining_fee_waiver_spend_inr : fees.annual_fee_waiver_spend_inr;
  if (threshold != null) {
    if (!nonnegative(threshold)) {
      warn(`${label} fee-waiver threshold is invalid.`);
      return null;
    }
    if (threshold === 0) return 0;
    if (spend === null) {
      warn(`${label} fee waiver cannot be evaluated without supported spend.`);
      return null;
    }
    if (spend >= threshold) {
      const supportedPeriod = joining
        ? fees.joining_fee_waiver_days === 365
        : annualPeriod(fees.annual_fee_waiver_period);
      if (!supportedPeriod || record.exclusions.no_fee_waiver_categories.length > 0 ||
        record.exclusions.rules?.some((rule) => rule.scope === 'fee_waiver')) {
        warn(`${label} fee waiver needs qualifying spend for its stated period; annual total spend is insufficient.`);
        return null;
      }
      return 0;
    }
  } else {
    warn(`${label} waiver terms are unknown; the disclosed fee is shown without assuming a waiver.`);
  }
  const extra = joining ? fees.joining_fee_gst_extra : fees.annual_fee_gst_extra;
  if (extra === false) return round(amount);
  const gst = record.valuation_model.gst_pct ?? fees.gst_rate_pct;
  if (extra !== true || !percentage(gst)) {
    warn(`${label} fee GST treatment or rate is unknown.`);
    return null;
  }
  return round(amount * (1 + gst / 100));
}

function unsupportedRewardRules(record: CardRecordV2): boolean {
  return Boolean(record.rewards.earning_rules?.length || record.rewards.cap_groups?.length ||
    record.exclusions.rules?.some((rule) => rule.scope === 'reward'));
}

function spendRewards(record: CardRecordV2, spend: Amount, monthlySpend: ValuationOptions['monthlySpend'], warn: Warn): Amount {
  if (spend === null) return null;
  if (spend === 0) return 0;
  if (unsupportedRewardRules(record)) {
    warn('Structured reward rules, shared caps or exclusions need supported qualifying transactions; legacy rates cannot replace them.');
    return null;
  }
  const rewards = record.rewards;
  if (/^(none|no rewards?)$/.test(normalize(rewards.reward_type))) return 0;
  if (record.exclusions.no_reward_mccs.length > 0 || record.exclusions.excluded_merchants.length > 0 || rewards.accelerated_rules.length > 0) {
    warn('Category totals do not establish merchant/MCC eligibility or accelerated-rule conditions.');
    return null;
  }
  const uncappedNote = /^(uncapped|no cap|no reward cap|no monthly cap|no monthly reward cap)$/;
  if (monthlySpend !== undefined) {
    const entries = Object.entries(monthlySpend) as [keyof CardRecordV2['category_rates'], number][];
    const excluded = record.exclusions.no_reward_categories.map(normalize);
    const categories = Object.keys(record.category_rates);
    if (excluded.some((category) => !categories.some((key) => normalize(key) === category))) {
      warn('Reward exclusions cannot be resolved from the supplied category budget.');
      return null;
    }
    let monthlyValue = 0;
    for (const [category, amount] of entries) {
      if (amount === 0 || excluded.includes(normalize(category))) continue;
      const rate = record.category_rates[category];
      if (!percentage(rate.reward_pct)) {
        warn(`${category}: a supported category reward percentage is unavailable.`);
        return null;
      }
      if (rate.reward_pct === 0 || rate.monthly_cap_inr === 0) continue;
      const note = normalize(rate.notes);
      const explicitlyUncapped = rate.monthly_cap_inr === null && uncappedNote.test(note);
      if ((!nonnegative(rate.monthly_cap_inr) && !explicitlyUncapped) || (note !== '' && !explicitlyUncapped)) {
        warn(`${category}: the monthly reward cap or eligibility conditions are unknown or unsupported.`);
        return null;
      }
      const value = amount * rate.reward_pct / 100;
      monthlyValue += explicitlyUncapped ? value : Math.min(value, rate.monthly_cap_inr!);
    }
    return round(monthlyValue * 12);
  }
  if (rewards.base_reward_pct != null) {
    if (!percentage(rewards.base_reward_pct)) {
      warn('Base reward percentage is invalid.');
      return null;
    }
    const uniform = Object.values(record.category_rates).every((rate) =>
      rate.reward_pct === rewards.base_reward_pct && (rate.reward_pct === 0 ||
        (rate.monthly_cap_inr === null && uncappedNote.test(normalize(rate.notes)))));
    if (!uniform || record.exclusions.no_reward_categories.length > 0 ||
      (rewards.upi_reward_pct != null && rewards.upi_reward_pct !== rewards.base_reward_pct)) {
      warn('Rewards need eligible category/monthly spend and supported caps or conditions; annual spend alone is insufficient.');
      return null;
    }
    return round(spend * rewards.base_reward_pct / 100);
  }
  if (nonnegative(rewards.base_earn_points) && nonnegative(rewards.base_earn_spend_unit_inr) && rewards.base_earn_spend_unit_inr > 0) {
    if (rewards.base_earn_points === 0) return 0;
    const price = rewards.statement_credit_value_inr ?? rewards.best_redemption_value_inr;
    if (!nonnegative(price)) {
      warn('Reward points have no supported INR redemption price.');
      return null;
    }
    warn('Point earnings require transaction-level spend-block rounding; annual spend alone is insufficient.');
    return null;
  }
  warn('A supported cash-equivalent reward rate is unavailable.');
  return null;
}

function appliesInPeriod(benefit: Benefit, period: 'first_year' | 'renewal' | null, warn: Warn): boolean | null {
  const category = normalize(benefit.category);
  const assumption = normalize(benefit.pricing.valuation_assumption);
  const firstOnly = /welcome|joining|first year|one time|signup|sign up/.test(category) ||
    /\b(first year only|one time|joining only|welcome benefit)\b/.test(assumption);
  const renewalOnly = /renewal/.test(category) || /\b(renewal only|on renewal)\b/.test(assumption);
  if (firstOnly && renewalOnly) {
    warn(`${benefit.benefit_name}: conflicting first-year and renewal assumptions.`);
    return null;
  }
  if (benefit.applicability !== undefined) {
    if (benefit.applicability === null || (firstOnly && benefit.applicability !== 'first_year') ||
      (renewalOnly && benefit.applicability !== 'renewal')) {
      warn(`${benefit.benefit_name}: benefit applicability is unknown or conflicts with its period assumptions.`);
      return null;
    }
    return benefit.applicability === 'recurring' ? true : period === null ? null : benefit.applicability === period;
  }
  if (firstOnly) return period === null ? null : period === 'first_year';
  if (renewalOnly) return period === null ? null : period === 'renewal';
  if (benefit.quantity_per_year != null || /\b(annual|annually|yearly|per year|membership year|calendar year|12 months)\b/.test(assumption) || /recurring/.test(category)) return true;
  warn(`${benefit.benefit_name}: benefit period is unsupported.`);
  return null;
}

function periodMultiplier(period: string | null | undefined): Amount {
  const value = normalize(period);
  if (annualPeriod(value)) return 1;
  if (/^(month|monthly|per month)$/.test(value)) return 12;
  if (/^(quarter|quarterly|per quarter)$/.test(value)) return 4;
  if (/^(half year|half yearly|half annually|semiannual|semiannually)$/.test(value)) return 2;
  return null;
}

function domainConditions(record: CardRecordV2, benefit: Benefit, spend: Amount, warn: Warn): boolean | null {
  const category = normalize(benefit.category);
  if (/\bfuel\b/.test(category) || /\bfuel\b.*\bwaiver\b/.test(normalize(benefit.benefit_name))) {
    if (record.fees_and_charges.fuel_surcharge_waiver_pct === 0) return false;
    warn(`${benefit.benefit_name}: fuel surcharge waivers need eligible transaction-level amounts and monthly cap usage; annual spend or quantity is insufficient.`);
    return null;
  }
  let terms: {
    enabled: boolean | null;
    spend_condition_inr: number | null;
    spend_condition_period: string | null;
    visits_count?: number | null;
    period?: string | null;
  } | undefined;
  if (/lounge/.test(category)) {
    if (/international/.test(category)) terms = record.lounge_access.international_airport;
    else if (/railway/.test(category)) terms = record.lounge_access.railway;
    else if (/domestic/.test(category)) terms = record.lounge_access.domestic_airport;
    else {
      warn(`${benefit.benefit_name}: lounge type and eligibility are unspecified.`);
      return null;
    }
  } else if (/golf/.test(category)) terms = record.lifestyle_and_perks.golf;
  else if (/movies?/.test(category)) terms = record.lifestyle_and_perks.movies;
  else if (/dining/.test(category)) {
    const dining = record.lifestyle_and_perks.dining;
    if (dining.enabled === false) return false;
    warn(`${benefit.benefit_name}: dining discounts need eligible bills, minimum-bill conditions and monthly use; an annual quantity is insufficient.`);
    return null;
  }
  if (!terms) return true;
  if (terms.enabled === false) return false;
  if (terms.enabled !== true) {
    warn(`${benefit.benefit_name}: eligibility is unknown.`);
    return null;
  }
  const condition = terms.spend_condition_inr;
  if (!nonnegative(condition)) {
    warn(`${benefit.benefit_name}: domain spend condition is unknown or invalid.`);
    return null;
  }
  if (condition > 0) {
    if (spend !== null && spend < condition) return false;
    if (spend === null || !annualPeriod(terms.spend_condition_period) || record.exclusions.no_lounge_spend_categories.length > 0) {
      warn(`${benefit.benefit_name}: annual total cannot establish its spend-period eligibility.`);
      return null;
    }
  }
  if (/golf/.test(category)) {
    const golf = record.lifestyle_and_perks.golf;
    if (!nonnegative(golf.rounds_or_lessons_per_month) || !nonnegative(benefit.quantity_per_year) || golf.notes?.trim()) {
      warn(`${benefit.benefit_name}: golf caps or booking conditions are unsupported.`);
      return null;
    }
    if (benefit.quantity_per_year > golf.rounds_or_lessons_per_month * 12) {
      warn(`${benefit.benefit_name}: valued quantity exceeds the documented golf cap.`);
      return null;
    }
  }
  if (/movies?/.test(category)) {
    const movies = record.lifestyle_and_perks.movies;
    if (!nonnegative(movies.uses_per_month) || !nonnegative(benefit.quantity_per_year) || !nonnegative(movies.min_tickets) || movies.min_tickets > 0) {
      warn(`${benefit.benefit_name}: movie usage caps or ticket-purchase conditions are unsupported.`);
      return null;
    }
    if (benefit.quantity_per_year > movies.uses_per_month * 12) {
      warn(`${benefit.benefit_name}: valued quantity exceeds the documented movie cap.`);
      return null;
    }
  }
  if ('visits_count' in terms) {
    const visits = terms.visits_count;
    const periods = periodMultiplier(terms.period);
    if (nonnegative(visits) && periods !== null && nonnegative(benefit.quantity_per_year)) {
      if (benefit.quantity_per_year > visits * periods) {
        warn(`${benefit.benefit_name}: valued quantity exceeds the documented visit cap.`);
        return null;
      }
    } else {
      warn(`${benefit.benefit_name}: visit cap or annual quantity is unsupported.`);
      return null;
    }
  }
  return true;
}

function unlocked(record: CardRecordV2, benefit: Benefit, spend: Amount, warn: Warn): boolean | null {
  if (benefit.issuer_terms !== undefined) {
    warn(`${benefit.benefit_name}: structured issuer entitlement, qualifying periods, choices or fulfillment need supported eligibility inputs.`);
    return null;
  }
  const scope = /lounge/.test(normalize(benefit.category)) ? 'lounge' : 'milestones';
  if (record.exclusions.rules?.some((rule) => rule.scope === scope)) {
    warn(`${benefit.benefit_name}: structured exclusions cannot be established from aggregate spend.`);
    return null;
  }
  if (benefit.pricing.utilization_quantity !== undefined) {
    warn(`${benefit.benefit_name}: scenario utilization needs supported entitlement and period-specific usage inputs.`);
    return null;
  }
  const threshold = benefit.pricing.spend_required_to_unlock_inr;
  if (!nonnegative(threshold)) {
    warn(`${benefit.benefit_name}: unlock spend is unknown or invalid.`);
    return null;
  }
  if (threshold > 0) {
    if (spend !== null && spend < threshold) return false;
    const assumption = normalize(benefit.pricing.valuation_assumption);
    const annualSpendGate = /\b(annual|yearly|membership year|calendar year|12 months) (qualifying )?spend\b|\bspend (annually|per year|in (a|the) (membership |calendar )?year)\b/.test(assumption);
    if (spend === null || !annualSpendGate || record.exclusions.no_milestone_categories.length > 0) {
      warn(`${benefit.benefit_name}: unlock requires supported qualifying spend and its period.`);
      return null;
    }
  }
  return domainConditions(record, benefit, spend, warn);
}

function unitMultiplier(benefit: Benefit, basis: Benefit['pricing']['value_basis'], warn: Warn): Amount {
  const quantity = benefit.quantity_per_year;
  if (!nonnegative(quantity)) {
    warn(`${benefit.benefit_name}: annual benefit quantity is unknown or invalid.`);
    return null;
  }
  if (quantity === 0) return 0;
  const assumption = normalize(benefit.pricing.valuation_assumption);
  const perUse = /\b(per use|per visit|per unit|each visit|each use|each unit)\b/.test(assumption);
  const annualTotal = /\b(annual total|yearly total|total annual|annual value|yearly value)\b/.test(assumption);
  if (perUse && annualTotal) {
    warn(`${benefit.benefit_name}: conflicting per-use and annual-total pricing.`);
    return null;
  }
  if (basis === null) {
    warn(`${benefit.benefit_name}: pricing basis is unknown.`);
    return null;
  }
  if (basis === 'per_unit') return quantity;
  if (basis === 'annual_total') return 1;
  if (quantity <= 1) return quantity;
  if (perUse) return quantity;
  if (annualTotal) return 1;
  warn(`${benefit.benefit_name}: unit versus annual-total pricing is unspecified.`);
  return null;
}

function resalePermission(benefit: Benefit): boolean | null {
  const terms = benefit.issuer_terms;
  if (benefit.pricing.is_transferable_or_resellable === false || terms?.transfer_allowed === false || terms?.resale_allowed === false) return false;
  return terms === undefined ? benefit.pricing.is_transferable_or_resellable : terms.resale_allowed;
}

function benefitAmount(benefit: Benefit, scenario: Scenario, mode: 'use' | 'resale', warn: Warn): { value: Amount; cost: Amount } {
  const pricing = benefit.pricing;
  if (mode === 'resale') {
    const permission = resalePermission(benefit);
    if (permission === false) return { value: 0, cost: 0 };
    if (permission !== true) {
      warn(`${benefit.benefit_name}: transfer/resale permission is unknown.`);
      return { value: null, cost: null };
    }
  }
  const multiplier = unitMultiplier(benefit, pricing.value_basis, warn);
  const costMultiplier = unitMultiplier(benefit, pricing.cost_basis, warn);
  const rawCost = pricing.benefit_cost_inr;
  const cost = costMultiplier === 0 ? 0 : costMultiplier !== null && nonnegative(rawCost) ? round(rawCost * costMultiplier) : null;
  if (cost === null) warn(`${benefit.benefit_name}: direct cost is unknown or invalid.`);
  if (multiplier === null) return { value: null, cost };
  if (multiplier === 0) return { value: 0, cost };
  let rawValue: unknown = pricing[`${scenario}_value_inr`];
  if (mode === 'resale') {
    rawValue = pricing[`resale_${scenario}_inr`];
    if (rawValue == null && percentage(pricing.resale_haircut_pct) && nonnegative(pricing[`${scenario}_value_inr`])) {
      rawValue = pricing[`${scenario}_value_inr`]! * (1 - pricing.resale_haircut_pct / 100);
    }
  }
  if (!nonnegative(rawValue)) {
    warn(`${benefit.benefit_name}: supported ${mode === 'use' ? scenario : 'resale'} price is unavailable or invalid.`);
    return { value: null, cost };
  }
  return { value: round(rawValue * multiplier), cost };
}

/** Evaluates the supplied, supported catalog only; stored scenario outputs are never treated as evidence. */
export function evaluateCard(record: CardRecordV2, options: ValuationOptions = {}): CardValuation {
  const warnings: string[] = [];
  const warn: Warn = (message) => { if (!warnings.includes(message)) warnings.push(message); };
  const scenario = options.scenario ?? 'base_case';
  const mode = options.mode ?? 'use';
  const storedPeriod = record.valuation_model.scenarios[scenario].period;
  const period = options.period ?? (storedPeriod === undefined ? 'renewal' : storedPeriod);
  if (period === null) warn('Valuation period is unknown; first-year versus renewal amounts cannot be assumed.');
  const spend = spendFor(record, options, warn);
  const fee = feeFor(record, spend, period, warn);
  const rewardValues: Amount[] = [];
  const perkValues: Amount[] = [];
  const resaleValues: Amount[] = [];
  const costs: Amount[] = [];
  const seen = new Set<string | null>();
  let hasRewardCatalog = false;
  let hasRenewalCatalog = false;
  for (const benefit of record.benefits_catalog) {
    if (/insurance|protection|accident cover|sum insured/.test(`${normalize(benefit.category)} ${normalize(benefit.benefit_name)}`)) {
      warn('Insurance cover/face amounts are excluded from cash benefit value.');
      continue;
    }
    // Transfer prohibition is decisive even when use prices, identity or eligibility are unknown.
    if (mode === 'resale' && resalePermission(benefit) === false) continue;
    const reward = /^(rewards?|base rewards?|cashback|points|reward points|annual rewards?)$/.test(normalize(benefit.category));
    if (/renewal/.test(`${normalize(benefit.category)} ${normalize(benefit.pricing.valuation_assumption)}`)) hasRenewalCatalog = true;
    const values = mode === 'resale' ? resaleValues : reward ? rewardValues : perkValues;
    if (benefit.benefit_id === null || benefit.category === null) {
      warn(`${benefit.benefit_name}: benefit identity or category is unknown.`);
      values.push(null);
      costs.push(null);
      continue;
    }
    if (seen.has(benefit.benefit_id)) {
      warn(`${benefit.benefit_name}: duplicate benefit ID prevents a reliable aggregate.`);
      values.push(null);
      costs.push(null);
      continue;
    }
    seen.add(benefit.benefit_id);
    const applies = appliesInPeriod(benefit, period, warn);
    if (applies === false) continue;
    if (reward) hasRewardCatalog = true;
    let eligible = applies === null ? null : unlocked(record, benefit, spend, warn);
    if (reward && unsupportedRewardRules(record)) {
      warn('Catalog reward prices cannot establish eligibility under structured reward rules, shared caps or exclusions.');
      eligible = null;
    }
    if (eligible === false) continue;
    if (eligible === null) {
      values.push(null);
      costs.push(null);
      continue;
    }
    const amount = benefitAmount(benefit, scenario, mode, warn);
    values.push(amount.value);
    costs.push(amount.cost);
  }
  if (record.benefits_catalog.length === 0) {
    warn('The benefit catalog has no supported perk prices or direct costs; an empty catalog does not establish zero value.');
    perkValues.push(null);
    resaleValues.push(null);
    costs.push(null);
  }
  if (period === 'renewal' && !hasRenewalCatalog && record.fees_and_charges.renewal_benefit_value_inr != null &&
    record.fees_and_charges.renewal_benefit_value_inr !== 0) {
    warn('The renewal benefit needs a catalog entry with eligibility, cost and pricing; it is not added a second time.');
    perkValues.push(null);
    resaleValues.push(null);
    costs.push(null);
  }
  if (mode === 'use' && hasRewardCatalog) {
    warn('Catalog reward totals replace spend-rate rewards; the two are not added together.');
    if (rewardValues.length > 1) {
      warn('Multiple reward aggregates may overlap; their independence is unsupported.');
      rewardValues.push(null);
    }
  }
  const directCost = sum(costs);
  const rewards = mode === 'use' ? hasRewardCatalog ? sum(rewardValues) : spendRewards(record, spend, options.monthlySpend, warn) : null;
  const perks = mode === 'use' ? sum(perkValues) : null;
  const gross = mode === 'use' ? sum([rewards, perks]) : null;
  const resale = mode === 'resale' ? sum(resaleValues) : null;
  const net = gross === null || fee === null || directCost === null ? null : round(gross - fee - directCost);
  const netResale = resale === null || fee === null || directCost === null ? null : round(resale - fee - directCost);
  const components = { fee, directCost, rewards, perks, gross, resale, net, netResale };
  for (const key of Object.keys(components) as Component[]) {
    const value = components[key];
    if (value !== null && !Number.isFinite(value)) {
      components[key] = null;
      warn(`${key}: the supplied amounts exceed finite calculation limits.`);
    }
  }
  const componentsComplete = Object.fromEntries(Object.entries(components).map(([key, value]) => [key, value !== null])) as Record<Component, boolean>;
  const complete = mode === 'use'
    ? [components.fee, components.directCost, components.rewards, components.perks, components.gross, components.net].every((value) => value !== null)
    : [components.fee, components.directCost, components.resale, components.netResale].every((value) => value !== null);
  return { ...components, complete, componentsComplete, warnings };
}

/** Recomputes scenario outputs without trusting previously stored totals or fee-waived flags. */
export function computeScenarios(record: CardRecordV2, options: Omit<ValuationOptions, 'scenario' | 'mode'> = {}): CardRecordV2['valuation_model']['scenarios'] {
  return Object.fromEntries(SCENARIOS.map((scenario) => {
    const use = evaluateCard(record, { ...options, scenario, mode: 'use' });
    const resale = evaluateCard(record, { ...options, scenario, mode: 'resale' });
    const spend = spendFor(record, { ...options, scenario }, () => {});
    const storedPeriod = record.valuation_model.scenarios[scenario].period;
    const period = options.period ?? (storedPeriod === undefined ? 'renewal' : storedPeriod);
    const rawFee = period === null ? null : period === 'first_year' ? record.fees_and_charges.joining_fee_inr : record.fees_and_charges.annual_fee_inr;
    return [scenario, {
      period,
      assumed_annual_spend_inr: nonnegative(spend) ? spend : null,
      fee_waived: use.fee === null || !nonnegative(rawFee) ? null : rawFee > 0 && use.fee === 0,
      net_fee_paid_inr: use.fee,
      benefit_direct_cost_inr: use.directCost,
      resale_benefit_direct_cost_inr: resale.directCost,
      rewards_value_inr: use.rewards,
      perks_and_milestones_value_inr: use.perks,
      gross_benefit_value_inr: use.gross,
      resale_value_inr: resale.resale,
      net_benefit_inr: use.net,
      net_resale_benefit_inr: resale.netResale,
    }];
  })) as CardRecordV2['valuation_model']['scenarios'];
}

/** Lists unsupported/mismatching non-null stored outputs; null placeholders remain legitimate unknowns. */
export function checkScenarios(record: CardRecordV2, options: Omit<ValuationOptions, 'scenario' | 'mode'> = {}): string[] {
  const computed = computeScenarios(record, options);
  const warnings: string[] = [];
  for (const scenario of SCENARIOS) {
    for (const key of Object.keys(record.valuation_model.scenarios[scenario]) as (keyof typeof computed[typeof scenario])[]) {
      if (key === 'assumed_annual_spend_inr') continue;
      const stored = record.valuation_model.scenarios[scenario][key];
      if (stored !== null && stored !== computed[scenario][key]) warnings.push(`${scenario}.${key}: stored value is unsupported or differs from conservative recomputation.`);
    }
  }
  return warnings;
}
