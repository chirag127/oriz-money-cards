import cardSchemaJson from './research-schema.json' with { type: 'json' };
import type { DossierBenefit, DossierCitation, DossierClaim, DossierCoverage, DossierPermission, DossierSource, DossierValue, ResearchDossier } from './research-dossier.ts';

const known = <T>(value: T): DossierValue<T> => ({ value, reason: null });
const withheld = <T>(reason: string): DossierValue<T> => ({ value: null, reason });
const quotationReason = 'Quotation withheld: reproduction reuse and necessity have not been reviewed.';
const locatorReason = 'A safe factual locator has not been established.';
const dateReason = 'The effective date has not been established.';
const permissionReason = 'The public evidence does not retain a supported same-source link between this card, benefit and permission.';
const template = (path: string): string => path.replace(/\[[a-z0-9-]+\]/g, '[*]');

type CardSchemaNode = { properties?: Record<string, CardSchemaNode>; items?: CardSchemaNode };
const schemaPaths = new Set<string>();
function indexSchema(node: CardSchemaNode, path: string): void {
  if (path) schemaPaths.add(path);
  for (const [key, child] of Object.entries(node.properties ?? {})) indexSchema(child, path ? `${path}.${key}` : key);
  if (node.items) indexSchema(node.items, `${path}[*]`);
}
indexSchema(cardSchemaJson as CardSchemaNode, '');

// These are semantic fields, not a general permission to publish short source text.
const categoricalValues: Record<string, readonly string[]> = {
  'identity.card_type': ['credit', 'debit', 'prepaid', 'forex', 'charge'],
  'identity.network[*]': ['Visa', 'Mastercard', 'MasterCard', 'RuPay', 'American Express', 'Diners Club'],
  'rewards.reward_type': ['points', 'cashback', 'miles'],
  'rewards.unit_name': ['points', 'miles'],
  'rewards.earning_rules[*].rate_kind': ['total', 'base', 'incremental'],
  'rewards.cap_groups[*].unit': ['INR', 'points', 'visits', 'vouchers'],
  'rewards.cap_groups[*].period.kind': ['transaction', 'calendar_month', 'statement_cycle', 'calendar_quarter', 'calendar_year', 'membership_year', 'days_from_event'],
  'rewards.accelerated_rules[*].category': ['Apparel, lifestyle goods, department stores and jewellery'],
  'lounge_access.domestic_airport.period': ['month', 'quarter', 'year', 'calendar_quarter', 'calendar_year'],
  'lounge_access.domestic_airport.spend_condition_period': ['previous_calendar_quarter'],
  'lounge_access.international_airport.period': ['month', 'quarter', 'year', 'calendar_quarter', 'calendar_year'],
};

const blockedPath = (path: string): boolean => /(?:^|\.)(?:raw_terms|prerequisites|restrictions|notes|exclusions|description|conditions_text)(?:\[|\.|$)/i.test(path);
const compactName = (value: string): boolean => value.length <= 80 && /^[\p{L}\p{N}][\p{L}\p{N} &'()+./-]*$/u.test(value) &&
  !/\b(?:welcome|enjoy|discover|apply|click|unlock|exclusive|amazing|best|free|rewarding)\b/i.test(value);

// Undefined means exclude; JSON null is a legitimate structured fact.
function factual(value: unknown, path: string, cardName: string, benefits: readonly DossierBenefit[]): unknown {
  if (blockedPath(path)) return undefined;
  const normalized = template(path);
  if (!schemaPaths.has(normalized)) return undefined;
  if (normalized === 'identity.name') return typeof value === 'string' && value === cardName ? value : undefined;
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (normalized === 'benefits_catalog[*].benefit_name') {
      const match = path.match(/^benefits_catalog\[([a-z0-9-]+)\]\.benefit_name$/);
      return match && compactName(value) && benefits.some((benefit) => benefit.benefit_id === match[1] && benefit.name === value) ? value : undefined;
    }
    return categoricalValues[normalized]?.includes(value) ? value : undefined;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => factual(item, `${path}[*]`, cardName, benefits)).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
      const filtered = factual(child, `${path}.${key}`, cardName, benefits);
      return filtered === undefined ? [] : [[key, filtered] as const];
    });
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return undefined;
}

