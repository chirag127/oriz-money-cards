import { BadgePercent, Gift, type LucideIcon } from 'lucide-react';
import type { CardRecordV2 } from '@/lib/cards/research';
import { hasRecordedValue, RecordedFields } from './ResearchDetails';

function HighlightHeading({ icon: Icon, kind, name }: { readonly icon: LucideIcon; readonly kind: string; readonly name: string }) {
  return <><p className="cards-highlight-kind"><Icon size={17} strokeWidth={1.8} aria-hidden="true" focusable="false" />{kind}</p><h3>{name}</h3></>;
}

/** These are recorded benefits and conditions, never promises inferred from card categories. */
export function CardHighlights({ detail }: { readonly detail: CardRecordV2 }) {
  const benefits = detail.benefits_catalog.filter((benefit) =>
    hasRecordedValue(benefit.benefit_name) || hasRecordedValue(benefit.quantity_per_year) ||
    hasRecordedValue(benefit.pricing.benefit_cost_inr) || hasRecordedValue(benefit.pricing.spend_required_to_unlock_inr) ||
    hasRecordedValue(benefit.pricing.valuation_assumption) ||
    Object.entries(benefit.issuer_terms ?? {}).some(([key, value]) => key !== 'evidence_ids' && hasRecordedValue(value))
  );
  const rules = detail.rewards.accelerated_rules.filter((rule) =>
    Object.entries(rule).some(([key, value]) => key !== 'category' && hasRecordedValue(value))
  );
  const renewal = detail.fees_and_charges.renewal_benefit_description;
  const renewalValue = detail.fees_and_charges.renewal_benefit_value_inr;
  const baseEarn = detail.rewards.base_earn_raw;
  const hasHighlights = benefits.length > 0 || rules.length > 0 || hasRecordedValue(renewal) || hasRecordedValue(renewalValue) || hasRecordedValue(baseEarn);
  if (!hasHighlights) return null;

  return <section aria-labelledby="benefit-highlights-heading">
    <h2 id="benefit-highlights-heading" className="text-xl font-semibold">Recorded benefit highlights</h2>
    <p className="mt-2 text-sm text-muted-foreground">Names and conditions from this research record. Availability, usage and value may be conditional.</p>
    <ul className="cards-highlight-grid">
      {benefits.map((benefit, index) => <li key={`${benefit.benefit_id ?? 'benefit'}-${index}`} className="cards-highlight cards-tone-violet">
        <HighlightHeading icon={Gift} kind={hasRecordedValue(benefit.category) ? `Benefit · ${benefit.category}` : 'Benefit'} name={hasRecordedValue(benefit.benefit_name) ? benefit.benefit_name! : 'Recorded benefit'} />
        <RecordedFields fields={{
          quantity_per_year: benefit.quantity_per_year,
          unit: hasRecordedValue(benefit.quantity_per_year) || hasRecordedValue(benefit.issuer_terms?.entitlement_quantity) ? benefit.unit : null,
          benefit_cost_inr: benefit.pricing.benefit_cost_inr,
          cost_basis: hasRecordedValue(benefit.pricing.benefit_cost_inr) ? benefit.pricing.cost_basis : null,
          spend_required_to_unlock_inr: benefit.pricing.spend_required_to_unlock_inr,
          applicability: benefit.applicability,
          effective_from: benefit.effective_from,
          issuer_terms: benefit.issuer_terms,
          valuation_assumption: benefit.pricing.valuation_assumption,
        }} />
      </li>)}
      {rules.map((rule, index) => {
        const { category, ...conditions } = rule;
        return <li key={`reward-${index}`} className="cards-highlight cards-tone-emerald">
          <HighlightHeading icon={BadgePercent} kind="Reward rule" name={hasRecordedValue(category) ? category! : 'Recorded reward rule'} />
          <RecordedFields fields={conditions} />
        </li>;
      })}
      {hasRecordedValue(baseEarn) && <li className="cards-highlight cards-tone-blue"><HighlightHeading icon={Gift} kind="Base rewards" name={hasRecordedValue(detail.rewards.unit_name) ? detail.rewards.unit_name! : 'Recorded earn rule'} /><p>{baseEarn}</p></li>}
      {(hasRecordedValue(renewal) || hasRecordedValue(renewalValue)) && <li className="cards-highlight cards-tone-emerald"><HighlightHeading icon={Gift} kind="Renewal benefit" name="Recorded renewal terms" />{hasRecordedValue(renewal) && <p>{renewal}</p>}<RecordedFields fields={{ renewal_benefit_value_inr: renewalValue }} /></li>}
    </ul>
  </section>;
}
