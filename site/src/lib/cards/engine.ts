// Deterministic card math. No AI: every number shown in the tools comes from here.
import { GST_RATE, inr, pct, round2 } from './format.ts';
import { type CardDoc, type IndexCard, SPEND_CATEGORIES, type SpendCategory } from './types.ts';
import { evaluateCard } from './valuation.ts';

export type SpendProfile = Partial<Record<SpendCategory, number>>;

export const CATEGORY_LABEL: Record<SpendCategory, string> = {
  online: 'Online shopping',
  dining: 'Dining and food delivery',
  groceries: 'Groceries',
  travel: 'Travel (flights, hotels, cabs)',
  fuel: 'Fuel',
  utilities: 'Bills and recharges',
  entertainment: 'Movies and OTT',
  other: 'Everything else',
};

function displayLounge(access: NonNullable<NonNullable<IndexCard['loungeDetails']>['domestic']>) {
  return {
    enabled: access.enabled, visits_count: access.visits_count, period: access.period,
    spend_condition_inr: access.spend_condition_inr, spend_condition_period: access.spend_condition_period,
    ...('visits_unlimited' in access ? { visits_unlimited: access.visits_unlimited } : {}),
  };
}

/** Slim index row for one full card (written to public/data/index.json at build time). */
export function toIndexCard(card: CardDoc): IndexCard {
  const detail = card.detail;
  const rates: Partial<Record<SpendCategory, number>> = {};
  if (detail) {
    // The slim index cannot express merchant restrictions, caps or conditional earn rules.
    // Only directly comparable, unqualified category rates belong in its flat rate table.
    for (const category of ['online', 'dining', 'travel', 'fuel', 'utilities'] as const) {
      const rate = detail.category_rates[category];
      if (rate.reward_pct !== null && rate.monthly_cap_inr === null && !rate.notes?.trim()) {
        rates[category] = rate.reward_pct;
      }
    }
  } else {
    for (const r of card.rewards.rates) {
      if (r.pct === null) continue;
      rates[r.category] = Math.max(rates[r.category] ?? 0, r.pct);
    }
  }
  const lounge = detail ? [
    detail.lounge_access.domestic_airport,
    detail.lounge_access.international_airport,
    detail.lounge_access.railway,
  ].map((access): number | null => {
    if (access.enabled === false) return 0;
    if (access.enabled !== true || (access.spend_condition_inr !== null && access.spend_condition_inr > 0)) return null;
    if ('visits_unlimited' in access && access.visits_unlimited === true) return -1;
    if (access.visits_count === null) return null;
    // Do not turn an unknown or nonannual period into an annual visit allowance.
    const period = (access.period ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ');
    if (!/^(annual|annually|year|yearly|per year|calendar year|membership year|anniversary year|12 months|365 days)$/.test(period)) return null;
    return access.visits_count;
  }) : null;
  return {
    id: card.id,
    name: card.name,
    issuerId: card.issuerId,
    issuerName: card.issuerName,
    type: card.type,
    networks: detail ? detail.identity.network : card.networks,
    status: card.status,
    confidence: card.confidence,
    joiningInr: detail ? detail.fees_and_charges.joining_fee_inr : card.fees.joiningInr,
    annualInr: detail ? detail.fees_and_charges.annual_fee_inr : card.fees.annualInr,
    waiverSpendInr: detail ? detail.fees_and_charges.annual_fee_waiver_spend_inr : card.fees.waiverSpendInr,
    forexPct: detail ? detail.fees_and_charges.forex_markup_pct : card.fees.forexPct,
    interestMonthlyPct: detail ? detail.fees_and_charges.interest_rate_monthly_pct : card.interest.monthlyPct,
    basePct: detail ? detail.rewards.base_reward_pct : card.rewards.basePct,
    rates,
    pointValueInr: detail ? detail.rewards.best_redemption_value_inr : card.rewards.pointValueInr,
    rewardCurrency: detail ? detail.rewards.unit_name : card.rewards.currency,
    rewardText: detail ? detail.rewards.base_earn_raw : card.rewards.baseText,
    ...(detail ? { loungeDetails: {
      domestic: displayLounge(detail.lounge_access.domestic_airport),
      international: displayLounge(detail.lounge_access.international_airport),
      railway: displayLounge(detail.lounge_access.railway),
    } } : {}),
    loungeDomestic: lounge ? lounge[0] ?? null : card.lounge.domestic,
    loungeInternational: lounge ? lounge[1] ?? null : card.lounge.international,
    loungeRailway: lounge ? lounge[2] ?? null : card.lounge.railway,
    upi: detail ? detail.identity.is_upi_enabled : card.features.upi,
    // A salaried-only threshold cannot describe all applicants in this generic index field.
    minIncomeInr: detail
      ? detail.eligibility_and_application.min_income_salaried_annual_inr === detail.eligibility_and_application.min_income_self_employed_itr_inr
        ? detail.eligibility_and_application.min_income_salaried_annual_inr
        : null
      : card.eligibility.minIncomeInr,
    category21: card.detail?.identity.category_21 ?? null,
    isLtf: card.detail?.identity.is_ltf ?? null,
    valuationBase: card.detail ? evaluateCard(card.detail, { scenario: 'base_case', mode: 'use' }).net : null,
    resaleBase: card.detail ? evaluateCard(card.detail, { scenario: 'base_case', mode: 'resale' }).netResale : null,
  };
}

/** Reward rate for a category: the category rate if known, else the base rate, else null. */
export function rateFor(card: Pick<IndexCard, 'rates' | 'basePct'>, category: SpendCategory): number | null {
  return card.rates[category] ?? card.basePct ?? null;
}

export function hasRewardData(card: Pick<IndexCard, 'rates' | 'basePct'>): boolean {
  return card.basePct !== null || Object.keys(card.rates).length > 0;
}

export interface CategoryLine {
  readonly category: SpendCategory;
  readonly yearlySpend: number;
  readonly ratePct: number;
  readonly yearlyReward: number;
}

export interface CardValue {
  readonly card: IndexCard;
  readonly lines: readonly CategoryLine[];
  readonly yearlySpend: number;
  readonly yearlyReward: number;
  /** Annual fee plus GST, or 0 when the yearly spend meets the waiver spend. */
  readonly yearlyFee: number;
  readonly feeWaived: boolean;
  readonly loungeValue: number;
  readonly net: number;
  readonly effectivePct: number;
}

export interface ValueOptions {
  /** Lounge visits you would use each year (domestic). */
  readonly loungeVisitsUsed?: number;
  /** What one lounge visit is worth to you, in rupees. */
  readonly loungeVisitValue?: number;
}

/** Yearly value of a card for a monthly spend profile. Returns null when the card has no reward data. */
export function cardValue(card: IndexCard, monthly: SpendProfile, opts: ValueOptions = {}): CardValue | null {
  if (!hasRewardData(card)) return null;
  const lines: CategoryLine[] = [];
  let yearlySpend = 0;
  let yearlyReward = 0;
  for (const category of SPEND_CATEGORIES) {
    const m = monthly[category] ?? 0;
    if (!(m > 0)) continue;
    const ratePct = rateFor(card, category) ?? 0;
    const spend = m * 12;
    const reward = round2((spend * ratePct) / 100);
    lines.push({ category, yearlySpend: spend, ratePct, yearlyReward: reward });
    yearlySpend += spend;
    yearlyReward += reward;
  }
  const fee = card.annualInr ?? 0;
  const feeWaived = fee > 0 && card.waiverSpendInr !== null && yearlySpend >= card.waiverSpendInr;
  const yearlyFee = feeWaived ? 0 : round2(fee * (1 + GST_RATE));
  const visitsAvailable =
    card.loungeDomestic === null ? 0 : card.loungeDomestic < 0 ? Infinity : card.loungeDomestic;
  const loungeValue = round2(
    Math.min(opts.loungeVisitsUsed ?? 0, visitsAvailable) * Math.max(0, opts.loungeVisitValue ?? 0),
  );
  const net = round2(yearlyReward + loungeValue - yearlyFee);
  return {
    card,
    lines,
    yearlySpend,
    yearlyReward: round2(yearlyReward),
    yearlyFee,
    feeWaived,
    loungeValue,
    net,
    effectivePct: yearlySpend > 0 ? round2((net / yearlySpend) * 100) : 0,
  };
}

export interface RankFilters {
  readonly types?: readonly IndexCard['type'][];
  readonly maxAnnualFee?: number | null;
  readonly includeUnchecked?: boolean;
  readonly maxIncome?: number | null;
  readonly openOnly?: boolean;
}

export interface RankResult {
  readonly ranked: CardValue[];
  readonly considered: number;
  readonly noRewardData: number;
}

/** Rules engine for "best card for my spend": filter, value every card, sort by net yearly value. */
export function rankCards(
  cards: readonly IndexCard[],
  monthly: SpendProfile,
  filters: RankFilters = {},
  opts: ValueOptions = {},
): RankResult {
  let considered = 0;
  let noRewardData = 0;
  const ranked: CardValue[] = [];
  for (const card of cards) {
    if (filters.types && filters.types.length > 0 && !filters.types.includes(card.type)) continue;
    if (!filters.includeUnchecked && card.confidence === 'low') continue;
    if (filters.openOnly && (card.status === 'discontinued' || card.status === 'closed-to-new')) continue;
    if (filters.maxAnnualFee != null && (card.annualInr === null || card.annualInr > filters.maxAnnualFee))
      continue;
    if (filters.maxIncome != null && card.minIncomeInr !== null && card.minIncomeInr > filters.maxIncome)
      continue;
    considered += 1;
    const value = cardValue(card, monthly, opts);
    if (!value) {
      noRewardData += 1;
      continue;
    }
    ranked.push(value);
  }
  ranked.sort((a, b) => b.net - a.net || a.card.name.localeCompare(b.card.name, 'en'));
  return { ranked, considered, noRewardData };
}

/** Template "why" sentence for a ranked card. Built from the numbers only. */
export function whyText(v: CardValue): string {
  const top = [...v.lines].sort((a, b) => b.yearlyReward - a.yearlyReward)[0];
  const parts = [
    `${v.card.name} returns about ${inr(v.yearlyReward)} a year on ${inr(v.yearlySpend)} of spend`,
  ];
  if (top && top.yearlyReward > 0) {
    parts.push(`mostly from ${CATEGORY_LABEL[top.category].toLowerCase()} at ${pct(top.ratePct)}`);
  }
  let fee: string;
  if (v.feeWaived)
    fee = `the annual fee is waived because your yearly spend passes ${inr(v.card.waiverSpendInr)}`;
  else if (v.yearlyFee > 0) fee = `the annual fee with GST costs ${inr(v.yearlyFee)}`;
  else
    fee =
      v.card.annualInr === null
        ? 'the annual fee is not known, so it is counted as zero'
        : 'it has no annual fee';
  const lounge = v.loungeValue > 0 ? `, lounge visits add ${inr(v.loungeValue)}` : '';
  return `${parts.join(', ')}; ${fee}${lounge}. Net value: ${inr(v.net)} a year (${pct(v.effectivePct)} of spend).`;
}

// ---------- Reward value calculator ----------

export interface RewardValueInput {
  readonly spend: number;
  /** Reward units earned per `perSpend` rupees. */
  readonly units: number;
  readonly perSpend: number;
  /** Rupee value of one unit (point, mile, coin). */
  readonly valuePerUnit: number;
  readonly multiplier?: number;
}

export interface RewardValueResult {
  readonly unitsEarned: number;
  readonly valueInr: number;
  readonly returnPct: number;
}

export function rewardValue(i: RewardValueInput): RewardValueResult {
  if (!(i.perSpend > 0) || !(i.spend >= 0)) return { unitsEarned: 0, valueInr: 0, returnPct: 0 };
  const unitsEarned = round2(Math.floor(i.spend / i.perSpend) * i.units * (i.multiplier ?? 1));
  const valueInr = round2(unitsEarned * i.valuePerUnit);
  return { unitsEarned, valueInr, returnPct: i.spend > 0 ? round2((valueInr / i.spend) * 100) : 0 };
}

// ---------- Fee waiver tracker ----------

export interface WaiverInput {
  readonly annualFee: number;
  readonly waiverSpend: number;
  readonly spentSoFar: number;
  /** Whole months left in the card year (0 to 12). */
  readonly monthsLeft: number;
}

export interface WaiverResult {
  readonly remaining: number;
  readonly perMonthNeeded: number;
  readonly progressPct: number;
  readonly met: boolean;
  readonly feeWithGst: number;
}

export function feeWaiver(i: WaiverInput): WaiverResult {
  const remaining = Math.max(0, round2(i.waiverSpend - i.spentSoFar));
  const months = Math.max(0, Math.floor(i.monthsLeft));
  return {
    remaining,
    perMonthNeeded: remaining === 0 ? 0 : months > 0 ? round2(remaining / months) : remaining,
    progressPct: i.waiverSpend > 0 ? Math.min(100, round2((i.spentSoFar / i.waiverSpend) * 100)) : 100,
    met: remaining === 0,
    feeWithGst: round2(Math.max(0, i.annualFee) * (1 + GST_RATE)),
  };
}

// ---------- Forex markup cost ----------

export interface ForexResult {
  readonly baseInr: number;
  readonly markupInr: number;
  readonly gstInr: number;
  readonly totalInr: number;
  readonly extraPct: number;
}

/** Cost of a foreign spend: base amount, the markup, and 18% GST charged on the markup. */
export function forexCost(foreignAmount: number, rateInr: number, markupPct: number): ForexResult {
  const baseInr = round2(Math.max(0, foreignAmount) * Math.max(0, rateInr));
  const markupInr = round2((baseInr * Math.max(0, markupPct)) / 100);
  const gstInr = round2(markupInr * GST_RATE);
  const totalInr = round2(baseInr + markupInr + gstInr);
  return {
    baseInr,
    markupInr,
    gstInr,
    totalInr,
    extraPct: baseInr > 0 ? round2(((totalInr - baseInr) / baseInr) * 100) : 0,
  };
}

// ---------- Minimum due interest cost ----------

export interface InterestInput {
  readonly balance: number;
  /** Monthly finance charge, for example 3.75. */
  readonly monthlyRatePct: number;
  /** Minimum due as a percent of the balance, for example 5. */
  readonly minDuePct: number;
  /** Floor of the minimum due in rupees, for example 200. */
  readonly minDueFloor: number;
  /** Fixed payment each month instead of the minimum (0 = pay only the minimum). */
  readonly fixedPayment?: number;
}

export interface InterestResult {
  readonly months: number;
  readonly totalInterest: number;
  readonly totalGst: number;
  readonly totalPaid: number;
  /** True when payments never clear the balance within 50 years. */
  readonly neverEnds: boolean;
}

/** Month-by-month payoff: interest and GST on interest are added, then the payment is taken. */
export function payoff(i: InterestInput): InterestResult {
  let balance = Math.max(0, i.balance);
  let months = 0;
  let totalInterest = 0;
  let totalGst = 0;
  let totalPaid = 0;
  const rate = Math.max(0, i.monthlyRatePct) / 100;
  while (balance > 0.5 && months < 600) {
    const interest = balance * rate;
    const gst = interest * GST_RATE;
    balance += interest + gst;
    totalInterest += interest;
    totalGst += gst;
    const minimum = Math.max(i.minDueFloor, (balance * i.minDuePct) / 100);
    const payment = Math.min(balance, Math.max(minimum, i.fixedPayment ?? 0));
    if (payment <= interest + gst && months > 0 && payment < balance) {
      return {
        months: 600,
        totalInterest: round2(totalInterest),
        totalGst: round2(totalGst),
        totalPaid: round2(totalPaid),
        neverEnds: true,
      };
    }
    balance -= payment;
    totalPaid += payment;
    months += 1;
  }
  return {
    months,
    totalInterest: round2(totalInterest),
    totalGst: round2(totalGst),
    totalPaid: round2(totalPaid),
    neverEnds: months >= 600,
  };
}

// ---------- Lounge finder ----------

export interface LoungeFilters {
  readonly minDomestic: number;
  readonly minInternational: number;
  readonly railway: boolean;
  readonly maxAnnualFee: number | null;
  readonly includeUnchecked: boolean;
  readonly types: readonly IndexCard['type'][];
}

const visitScore = (v: number | null) => (v === null ? 0 : v < 0 ? 1000 : v);

export function loungeCards(cards: readonly IndexCard[], f: LoungeFilters): IndexCard[] {
  return cards
    .filter((c) => f.types.length === 0 || f.types.includes(c.type))
    .filter((c) => f.includeUnchecked || c.confidence !== 'low')
    .filter(
      (c) =>
        (c.loungeDomestic ?? 0) !== 0 || (c.loungeInternational ?? 0) !== 0 || (c.loungeRailway ?? 0) !== 0,
    )
    .filter((c) => visitScore(c.loungeDomestic) >= f.minDomestic)
    .filter((c) => visitScore(c.loungeInternational) >= f.minInternational)
    .filter((c) => !f.railway || (c.loungeRailway ?? 0) !== 0)
    .filter((c) => f.maxAnnualFee === null || (c.annualInr !== null && c.annualInr <= f.maxAnnualFee))
    .sort(
      (a, b) =>
        visitScore(b.loungeDomestic) +
          visitScore(b.loungeInternational) -
          (visitScore(a.loungeDomestic) + visitScore(a.loungeInternational)) ||
        (a.annualInr ?? Infinity) - (b.annualInr ?? Infinity) ||
        a.name.localeCompare(b.name, 'en'),
    );
}

// ---------- Compare ----------

export const MAX_COMPARE = 4;

export interface CompareRow {
  readonly label: string;
  readonly values: readonly (number | string | boolean | null)[];
  readonly better: 'higher' | 'lower' | null;
  readonly format: 'inr' | 'pct' | 'visits' | 'text';
}

/** Column indexes holding the best numeric value; empty when there is no clear best. */
export function bestColumns(row: CompareRow): number[] {
  if (!row.better) return [];
  const nums = row.values.map((v) =>
    typeof v === 'number' ? (row.format === 'visits' && v < 0 ? 1e9 : v) : null,
  );
  const known = nums.filter((n): n is number => n !== null);
  if (known.length < 2 || new Set(known).size < 2) return [];
  const target = row.better === 'higher' ? Math.max(...known) : Math.min(...known);
  return nums.flatMap((n, i) => (n === target ? [i] : []));
}

export function compareRows(cards: readonly IndexCard[]): CompareRow[] {
  const v = <T>(f: (c: IndexCard) => T) => cards.map(f);
  return [
    { label: 'Issuer', values: v((c) => c.issuerName), better: null, format: 'text' },
    { label: 'Card type', values: v((c) => c.type), better: null, format: 'text' },
    {
      label: 'Networks',
      values: v((c) => (c.networks.length ? c.networks.join(', ') : null)),
      better: null,
      format: 'text',
    },
    { label: 'Joining fee (before GST)', values: v((c) => c.joiningInr), better: 'lower', format: 'inr' },
    { label: 'Annual fee (before GST)', values: v((c) => c.annualInr), better: 'lower', format: 'inr' },
    {
      label: 'Annual fee waived on yearly spend of',
      values: v((c) => c.waiverSpendInr),
      better: 'lower',
      format: 'inr',
    },
    { label: 'Forex markup', values: v((c) => c.forexPct), better: 'lower', format: 'pct' },
    { label: 'Interest a month', values: v((c) => c.interestMonthlyPct), better: 'lower', format: 'pct' },
    { label: 'Base reward rate', values: v((c) => c.basePct), better: 'higher', format: 'pct' },
    ...SPEND_CATEGORIES.filter((cat) => cat !== 'other').map(
      (cat): CompareRow => ({
        label: `Reward on ${CATEGORY_LABEL[cat].toLowerCase()}`,
        values: v((c) => c.rates[cat] ?? null),
        better: 'higher',
        format: 'pct',
      }),
    ),
    { label: 'Reward type', values: v((c) => c.rewardCurrency), better: null, format: 'text' },
    {
      label: 'Domestic lounge visits',
      values: v((c) => c.loungeDomestic),
      better: 'higher',
      format: 'visits',
    },
    {
      label: 'International lounge visits',
      values: v((c) => c.loungeInternational),
      better: 'higher',
      format: 'visits',
    },
    { label: 'Railway lounge visits', values: v((c) => c.loungeRailway), better: 'higher', format: 'visits' },
    { label: 'Minimum income a year', values: v((c) => c.minIncomeInr), better: 'lower', format: 'inr' },
    { label: 'Data checked', values: v((c) => c.confidence !== 'low'), better: null, format: 'text' },
  ];
}

/** Observed numeric differences only; row counts do not determine an overall winner. */
export function compareSummary(cards: readonly IndexCard[]): string {
  if (cards.length < 2) return '';
  const notes: string[] = [];
  let comparableRows = 0;
  let hasUnknown = false;
  for (const row of compareRows(cards)) {
    if (!row.better) continue;
    let known = 0;
    for (const value of row.values) {
      if (typeof value === 'number') known += 1;
      else hasUnknown = true;
    }
    if (known < 2) continue;
    comparableRows += 1;
    const best = bestColumns(row);
    if (best.length === 0) continue;
    const names = best.map((i) => cards[i]?.name).join(' and ');
    const direction = row.better === 'lower' ? 'lowest' : 'highest';
    const label = row.label.charAt(0).toLowerCase() + row.label.slice(1);
    notes.push(
      `${names} ${best.length === 1 ? 'has' : 'share'} the ${direction} ${label} among cards with known values`,
    );
  }
  const summary = notes.length > 0
    ? `${notes.join('; ')}. These row-level differences do not identify an overall winner.`
    : comparableRows > 0
      ? 'No clear differences in the known comparable values.'
      : 'Not enough known comparable values to identify differences.';
  return hasUnknown ? `${summary} Unknown values do not establish equivalence.` : summary;
}