const zenUrl = 'https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/zen-signature-credit-card.html';
const zenKfsUrl = 'https://www.kotak.bank.in/content/dam/Kotak/files/key-fact-statement/key-fact-statement-kfs-zensignature.pdf';

type ReviewedFact = { suffix: string; path: string; value: number | string };
type ReviewedExcerpt = { inputPath: string; excerpt: string; purpose: string; locator: string; effectiveFrom?: string; facts: readonly ReviewedFact[] };
// Each rule requires the exact attributed source, reported input, and quotation. These
// transcriptions preserve the quantities and context necessary to compare card terms.
const reviewedZen: readonly ReviewedExcerpt[] = [
  { inputPath: 'rewards.earning_rules[*].conditions.raw_terms', excerpt: 'Earn 10 Zen Points for every ₹150 spent on Shopping (Apparels, Lifestyle goods, Departmental Stores & Jewellery)', purpose: 'Compare the shopping earning rate and its categories', locator: 'Zen points', facts: [
    { suffix: 'shopping-points', path: 'rewards.earning_rules[zen-shopping].earn_points', value: 10 },
    { suffix: 'shopping-spend', path: 'rewards.earning_rules[zen-shopping].earn_spend_unit_inr', value: 150 },
    { suffix: 'shopping-category', path: 'rewards.accelerated_rules[zen-shopping].category', value: 'Apparel, lifestyle goods, department stores and jewellery' },
  ] },
  { inputPath: 'rewards.earning_rules[*].conditions.raw_terms', excerpt: 'The reward points earned on all transactions will be capped at 6,500 points per billing cycle', purpose: 'Compare the billing-cycle rewards cap', locator: 'Zen points', facts: [
    { suffix: 'cap-amount', path: 'rewards.cap_groups[zen-cycle].amount', value: 6500 },
    { suffix: 'cap-unit', path: 'rewards.cap_groups[zen-cycle].unit', value: 'points' },
    { suffix: 'cap-period', path: 'rewards.cap_groups[zen-cycle].period.kind', value: 'statement_cycle' },
  ] },
  { inputPath: 'operational_and_friction.lounge_redemption_method', excerpt: 'Please note, w.e.f. 01st June 2025, customer needs to meet the quarterly spends of ₹75,000 or more to enjoy 2 Domestic Airport Lounge accesses in the next calendar quarter', purpose: 'Compare the domestic lounge spend gate and visit entitlement', locator: 'Domestic Lounge Access', effectiveFrom: '2025-06-01', facts: [
    { suffix: 'lounge-spend', path: 'lounge_access.domestic_airport.spend_condition_inr', value: 75000 },
    { suffix: 'lounge-spend-period', path: 'lounge_access.domestic_airport.spend_condition_period', value: 'previous_calendar_quarter' },
    { suffix: 'lounge-visits', path: 'lounge_access.domestic_airport.visits_count', value: 2 },
    { suffix: 'lounge-period', path: 'lounge_access.domestic_airport.period', value: 'calendar_quarter' },
  ] },
];

// The short KFS wording is selected to explain the retail-spend waiver condition;
// the selection is not a claim that reproduction is licensed or generally permitted.
function reviewedQuotation(claim: DossierClaim, source: DossierSource | undefined, cardName: string): boolean {
  return cardName === 'Kotak Zen Signature Credit Card' && source?.url === zenKfsUrl && claim.field_path.value === 'fees_and_charges.annual_fee_waiver_spend_inr' &&
    claim.reported_value_json.value === '150000' && claim.citation.quotation.value === '₹1.5 Lakh Retail Spends';
}

