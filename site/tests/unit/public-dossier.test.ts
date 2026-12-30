import { describe, expect, it } from 'vitest';
import { toPublicResearchDossier } from '../../src/lib/cards/public-dossier.ts';
import {
  createDossierCoverage, validateResearchDossier,
  type DossierCitation, type DossierClaim, type DossierDomain, type DossierValue, type ResearchDossier,
} from '../../src/lib/cards/research-dossier.ts';

const known = <T>(value: T): DossierValue<T> => ({ value, reason: null });
const unknown = <T>(reason = 'Not established.'): DossierValue<T> => ({ value: null, reason });

function citation(source_id = 'official', locator: string | null = 'Section 2'): DossierCitation {
  return { source_id, quotation: known('Source prose which has not been reviewed.'),
    locator: locator === null ? unknown() : known(locator), effective_from: unknown(), effective_to: unknown(), status: 'supported' };
}

function claim(id: string, path: string | null, value: unknown, source = 'official', locator: string | null = 'Section 2'): DossierClaim {
  return { id, domain: (path?.split(/[.[]/, 1)[0] ?? 'audit_and_evidence') as DossierDomain,
    field_path: path === null ? unknown() : known(path), reported_value_json: known(JSON.stringify(value)), citation: citation(source, locator) };
}

function dossier(cardId = 'sample-card'): ResearchDossier {
  return {
    schema_version: '1.0.0', cardId, personal_eligibility: { value: null, reason: 'Personal circumstances are not evaluated.' },
    sources: [
      { id: 'official', kind: 'official', url: 'https://bank.example/terms', title: 'Card terms', checked_at: '2026-12-30' },
      { id: 'other', kind: 'official', url: 'https://bank.example/other', title: 'Other terms', checked_at: '2026-12-30' },
      { id: 'community', kind: 'unofficial', url: 'https://forum.example/card', title: 'Community report', checked_at: '2026-12-30' },
      { id: 'market', kind: 'market', url: 'https://market.example/listing', title: 'Listing', checked_at: '2026-12-30' },
    ],
    coverage: createDossierCoverage(),
    official_facts: [claim('fee', 'fees_and_charges.annual_fee_inr', 100)],
    unofficial_reports: [claim('report', 'fees_and_charges.annual_fee_inr', 200, 'community')],
    benefits: [{ benefit_id: 'voucher', name: 'Voucher',
      transfer: { value: null, reason: 'Not disclosed.', citations: [] },
      gifting: { value: null, reason: 'Not disclosed.', citations: [] },
      resale: { value: null, reason: 'Not disclosed.', citations: [] } }],
    market_observations: [{ id: 'listing', benefit_id: 'voucher', kind: 'asking_price', observed_on: '2026-12-29',
      amount: known(500), currency: known('INR'), unit: 'voucher', conditions: unknown(), citation: citation('market') }],
    model_estimates: [{ id: 'retail', benefit_id: 'voucher', kind: 'retail_full_price', status: 'hypothesis',
      minimum: known(1000), base: known(1000), maximum: known(1000), currency: known('INR'), unit: 'voucher',
      as_of: known('2026-12-30'), rationale: 'Illustrative retail estimate.', source_ids: ['official'], observation_ids: [] }],
    public_employer_offers: [{ id: 'offer', employer: 'Example', description: 'Public offer', conditions: ['Approval required'],
      starts_on: known('2026-01-01'), ends_on: unknown(), citation: citation() }],
    assets: [{ id: 'logo', kind: 'bank_logo', asset_url: 'https://bank.example/logo.svg', license: unknown(),
      reuse_status: 'unknown', attribution: unknown(), citation: citation() }],
  };
}

/** Minimal synthetic inputs for the reviewed source-bound projection rules, not a research snapshot. */
function zenDossier(): ResearchDossier {
  const productClaim = (id: string, path: string, quotation: string): DossierClaim => ({
    ...claim(id, path, quotation, 'kotak-source-1'),
    citation: { ...citation('kotak-source-1'), quotation: known(quotation) },
  });
  const kfsClaim = (id: string, path: string, amount: number, quotation = 'Synthetic KFS evidence'): DossierClaim => ({
    ...claim(id, path, amount, 'kotak-kfs-2'),
    citation: { ...citation('kotak-kfs-2', 'Page 1; Synthetic fee table'), quotation: known(quotation) },
  });
  const coverage = createDossierCoverage();
  const identity = coverage.find((entry) => entry.field_path.value === 'identity.name')!;
  identity.status = 'reviewed';
  identity.source_ids = ['kotak-source-1'];
  identity.reason = known('Synthetic pre-projection identity mapping.');
  return {
    schema_version: '1.0.0', cardId: 'kotak-zen-signature-credit-card',
    personal_eligibility: { value: null, reason: 'Synthetic fixture; no eligibility assessment.' },
    sources: [
      { id: 'kotak-source-1', kind: 'official', title: 'Synthetic product-rule fixture', checked_at: '2026-12-30',
        url: 'https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/zen-signature-credit-card.html' },
      { id: 'kotak-kfs-2', kind: 'official', title: 'Synthetic KFS-rule fixture', checked_at: '2026-12-30',
        url: 'https://www.kotak.bank.in/content/dam/Kotak/files/key-fact-statement/key-fact-statement-kfs-zensignature.pdf' },
    ],
    coverage,
    official_facts: [
      productClaim('kotak-claim-1', 'identity.name', 'Welcome to a new way of living!'),
      productClaim('kotak-claim-12', 'rewards.earning_rules[*].conditions.raw_terms',
        'Earn 10 Zen Points for every ₹150 spent on Shopping (Apparels, Lifestyle goods, Departmental Stores & Jewellery)'),
      productClaim('kotak-claim-14', 'rewards.earning_rules[*].conditions.raw_terms',
        'The reward points earned on all transactions will be capped at 6,500 points per billing cycle'),
      productClaim('kotak-claim-27', 'operational_and_friction.lounge_redemption_method',
        'Please note, w.e.f. 01st June 2025, customer needs to meet the quarterly spends of ₹75,000 or more to enjoy 2 Domestic Airport Lounge accesses in the next calendar quarter'),
      kfsClaim('kotak-kfs-detail-83', 'fees_and_charges.joining_fee_inr', 1500),
      kfsClaim('kotak-kfs-detail-84', 'fees_and_charges.annual_fee_inr', 1500),
      kfsClaim('kotak-kfs-detail-85', 'fees_and_charges.annual_fee_waiver_spend_inr', 150000, '₹1.5 Lakh Retail Spends'),
      kfsClaim('kotak-kfs-detail-86', 'fees_and_charges.interest_rate_monthly_pct', 3.75),
      kfsClaim('kotak-kfs-detail-87', 'fees_and_charges.interest_rate_apr_pct', 45),
    ],
    unofficial_reports: [], benefits: [], market_observations: [], model_estimates: [],
    public_employer_offers: [], assets: [],
  };
}

function addResaleEvidence(value: ResearchDossier): void {
  value.official_facts.push(
    claim('card-name', 'identity.name', 'Sample Card'),
    claim('benefit-name', 'benefits_catalog[voucher].benefit_name', 'Voucher'),
    claim('resale-permission', 'benefits_catalog[voucher].issuer_terms.resale_allowed', true),
  );
  value.benefits[0]!.resale = { value: 'allowed', reason: null, citations: [citation()] };
  value.model_estimates.push({ id: 'executable', benefit_id: 'voucher', kind: 'resale_executable', status: 'hypothesis',
    minimum: known(300), base: known(300), maximum: known(500), currency: known('INR'), unit: 'voucher',
    as_of: known('2026-12-30'), rationale: 'Illustrative estimate.', source_ids: ['official'], observation_ids: [] });
}

describe('public dossier projection', () => {
  it('is pure, idempotent and preserves factual evidence and independent collections', () => {
    const input = dossier();
    input.official_facts.push(
      claim('boolean', 'identity.is_contactless', true),
      claim('null', 'fees_and_charges.joining_fee_inr', null),
      claim('category', 'identity.card_type', 'credit'),
      claim('name', 'identity.name', 'Sample Card'),
    );
    const before = structuredClone(input);
    const output = toPublicResearchDossier(input, 'Sample Card');
    expect(input).toEqual(before);
    expect(toPublicResearchDossier(output, 'Sample Card')).toEqual(output);
    expect(output.sources).toEqual(input.sources);
    expect(output.official_facts.map((entry) => entry.reported_value_json.value)).toEqual(['100', 'true', 'null', '"credit"', '"Sample Card"']);
    expect(output.unofficial_reports[0]!.citation.source_id).toBe('community');
    expect(output.official_facts[0]!.citation.quotation.value).toBeNull();
    expect(output.official_facts[0]!.citation.quotation.reason).toMatch(/reuse and necessity have not been reviewed/i);
    expect(output.official_facts[0]!.citation.locator.value).toBe('Section 2');
    expect(output.market_observations[0]!.amount.value).toBe(500);
    expect(output.model_estimates[0]!.base.value).toBe(1000);
    expect(output.public_employer_offers[0]!.citation.quotation.value).toBeNull();
    expect(output.assets[0]!.reuse_status).toBe('unknown');
    expect(validateResearchDossier(output, 'Sample Card')).toEqual([]);
  });

  it('filters unmapped excerpts, wrong names and prose recursively for unrelated cards', () => {
    for (const id of ['sample-card', 'another-bank-card']) {
      const input = dossier(id);
      input.official_facts.push(
        claim('wrong-name', 'identity.name', 'Welcome to a new way of living!'),
        claim('numeric-name', 'identity.name', 123),
        claim('unmapped', null, 'Apply now'),
        claim('raw', 'rewards.earning_rules[shopping].conditions.raw_terms', ['Earn more', 'Click here', 100]),
        claim('prerequisites', 'benefits_catalog[voucher].issuer_terms.prerequisites', ['Spend more', 'Enjoy exclusive rewards', 250]),
        claim('notes', 'audit_and_evidence.notes', ['Bank navigation', 5]),
        claim('nested', 'rewards.earning_rules[shopping]', {
          earn_points: 10, conditions: { raw_terms: ['Get rewards now'], prerequisites: ['Exclusive deal'], min_transaction_inr: 150,
            'Nested source slogan': false },
          description: 'Apply for a great card', rate_kind: 'base', evidence_ids: ['marketing text'],
          'Welcome to a new way of living!': 150, 'Another slogan': null,
        }),
        claim('rule-array', 'rewards.earning_rules', [{ earn_points: 5, earn_spend_unit_inr: 150,
          conditions: { min_transaction_inr: 100, requires_issuer_mid_tid_match: false, 'Array slogan': 999 },
          rate_kind: 'base', 'Array promotion': true }]),
        claim('unknown-field', 'rewards.earning_rules[shopping].advertising', 300),
        claim('marketing-category', 'identity.card_type', 'Enjoy great credit'),
        claim('unknown-locator', 'fees_and_charges.joining_fee_inr', 250, 'official', 'Welcome to a new way of living! — text/list/table row'),
      );
      const output = toPublicResearchDossier(input, 'Sample Card');
      expect(output.official_facts.map((entry) => entry.id)).toEqual(['fee', 'nested', 'rule-array', 'unknown-locator']);
      expect(JSON.parse(output.official_facts.find((entry) => entry.id === 'nested')!.reported_value_json.value!)).toEqual({
        earn_points: 10, conditions: { min_transaction_inr: 150 }, rate_kind: 'base',
      });
      expect(JSON.parse(output.official_facts.find((entry) => entry.id === 'rule-array')!.reported_value_json.value!)).toEqual([
        { earn_points: 5, earn_spend_unit_inr: 150, conditions: { min_transaction_inr: 100, requires_issuer_mid_tid_match: false }, rate_kind: 'base' },
      ]);
      expect(output.official_facts.find((entry) => entry.id === 'unknown-locator')!.citation.locator.value).toBeNull();
      expect(JSON.stringify(output)).not.toMatch(/Welcome to a new way of living|Earn more|Apply now|Exclusive deal|marketing text|Nested source slogan|Another slogan|Array slogan|Array promotion/);
      expect(toPublicResearchDossier(output, 'Sample Card')).toEqual(output);
      expect(validateResearchDossier(output, 'Sample Card')).toEqual([]);
    }
  });

  it('replaces unknown citation reasons with editorial explanations in every citation collection', () => {
    const input = dossier();
    addResaleEvidence(input);
    const entries = [input.official_facts[0]!.citation, input.unofficial_reports[0]!.citation,
      input.benefits[0]!.resale.citations[0]!, input.market_observations[0]!.citation,
      input.public_employer_offers[0]!.citation, input.assets[0]!.citation];
    for (const entry of entries) {
      entry.quotation = unknown('Quoted slogan leaking in the reason');
      entry.locator = unknown('Page slogan leaking in the reason');
      entry.effective_from = unknown('Date slogan leaking in the reason');
      entry.effective_to = unknown('End slogan leaking in the reason');
    }
    const before = structuredClone(input);
    const output = toPublicResearchDossier(input, 'Sample Card');
    const projectedEntries = [output.official_facts[0]!.citation, output.unofficial_reports[0]!.citation,
      output.benefits[0]!.resale.citations[0]!, output.market_observations[0]!.citation,
      output.public_employer_offers[0]!.citation, output.assets[0]!.citation];
    for (const entry of projectedEntries) {
      expect(entry.quotation.value).toBeNull();
      expect(entry.quotation.reason).toMatch(/reuse and necessity have not been reviewed/i);
      expect(entry.locator.value).toBeNull();
      expect(entry.locator.reason).toMatch(/safe factual locator/i);
      expect(entry.effective_from).toEqual({ value: null, reason: 'The effective date has not been established.' });
      expect(entry.effective_to).toEqual({ value: null, reason: 'The effective date has not been established.' });
    }
    expect(JSON.stringify(output)).not.toContain('slogan leaking in the reason');
    expect(output.benefits[0]!.resale.value).toBeNull();
    expect(input).toEqual(before);
    expect(toPublicResearchDossier(output, 'Sample Card')).toEqual(output);
    expect(validateResearchDossier(output, 'Sample Card')).toEqual([]);
  });

  it('keeps a validated same-source permission chain, but downgrades it and executable prices when evidence is withheld', () => {
    const input = dossier();
    addResaleEvidence(input);
    expect(validateResearchDossier(input, 'Sample Card')).toEqual([]);
    const kept = toPublicResearchDossier(input, 'Sample Card');
    expect(kept.benefits[0]!.resale.value).toBe('allowed');
    expect(kept.model_estimates.find((entry) => entry.id === 'executable')!.base.value).toBe(300);
    expect(validateResearchDossier(kept, 'Sample Card')).toEqual([]);

    // A quotation alone cannot remain the public locator without a reuse review.
    input.official_facts.find((entry) => entry.id === 'card-name')!.citation.locator = unknown();
    const withheld = toPublicResearchDossier(input, 'Sample Card');
    expect(withheld.benefits[0]!.resale.value).toBeNull();
    expect(withheld.benefits[0]!.resale.reason).toMatch(/same-source/);
    const executable = withheld.model_estimates.find((entry) => entry.id === 'executable')!;
    expect([executable.minimum.value, executable.base.value, executable.maximum.value]).toEqual([null, null, null]);
    expect(executable.base.reason).toMatch(/permission/);
    expect(withheld.model_estimates.find((entry) => entry.id === 'retail')!.base.value).toBe(1000);
    expect(toPublicResearchDossier(withheld, 'Sample Card')).toEqual(withheld);
    expect(validateResearchDossier(withheld, 'Sample Card')).toEqual([]);

    // Evidence spread across two sources cannot be combined into a permission.
    const split = dossier();
    addResaleEvidence(split);
    split.official_facts.find((entry) => entry.id === 'resale-permission')!.citation.source_id = 'other';
    split.benefits[0]!.resale.citations.push(citation('other'));
    expect(toPublicResearchDossier(split, 'Sample Card').benefits[0]!.resale.value).toBeNull();

    const prohibited = dossier();
    addResaleEvidence(prohibited);
    prohibited.official_facts.find((entry) => entry.id === 'resale-permission')!.reported_value_json = known('false');
    prohibited.benefits[0]!.resale.value = 'prohibited';
    prohibited.model_estimates = prohibited.model_estimates.filter((entry) => entry.id !== 'executable');
    const projectedProhibition = toPublicResearchDossier(prohibited, 'Sample Card');
    expect(projectedProhibition.benefits[0]!.resale.value).toBe('prohibited');
    expect(validateResearchDossier(projectedProhibition, 'Sample Card')).toEqual([]);

    const expired = dossier();
    addResaleEvidence(expired);
    expired.official_facts.find((entry) => entry.id === 'resale-permission')!.citation.effective_to = known('2026-12-29');
    const projectedExpired = toPublicResearchDossier(expired, 'Sample Card');
    expect(projectedExpired.benefits[0]!.resale.value).toBeNull();
    expect(projectedExpired.model_estimates.find((entry) => entry.id === 'executable')!.maximum.value).toBeNull();
    expect(validateResearchDossier(projectedExpired, 'Sample Card')).toEqual([]);
  });

  it('applies the same evidence rule to transfer and gifting', () => {
    const input = dossier();
    addResaleEvidence(input);
    input.official_facts.push(
      claim('transfer-permission', 'benefits_catalog[voucher].issuer_terms.transfer_allowed', true),
      claim('gifting-permission', 'benefits_catalog[voucher].issuer_terms.gifting_allowed', false),
    );
    input.benefits[0]!.transfer = { value: 'allowed', reason: null, citations: [citation()] };
    input.benefits[0]!.gifting = { value: 'prohibited', reason: null, citations: [citation()] };
    const retained = toPublicResearchDossier(input, 'Sample Card');
    expect(retained.benefits[0]!.transfer.value).toBe('allowed');
    expect(retained.benefits[0]!.gifting.value).toBe('prohibited');
    expect(validateResearchDossier(retained, 'Sample Card')).toEqual([]);

    input.official_facts.find((entry) => entry.id === 'benefit-name')!.citation.locator = unknown();
    const withheld = toPublicResearchDossier(input, 'Sample Card');
    expect([withheld.benefits[0]!.transfer.value, withheld.benefits[0]!.gifting.value, withheld.benefits[0]!.resale.value]).toEqual([null, null, null]);
    expect(validateResearchDossier(withheld, 'Sample Card')).toEqual([]);
    expect(toPublicResearchDossier(withheld, 'Sample Card')).toEqual(withheld);
  });

  it('repairs coverage only downward using retained, applicable field-specific evidence', () => {
    const input = dossier();
    input.official_facts.push(claim('other-fee', 'fees_and_charges.annual_fee_inr', 'Enjoy no fees', 'other'));
    const fee = input.coverage.find((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_inr')!;
    fee.status = 'reviewed'; fee.source_ids = ['official', 'other'];
    const identity = input.coverage.find((entry) => entry.field_path.value === 'identity.name')!;
    identity.status = 'partial'; identity.source_ids = ['official'];
    input.official_facts.push(claim('wrong-card', 'identity.name', 'Another Card'));
    expect(validateResearchDossier(input, 'Sample Card')).toEqual([]);
    const output = toPublicResearchDossier(input, 'Sample Card');
    const projectedFee = output.coverage.find((entry) => entry.field_path.value === fee.field_path.value)!;
    expect(projectedFee.status).toBe('partial');
    expect(projectedFee.source_ids).toEqual(['official']);
    const projectedIdentity = output.coverage.find((entry) => entry.field_path.value === 'identity.name')!;
    expect(projectedIdentity.status).toBe('not_reviewed');
    expect(projectedIdentity.source_ids).toEqual([]);
    expect(output.coverage.find((entry) => entry.field_path.value === 'fees_and_charges.joining_fee_inr')!.status).toBe('not_reviewed');
    expect(toPublicResearchDossier(output, 'Sample Card')).toEqual(output);
    expect(validateResearchDossier(output, 'Sample Card')).toEqual([]);
  });

  it('removes expired evidence from coverage and leaves unrelated statuses unchanged', () => {
    const input = dossier();
    const fee = input.coverage.find((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_inr')!;
    fee.status = 'partial'; fee.source_ids = ['official', 'community'];
    input.official_facts[0]!.citation.effective_to = known('2026-12-29');
    const projected = toPublicResearchDossier(input, 'Sample Card');
    const projectedFee = projected.coverage.find((entry) => entry.field_path.value === fee.field_path.value)!;
    expect(projectedFee.status).toBe('partial');
    expect(projectedFee.source_ids).toEqual(['community']);
    expect(validateResearchDossier(projected, 'Sample Card')).toEqual([]);
    expect(toPublicResearchDossier(projected, 'Sample Card')).toEqual(projected);
  });

  it('retains the Zen KFS numbers and only explicitly reviewed product evidence', () => {
    const raw = zenDossier();
    const before = structuredClone(raw);
    const output = toPublicResearchDossier(raw, 'Kotak Zen Signature Credit Card');
    expect(raw).toEqual(before);
    expect(toPublicResearchDossier(output, 'Kotak Zen Signature Credit Card')).toEqual(output);
    expect(validateResearchDossier(output, 'Kotak Zen Signature Credit Card')).toEqual([]);
    expect(output.sources).toEqual(raw.sources);
    expect(JSON.stringify(output)).not.toContain('Welcome to a new way of living!');
    expect(output.official_facts.some((entry) => entry.id === 'kotak-claim-1')).toBe(false);
    for (const [field, amount] of [
      ['fees_and_charges.joining_fee_inr', 1500], ['fees_and_charges.annual_fee_inr', 1500],
      ['fees_and_charges.annual_fee_waiver_spend_inr', 150000], ['fees_and_charges.interest_rate_monthly_pct', 3.75],
      ['fees_and_charges.interest_rate_apr_pct', 45],
    ] as const) {
      const fact = output.official_facts.find((entry) => entry.field_path.value === field)!;
      expect(JSON.parse(fact.reported_value_json.value!)).toBe(amount);
      expect(fact.citation.source_id).toBe('kotak-kfs-2');
      expect(fact.citation.locator.value).toBe('Page 1');
    }
    const waiver = output.official_facts.find((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_waiver_spend_inr')!;
    expect(waiver.citation.quotation.value).toBe('₹1.5 Lakh Retail Spends');
    expect(output.official_facts.find((entry) => entry.field_path.value === 'rewards.earning_rules[zen-shopping].earn_points')?.reported_value_json.value).toBe('10');
    expect(output.official_facts.find((entry) => entry.field_path.value === 'rewards.cap_groups[zen-cycle].amount')?.reported_value_json.value).toBe('6500');
    expect(output.official_facts.find((entry) => entry.field_path.value === 'lounge_access.domestic_airport.spend_condition_inr')?.reported_value_json.value).toBe('75000');
    expect(output.official_facts.find((entry) => entry.field_path.value === 'lounge_access.domestic_airport.visits_count')?.reported_value_json.value).toBe('2');
    expect(output.official_facts.find((entry) => entry.field_path.value === 'rewards.earning_rules[zen-shopping].earn_points')!.citation.quotation.value).toBeNull();
    expect(output.coverage.find((entry) => entry.field_path.value === 'identity.name')!.status).toBe('not_reviewed');

    const altered = structuredClone(raw);
    altered.sources.find((source) => source.id === 'kotak-source-1')!.url = 'https://bank.example/unreviewed';
    const unreviewed = toPublicResearchDossier(altered, 'Kotak Zen Signature Credit Card');
    expect(unreviewed.official_facts.some((entry) => entry.id.includes('-public-'))).toBe(false);
    expect(JSON.stringify(unreviewed)).not.toContain('Earn 10 Zen Points for every');

    const mismatchedQuotation = structuredClone(raw);
    mismatchedQuotation.official_facts.find((entry) => entry.id === 'kotak-claim-12')!.citation.quotation = known('A different source statement');
    expect(toPublicResearchDossier(mismatchedQuotation, 'Kotak Zen Signature Credit Card').official_facts.some((entry) => entry.id.startsWith('kotak-claim-12-public-'))).toBe(false);
    const mismatchedReported = structuredClone(raw);
    mismatchedReported.official_facts.find((entry) => entry.id === 'kotak-claim-12')!.reported_value_json = known(JSON.stringify('A different reported statement'));
    expect(toPublicResearchDossier(mismatchedReported, 'Kotak Zen Signature Credit Card').official_facts.some((entry) => entry.id.startsWith('kotak-claim-12-public-'))).toBe(false);
    const otherCard = toPublicResearchDossier(raw, 'Another Card');
    expect(otherCard.official_facts.some((entry) => entry.id.startsWith('kotak-claim-12-public-'))).toBe(false);
    expect(otherCard.official_facts.find((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_waiver_spend_inr')!.citation.quotation.value).toBeNull();
    expect(output.official_facts.find((entry) => entry.field_path.value === 'lounge_access.domestic_airport.visits_count')!.citation.effective_from.value).toBe('2025-06-01');

    const collision = structuredClone(raw);
    collision.official_facts.push(claim('kotak-claim-12-public-shopping-points', 'fees_and_charges.annual_fee_inr', 1, 'kotak-kfs-2'));
    const projectedCollision = toPublicResearchDossier(collision, 'Kotak Zen Signature Credit Card');
    const ids = projectedCollision.official_facts.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('kotak-claim-12-public-shopping-points-2');
    expect(toPublicResearchDossier(projectedCollision, 'Kotak Zen Signature Credit Card')).toEqual(projectedCollision);
    expect(validateResearchDossier(projectedCollision, 'Kotak Zen Signature Credit Card')).toEqual([]);
  });
});
