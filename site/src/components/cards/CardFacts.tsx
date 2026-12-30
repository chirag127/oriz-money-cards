import { Armchair, BadgePercent, Banknote, CircleCheck, Gift, Globe, Percent, Plane, Smartphone, TrainFront, Wallet, type LucideIcon } from 'lucide-react';
import { inr, NOT_KNOWN, pct, visits } from '@/lib/cards/format';
import type { CardRecordV2 } from '@/lib/cards/research';
import type { CardDoc, IndexCard } from '@/lib/cards/types';

const FACT_KINDS = {
  joining: { label: 'Joining fee', icon: Wallet, tone: 'blue' },
  annual: { label: 'Annual fee', icon: Banknote, tone: 'blue' },
  waiver: { label: 'Fee waiver spend', icon: BadgePercent, tone: 'emerald' },
  reward: { label: 'Base reward', icon: Gift, tone: 'violet' },
  forex: { label: 'Forex markup', icon: Globe, tone: 'blue' },
  domestic: { label: 'Domestic lounge', icon: Armchair, tone: 'violet' },
  international: { label: 'International lounge', icon: Plane, tone: 'violet' },
  upi: { label: 'UPI enabled', icon: Smartphone, tone: 'emerald' },
  lifetime: { label: 'Lifetime free', icon: CircleCheck, tone: 'emerald' },
  income: { label: 'Minimum annual income', icon: Banknote, tone: 'blue' },
  railway: { label: 'Railway lounge', icon: TrainFront, tone: 'violet' },
  interest: { label: 'Monthly interest', icon: Percent, tone: 'blue' },
} as const satisfies Record<string, { label: string; icon: LucideIcon; tone: string }>;

export interface CardFact {
  readonly kind: keyof typeof FACT_KINDS;
  readonly value: string;
  readonly note?: string;
}

export function factBoolean(value: boolean | null | undefined): string {
  return value === true ? 'Yes' : value === false ? 'No' : NOT_KNOWN;
}

type LoungeFactInput = Pick<CardRecordV2['lounge_access']['domestic_airport'], 'enabled' | 'visits_count' | 'period' | 'spend_condition_inr' | 'spend_condition_period'> & { readonly visits_unlimited?: boolean | null };

function loungeFact(kind: 'domestic' | 'international' | 'railway', lounge: LoungeFactInput): CardFact {
  const unlimited = lounge.visits_unlimited === true;
  const value = lounge.enabled === false ? 'Not available'
    : unlimited ? `Unlimited${lounge.period ? ` / ${lounge.period}` : ''}`
      : lounge.visits_count !== null ? `${lounge.visits_count} visits${lounge.period ? ` / ${lounge.period}` : ' · period not known'}`
        : lounge.enabled === true ? 'Available · visits not known' : NOT_KNOWN;
  const condition = lounge.spend_condition_inr !== null
    ? `Spend ${inr(lounge.spend_condition_inr)}${lounge.spend_condition_period ? ` / ${lounge.spend_condition_period}` : ' · period not known'}`
    : lounge.spend_condition_period ? `Spend period: ${lounge.spend_condition_period}; amount not known` : undefined;
  return { kind, value, note: lounge.enabled === false ? undefined : condition };
}

function rewardFact(rate: number | null, raw: string | null | undefined, currency: string | null | undefined): CardFact {
  const formatted = pct(rate);
  const note = currency?.trim();
  return {
    kind: 'reward',
    value: formatted !== NOT_KNOWN ? formatted : raw?.trim() || NOT_KNOWN,
    note: formatted !== NOT_KNOWN && note && note.toLowerCase() !== 'none' ? note : undefined,
  };
}