function citation(entry: DossierCitation, sources: ReadonlyMap<string, DossierSource>, keepQuotation = false, reviewedLocator?: string): DossierCitation {
  let locator = entry.locator;
  if (reviewedLocator) locator = known(reviewedLocator);
  else if (locator.value !== null) {
    // Only structural locators are passed through; strip prose following a page number.
    const page = locator.value.match(/^Page\s+(\d+)(?:\s*;.*)?$/i);
    if (page) locator = known(`Page ${page[1]}`);
    else if (!/^(?:section|paragraph|clause)\s+\d+(?:\.\d+)*$/i.test(locator.value) &&
      !(sources.get(entry.source_id)?.url === zenUrl && ['Section Zen points', 'Section Domestic Lounge Access'].includes(locator.value))) locator = withheld(locatorReason);
  }
  return { ...entry,
    quotation: keepQuotation && entry.quotation.value !== null ? entry.quotation : withheld(quotationReason),
    locator: locator.value === null ? withheld(locatorReason) : locator,
    effective_from: entry.effective_from.value === null ? withheld(dateReason) : entry.effective_from,
    effective_to: entry.effective_to.value === null ? withheld(dateReason) : entry.effective_to,
  };
}

function projectClaims(claims: readonly DossierClaim[], sources: ReadonlyMap<string, DossierSource>, cardName: string, benefits: readonly DossierBenefit[], usedIds: Set<string>): DossierClaim[] {
  const result: DossierClaim[] = [];
  for (const claim of claims) {
    const path = claim.field_path.value;
    const reported = claim.reported_value_json.value;
    if (path === null || reported === null) continue;
    let value: unknown;
    try { value = JSON.parse(reported); } catch { continue; }
    const source = sources.get(claim.citation.source_id);
    const rule = cardName === 'Kotak Zen Signature Credit Card' && source?.url === zenUrl && typeof value === 'string' && value === claim.citation.quotation.value
      ? reviewedZen.find((item) => item.inputPath === path && item.excerpt === value) : undefined;
    if (rule) {
      const reviewedCitation = citation(claim.citation, sources, false, `Section ${rule.locator}`);
      if (rule.effectiveFrom && reviewedCitation.effective_from.value === null) reviewedCitation.effective_from = known(rule.effectiveFrom);
      for (const fact of rule.facts) {
        const baseId = `${claim.id}-public-${fact.suffix}`;
        let id = baseId;
        for (let suffix = 2; usedIds.has(id); suffix++) id = `${baseId}-${suffix}`;
        usedIds.add(id);
        result.push({
          ...claim, id, domain: fact.path.split('.')[0] as DossierClaim['domain'],
          field_path: known(fact.path), reported_value_json: known(JSON.stringify(fact.value)),
          citation: reviewedCitation,
        });
      }
      continue;
    }
    const filtered = factual(value, path, cardName, benefits);
    if (filtered === undefined) continue;
    result.push({ ...claim, reported_value_json: known(JSON.stringify(filtered)), citation: citation(claim.citation, sources, reviewedQuotation(claim, source, cardName)) });
  }
  return result;
}

function applicable(entry: DossierCitation, sources: ReadonlyMap<string, DossierSource>): boolean {
  const source = sources.get(entry.source_id);
  return !!source && (entry.effective_from.value === null || entry.effective_from.value <= source.checked_at) &&
    (entry.effective_to.value === null || entry.effective_to.value >= source.checked_at);
}
function supported(entry: DossierCitation, sources: ReadonlyMap<string, DossierSource>): boolean {
  return entry.status === 'supported' && sources.get(entry.source_id)?.kind === 'official' && applicable(entry, sources) &&
    !!(entry.quotation.value?.trim() || entry.locator.value?.trim());
}
function projectPermission(permission: DossierPermission, benefit: DossierBenefit, name: 'transfer' | 'gifting' | 'resale', claims: readonly DossierClaim[], sources: ReadonlyMap<string, DossierSource>, cardName: string): DossierPermission {
  const citations = permission.citations.map((item) => citation(item, sources));
  if (permission.value === null) return { ...permission, citations };
  const hasClaim = (field: string, value: unknown, sourceId: string): boolean => claims.some((claim) => {
    if (claim.field_path.value !== field || claim.citation.source_id !== sourceId || !supported(claim.citation, sources) || claim.reported_value_json.value === null) return false;
    try { return JSON.parse(claim.reported_value_json.value) === value; } catch { return false; }
  });
  const field = `benefits_catalog[${benefit.benefit_id}].issuer_terms.${name === 'transfer' ? 'transfer_allowed' : name === 'gifting' ? 'gifting_allowed' : 'resale_allowed'}`;
  const linked = citations.some((entry) => supported(entry, sources) &&
    hasClaim('identity.name', cardName, entry.source_id) &&
    hasClaim(`benefits_catalog[${benefit.benefit_id}].benefit_name`, benefit.name, entry.source_id) &&
    hasClaim(field, permission.value === 'allowed', entry.source_id));
  if (!linked || citations.some((entry) => entry.status === 'conflicting' || entry.status === 'unverified')) {
    return { value: null, reason: permissionReason, citations };
  }
  return { ...permission, citations };
}

