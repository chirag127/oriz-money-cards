import { BadgePercent, Gift, type LucideIcon } from 'lucide-react';
import { inr, NOT_KNOWN, num, pct } from '@/lib/cards/format';
import type { CardRecordV2 } from '@/lib/cards/research';

function HighlightHeading({ icon: Icon, kind, name }: { readonly icon: LucideIcon; readonly kind: string; readonly name: string }) {
  return <><p className="cards-highlight-kind"><Icon size={17} strokeWidth={1.8} aria-hidden="true" focusable="false" />{kind}</p><h3>{name}</h3></>;
}

/** These are recorded benefits and conditions, never promises inferred from card categories. */
export function CardHighlights({ detail }: { readonly detail: CardRecordV2 }) {
  const benefits = detail.benefits_catalog;
  const rules = detail.rewards.accelerated_rules;
  const renewal = detail.fees_and_charges.renewal_benefit_description;
  const baseEarn = detail.rewards.base_earn_raw;
  const hasHighlights = benefits.length > 0 || rules.length > 0 || renewal !== null || baseEarn !== null;
  return <section aria-labelledby="benefit-highlights-heading">
    <h2 id="benefit-highlights-heading" className="text-xl font-semibold">Recorded benefit highlights</h2>
    <p className="mt-2 text-sm text-muted-foreground">Names and conditions from this research record. Availability, usage and value may be conditional; a missing entry does not mean no benefit.</p>
    {!hasHighlights && <p className="cards-note mt-3">No named benefit highlights are recorded yet. Review the full sections below for individual fields and evidence.</p>}
    {hasHighlights && <ul className="cards-highlight-grid">
      {benefits.map((benefit, index) => <li key={`${benefit.benefit_id ?? 'benefit'}-${index}`} className="cards-highlight cards-tone-violet">
        <HighlightHeading icon={Gift} kind={benefit.category ? `Benefit · ${benefit.category}` : 'Benefit · category not known'} name={benefit.benefit_name ?? 'Benefit name not recorded'} />
        <dl>
          <div><dt>Quantity / year</dt><dd>{num(benefit.quantity_per_year)}{benefit.unit ? ` ${benefit.unit}` : ''}</dd></div>
          <div><dt>Direct cost</dt><dd>{inr(benefit.pricing.benefit_cost_inr)}</dd></div>
          <div><dt>Spend to unlock</dt><dd>{inr(benefit.pricing.spend_required_to_unlock_inr)}</dd></div>
        </dl>
        {benefit.effective_from !== null && <p>Effective from: {benefit.effective_from}</p>}
        <p><strong>Condition / valuation assumption: </strong>{benefit.pricing.valuation_assumption ?? NOT_KNOWN}</p>
      </li>)}
      {rules.map((rule, index) => <li key={`reward-${index}`} className="cards-highlight cards-tone-emerald">
        <HighlightHeading icon={BadgePercent} kind="Reward rule" name={rule.category ?? 'Reward category not recorded'} />
        <p>{rule.earn_rate_raw ?? `Reward rate: ${pct(rule.reward_pct)}`}</p>
        {rule.earn_rate_raw !== null && <p>Effective reward rate: {pct(rule.reward_pct)}</p>}
        <dl>
          <div><dt>Minimum spend</dt><dd>{inr(rule.spend_min_inr)}</dd></div>
          <div><dt>Maximum spend</dt><dd>{inr(rule.spend_max_inr)}</dd></div>
          <div><dt>Monthly cap</dt><dd>{inr(rule.monthly_cap_inr)}</dd></div>
        </dl>
        <p><strong>Period: </strong>{rule.period ?? NOT_KNOWN}</p>
        <p><strong>Conditions: </strong>{rule.conditions ?? NOT_KNOWN}</p>
      </li>)}
      {baseEarn !== null && <li className="cards-highlight cards-tone-blue"><HighlightHeading icon={Gift} kind="Base rewards" name={detail.rewards.unit_name ?? 'Recorded earn rule'} /><p>{baseEarn}</p></li>}
      {renewal !== null && <li className="cards-highlight cards-tone-emerald"><HighlightHeading icon={Gift} kind="Renewal benefit" name="Recorded renewal terms" /><p>{renewal}</p><p>Recorded value: {inr(detail.fees_and_charges.renewal_benefit_value_inr)}</p></li>}
    </ul>}
  </section>;
}