/** Detail fields take precedence even when null; never backfill a current unknown. */
export function documentFacts(card: CardDoc, expanded = false): CardFact[] {
  const detail = card.detail;
  const rewardPct = detail ? detail.rewards.base_reward_pct : card.rewards.basePct;
  const rewardRaw = detail ? detail.rewards.base_earn_raw : card.rewards.baseText;
  const facts: CardFact[] = [
    { kind: 'annual', value: inr(detail ? detail.fees_and_charges.annual_fee_inr : card.fees.annualInr) },
    rewardFact(rewardPct, rewardRaw, detail ? detail.rewards.unit_name : card.rewards.currency),
    { kind: 'forex', value: pct(detail ? detail.fees_and_charges.forex_markup_pct : card.fees.forexPct) },
    detail ? loungeFact('domestic', detail.lounge_access.domestic_airport) : { kind: 'domestic', value: visits(card.lounge.domestic) },
    { kind: 'joining', value: inr(detail ? detail.fees_and_charges.joining_fee_inr : card.fees.joiningInr) },
    { kind: 'waiver', value: inr(detail ? detail.fees_and_charges.annual_fee_waiver_spend_inr : card.fees.waiverSpendInr), note: detail ? detail.fees_and_charges.annual_fee_waiver_period ?? undefined : card.fees.waiverText ?? undefined },
    detail ? loungeFact('international', detail.lounge_access.international_airport) : { kind: 'international', value: visits(card.lounge.international) },
    { kind: 'upi', value: factBoolean(detail ? detail.identity.is_upi_enabled : card.features.upi) },
  ];
  if (expanded) {
    facts.push({ kind: 'lifetime', value: factBoolean(detail ? detail.identity.is_ltf : null) });
    facts.push(
      { kind: 'income', value: inr(detail ? detail.eligibility_and_application.min_income_salaried_annual_inr : card.eligibility.minIncomeInr), note: detail ? 'Salaried · annual' : undefined },
    );
    facts.push(detail ? loungeFact('railway', detail.lounge_access.railway) : { kind: 'railway', value: visits(card.lounge.railway) });
    facts.push(
      { kind: 'interest', value: pct(detail ? detail.fees_and_charges.interest_rate_monthly_pct : card.interest.monthlyPct) },
    );
  }
  return facts.filter((fact) => fact.value !== NOT_KNOWN);
}

/** Uses only the already-loaded slim index; no detail requests for listing rows. */
export function indexFacts(card: IndexCard): CardFact[] {
  const facts: CardFact[] = [
    { kind: 'annual', value: inr(card.annualInr) },
    rewardFact(card.basePct, card.rewardText, card.rewardCurrency),
    { kind: 'forex', value: pct(card.forexPct) },
    card.loungeDetails?.domestic ? loungeFact('domestic', card.loungeDetails.domestic) : { kind: 'domestic', value: visits(card.loungeDomestic) },
    { kind: 'joining', value: inr(card.joiningInr) },
    { kind: 'waiver', value: inr(card.waiverSpendInr) },
    card.loungeDetails?.international ? loungeFact('international', card.loungeDetails.international) : { kind: 'international', value: visits(card.loungeInternational) },
    { kind: 'upi', value: factBoolean(card.upi) },
    { kind: 'lifetime', value: factBoolean(card.isLtf) },
  ];
  facts.push({ kind: 'income', value: inr(card.minIncomeInr) });
  facts.push(card.loungeDetails?.railway ? loungeFact('railway', card.loungeDetails.railway) : { kind: 'railway', value: visits(card.loungeRailway) });
  facts.push({ kind: 'interest', value: pct(card.interestMonthlyPct) });
  return facts.filter((fact) => fact.value !== NOT_KNOWN);
}

/** Icons identify the field, not a claim that the benefit is available. */
export function CardFacts({ facts, className = '' }: { readonly facts: readonly CardFact[]; readonly className?: string }) {
  return <dl className={`cards-fact-grid ${className}`}>
    {facts.map(({ kind, value, note }) => {
      const { label, icon: Icon, tone } = FACT_KINDS[kind];
      return <div key={kind} className={`cards-fact cards-tone-${tone}`}>
        <dt title={label}><Icon size={16} strokeWidth={1.8} aria-hidden="true" focusable="false" /><span>{label}</span></dt>
        <dd>{value}{note && <small>{note}</small>}</dd>
      </div>;
    })}
  </dl>;
}