function projectCoverage(entry: DossierCoverage, claims: readonly DossierClaim[], sources: ReadonlyMap<string, DossierSource>): DossierCoverage {
  if (!['reviewed', 'partial', 'conflicting'].includes(entry.status)) return { ...entry, source_ids: [...entry.source_ids] };
  const statuses = entry.status === 'reviewed' ? ['supported'] : entry.status === 'conflicting' ? ['conflicting'] : ['supported', 'unverified', 'conflicting'];
  const ids = entry.source_ids.filter((id) => claims.some((claim) => {
    const field = claim.field_path.value;
    return entry.field_path.value !== null && field !== null && claim.domain === entry.domain &&
      template(field) === template(entry.field_path.value) && (entry.field_path.value.includes('[*]') || field === entry.field_path.value) &&
      claim.citation.source_id === id && statuses.includes(claim.citation.status) && applicable(claim.citation, sources);
  }));
  if (!ids.length) return { ...entry, status: 'not_reviewed', reason: known('No applicable field-specific evidence is retained in the public projection.'), source_ids: [] };
  if (ids.length !== entry.source_ids.length) return { ...entry, status: 'partial', reason: known('Some field-specific evidence is not retained in the public projection.'), source_ids: ids };
  return { ...entry, source_ids: ids };
}

/** Returns a conservative public projection without modifying the research dossier. */
export function toPublicResearchDossier(input: ResearchDossier, cardName: string): ResearchDossier {
  const sources = new Map(input.sources.map((source) => [source.id, source]));
  const usedIds = new Set([...input.official_facts, ...input.unofficial_reports].map((claim) => claim.id));
  const official_facts = projectClaims(input.official_facts, sources, cardName, input.benefits, usedIds);
  const unofficial_reports = projectClaims(input.unofficial_reports, sources, cardName, input.benefits, usedIds);
  const benefits = input.benefits.map((benefit) => ({ ...benefit,
    transfer: projectPermission(benefit.transfer, benefit, 'transfer', official_facts, sources, cardName),
    gifting: projectPermission(benefit.gifting, benefit, 'gifting', official_facts, sources, cardName),
    resale: projectPermission(benefit.resale, benefit, 'resale', official_facts, sources, cardName),
  }));
  const resaleByBenefit = new Map(benefits.map((benefit) => [benefit.benefit_id, benefit.resale.value]));
  const claims = [...official_facts, ...unofficial_reports];
  return { ...input,
    sources: input.sources.map((source) => ({ ...source })),
    official_facts, unofficial_reports, benefits,
    coverage: input.coverage.map((entry) => projectCoverage(entry, claims, sources)),
    market_observations: input.market_observations.map((observation) => ({ ...observation, citation: citation(observation.citation, sources) })),
    model_estimates: input.model_estimates.map((estimate) => {
      if (estimate.kind !== 'resale_executable' || resaleByBenefit.get(estimate.benefit_id) === 'allowed' ||
        ![estimate.minimum.value, estimate.base.value, estimate.maximum.value].some((amount) => amount !== null && amount > 0)) return { ...estimate };
      const reason = 'Executable resale value is unknown without retained evidence of resale permission.';
      return { ...estimate, minimum: withheld(reason), base: withheld(reason), maximum: withheld(reason) };
    }),
    public_employer_offers: input.public_employer_offers.map((offer) => ({ ...offer, citation: citation(offer.citation, sources) })),
    assets: input.assets.map((asset) => ({ ...asset, citation: citation(asset.citation, sources) })),
  };
}
