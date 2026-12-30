import { describe, expect, it } from 'vitest';
import {
  createDossierCoverage,
  validateResearchDossier,
  type DossierCitation,
  type DossierValue,
  type ResearchDossier,
} from '../../src/lib/cards/research-dossier.ts';

const known = <T>(value: T): DossierValue<T> => ({ value, reason: null });
const unknown = <T>(reason = 'Not publicly disclosed.'): DossierValue<T> => ({ value: null, reason });
const citation = (source_id: string): DossierCitation => ({
  source_id, quotation: known('Terms apply.'), locator: unknown(), effective_from: unknown(),
  effective_to: unknown(), status: 'supported',
});

function dossier(): ResearchDossier {
  return {
    schema_version: '1.0.0', cardId: 'sample-card',
    personal_eligibility: { value: null, reason: 'Personal circumstances are not evaluated.' },
    sources: [
      { id: 'official', kind: 'official', url: 'https://bank.example/card', title: 'Official terms', checked_at: '2026-12-30' },
      { id: 'community', kind: 'unofficial', url: 'https://forum.example/report', title: 'Community report', checked_at: '2026-12-30',
        video: { platform: 'Video', channel: unknown(), published_on: known('2026-12-01'), duration_seconds: known(120) } },
      { id: 'market', kind: 'market', url: 'https://market.example/listing', title: 'Public listing', checked_at: '2026-12-30' },
    ],
    coverage: createDossierCoverage(),
    official_facts: [{ id: 'official-fee', domain: 'fees_and_charges', field_path: known('fees_and_charges.annual_fee_inr'), reported_value_json: known('100'), citation: citation('official') }],
    unofficial_reports: [{ id: 'forum-fee', domain: 'fees_and_charges', field_path: known('fees_and_charges.annual_fee_inr'), reported_value_json: known('200'), citation: citation('community') }],
    benefits: [{ benefit_id: 'voucher', name: 'Voucher',
      transfer: { value: null, reason: 'Not disclosed.', citations: [] },
      gifting: { value: null, reason: 'Not disclosed.', citations: [] },
      resale: { value: null, reason: 'Not disclosed.', citations: [] } }],
    market_observations: [{ id: 'listing', benefit_id: 'voucher', kind: 'asking_price', observed_on: '2026-12-29',
      amount: known(500), currency: known('INR'), unit: 'voucher', conditions: unknown(), citation: citation('market') }],
    model_estimates: [{ id: 'hypothetical', benefit_id: 'voucher', kind: 'resale_hypothetical', status: 'hypothesis',
      minimum: known(300), base: known(300), maximum: known(700), currency: known('INR'), unit: 'voucher',
      as_of: known('2026-12-30'), rationale: 'Illustrative market range, not a guaranteed sale.', source_ids: [], observation_ids: ['listing'] },
      { id: 'retail', benefit_id: 'voucher', kind: 'retail_full_price', status: 'hypothesis',
        minimum: known(1000), base: known(1000), maximum: known(1000), currency: known('INR'), unit: 'voucher',
        as_of: known('2026-12-30'), rationale: 'Illustrative full retail price.', source_ids: ['official'], observation_ids: [] }],
    public_employer_offers: [{ id: 'public-offer', employer: 'Example employer', description: 'Public offer', conditions: ['Issuer approval required'],
      starts_on: known('2026-01-01'), ends_on: unknown(), citation: citation('official') }],
    assets: [{ id: 'logo', kind: 'bank_logo', asset_url: 'https://bank.example/logo.svg', license: unknown(),
      reuse_status: 'unknown', attribution: unknown(), citation: citation('official') }],
  };
}

const messages = (value: unknown): string => validateResearchDossier(value).join('\n');

describe('public research dossier', () => {
  it('represents official facts, unofficial reports, observations and estimates independently', () => {
    expect(validateResearchDossier(dossier())).toEqual([]);
    const coverage = createDossierCoverage();
    expect(coverage.some((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_inr')).toBe(true);
    expect(coverage.some((entry) => entry.field_path.value === 'benefits_catalog[*].pricing.resale_base_case_inr')).toBe(true);
    expect(coverage.every((entry) => entry.status === 'not_reviewed' && entry.source_ids.length === 0)).toBe(true);
    expect(new Set(coverage.map((entry) => entry.domain)).size).toBe(14);
  });

  it('requires complete, unique schema-leaf coverage without claiming research', () => {
    const value = dossier();
    const removed = value.coverage.shift()!;
    expect(messages(value)).toContain(`missing schema leaf ${removed.field_path.value}`);
    value.coverage.push(removed, removed);
    expect(messages(value)).toContain('duplicate coverage path');
    removed.reason = unknown();
    expect(messages(value)).toContain('not_reviewed requires a reason');
    removed.reason = known('Not reviewed.');
    removed.status = 'reviewed';
    expect(messages(value)).toContain('reviewed requires reviewed sources');
  });

  it('requires each reviewed source to cite an applicable claim for that exact field', () => {
    const value = dossier();
    const fee = value.coverage.find((entry) => entry.field_path.value === 'fees_and_charges.annual_fee_inr')!;
    fee.status = 'reviewed';
    fee.source_ids = ['official'];
    expect(validateResearchDossier(value)).toEqual([]);
    fee.source_ids = ['market'];
    expect(messages(value)).toContain('requires applicable field-specific supported claim');
    fee.source_ids = ['community'];
    value.unofficial_reports[0]!.citation.status = 'unverified';
    expect(messages(value)).toContain('requires applicable field-specific supported claim');
    fee.status = 'partial';
    expect(validateResearchDossier(value)).toEqual([]);
    fee.status = 'conflicting';
    expect(messages(value)).toContain('requires applicable field-specific conflicting claim');
    value.unofficial_reports[0]!.citation.status = 'conflicting';
    expect(validateResearchDossier(value)).toEqual([]);
    fee.source_ids = ['community', 'market'];
    expect(messages(value)).toContain('requires applicable field-specific conflicting claim');
  });

  it('matches benefit-specific claim paths to array templates without matching a different benefit', () => {
    const value = dossier();
    value.official_facts.push({ id: 'benefit-name', domain: 'benefits_catalog',
      field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('official') });
    const template = value.coverage.find((entry) => entry.field_path.value === 'benefits_catalog[*].benefit_name')!;
    template.status = 'reviewed';
    template.source_ids = ['official'];
    expect(validateResearchDossier(value)).toEqual([]);
    value.coverage.push({ domain: 'benefits_catalog', field_path: known('benefits_catalog[other].benefit_name'),
      status: 'reviewed', reason: unknown(), source_ids: ['official'] });
    expect(messages(value)).toContain('requires applicable field-specific supported claim');
  });

  it('does not accept permission evidence without an exact-card, benefit-specific official link', () => {
    const value = dossier();
    value.benefits[0]!.resale = { value: 'allowed', reason: null, citations: [citation('official')] };
    expect(messages(value)).toContain('known permission requires supported official claims linking the named benefit and exact catalog card name');
    expect(messages(value)).toContain('known permission requires matching supported official benefit-specific permission claim');
    value.official_facts.push(
      { id: 'card-name', domain: 'identity', field_path: known('identity.name'), reported_value_json: known('"Other Card"'), citation: citation('official') },
      { id: 'benefit-name', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('official') },
      { id: 'resale-permission', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].issuer_terms.resale_allowed'), reported_value_json: known('true'), citation: citation('official') },
    );
    expect(validateResearchDossier(value, 'Sample Card').join('\n')).toContain('known permission requires supported official claims linking the named benefit and exact catalog card name');
    value.official_facts.find((claim) => claim.id === 'card-name')!.reported_value_json = known('"Sample Card"');
    expect(messages(value)).toContain('known permission requires supported official claims linking the named benefit and exact catalog card name');
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
    value.official_facts.find((claim) => claim.id === 'resale-permission')!.reported_value_json = known('false');
    expect(messages(value)).toContain('known permission requires matching supported official benefit-specific permission claim');
  });

  it('does not combine a card link with permission for another card from a different source', () => {
    const value = dossier();
    value.sources.push({ id: 'other-card', kind: 'official', url: 'https://bank.example/other', title: 'Other card terms', checked_at: '2026-12-30' });
    value.benefits[0]!.resale = { value: 'allowed', reason: null, citations: [citation('other-card')] };
    value.official_facts.push(
      { id: 'card-name', domain: 'identity', field_path: known('identity.name'), reported_value_json: known('"Sample Card"'), citation: citation('official') },
      { id: 'benefit-name', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('official') },
      { id: 'other-card-name', domain: 'identity', field_path: known('identity.name'), reported_value_json: known('"Other Card"'), citation: citation('other-card') },
      { id: 'other-benefit-name', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('other-card') },
      { id: 'resale-permission', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].issuer_terms.resale_allowed'), reported_value_json: known('true'), citation: citation('other-card') },
    );
    expect(validateResearchDossier(value, 'Sample Card').join('\n')).toContain('known permission requires supported official claims linking the named benefit and exact catalog card name');
    // Citing both sources must not combine separate card and permission links either.
    value.benefits[0]!.resale.citations.push(citation('official'));
    expect(validateResearchDossier(value, 'Sample Card').join('\n')).toContain('requires the card, benefit and permission claims from the same cited official source');
    value.official_facts.find((claim) => claim.id === 'other-card-name')!.reported_value_json = known('"Sample Card"');
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
  });

  it('requires a quotation or locator on the permission and each same-source linkage claim', () => {
    const value = dossier();
    value.benefits[0]!.gifting = { value: 'prohibited', reason: null, citations: [citation('official')] };
    value.official_facts.push(
      { id: 'card-name', domain: 'identity', field_path: known('identity.name'), reported_value_json: known('"Sample Card"'), citation: citation('official') },
      { id: 'benefit-name', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('official') },
      { id: 'gifting-permission', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].issuer_terms.gifting_allowed'), reported_value_json: known('false'), citation: citation('official') },
    );
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
    const evidence = [value.benefits[0]!.gifting.citations[0]!, ...value.official_facts.filter((claim) => ['card-name', 'benefit-name', 'gifting-permission'].includes(claim.id)).map((claim) => claim.citation)];
    for (const entry of evidence) {
      entry.quotation = unknown();
      expect(validateResearchDossier(value, 'Sample Card')).not.toEqual([]);
      entry.locator = known('Section 2');
      expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
      entry.locator = unknown();
      entry.quotation = known('Terms apply.');
    }
    for (const entry of evidence) {
      entry.status = 'superseded';
      expect(validateResearchDossier(value, 'Sample Card')).not.toEqual([]);
      entry.status = 'supported';
      entry.effective_to = known('2026-12-29');
      expect(validateResearchDossier(value, 'Sample Card')).not.toEqual([]);
      entry.effective_to = unknown();
    }
  });

  it('preserves independently discovered benefits with unknown permissions and hypothetical estimates', () => {
    const value = dossier();
    value.benefits[0]!.benefit_id = 'new-discovery';
    value.market_observations[0]!.benefit_id = 'new-discovery';
    value.model_estimates.forEach((estimate) => { estimate.benefit_id = 'new-discovery'; });
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
    value.benefits[0]!.transfer.citations.push(citation('official'));
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
  });

  it('does not promote reports or model hypotheses to verified issuer facts', () => {
    const value = dossier();
    value.official_facts[0]!.citation.source_id = 'community';
    value.unofficial_reports[0]!.citation.source_id = 'official';
    const errors = messages(value);
    expect(errors).toContain('incompatible kind unofficial');
    expect(errors).toContain('incompatible kind official');
    const malformed = value.model_estimates[0] as unknown as { status: string };
    malformed.status = 'verified';
    expect(messages(value)).toContain('must equal hypothesis');
  });

  it('keeps unknown and prohibited resale non-executable while preserving hypothetical estimates', () => {
    const value = dossier();
    value.model_estimates[0]!.kind = 'resale_executable';
    expect(messages(value)).toContain('positive executable resale requires allowed permission');
    value.benefits[0]!.resale = { value: 'prohibited', reason: null, citations: [citation('official')] };
    value.official_facts.push(
      { id: 'card-name', domain: 'identity', field_path: known('identity.name'), reported_value_json: known('"Sample Card"'), citation: citation('official') },
      { id: 'benefit-name', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].benefit_name'), reported_value_json: known('"Voucher"'), citation: citation('official') },
      { id: 'resale-permission', domain: 'benefits_catalog', field_path: known('benefits_catalog[voucher].issuer_terms.resale_allowed'), reported_value_json: known('false'), citation: citation('official') },
    );
    expect(messages(value)).toContain('positive executable resale requires allowed permission');
    value.model_estimates[0]!.kind = 'resale_hypothetical';
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
    value.model_estimates[0]!.kind = 'resale_executable';
    value.benefits[0]!.resale = { value: 'allowed', reason: null, citations: [citation('official')] };
    value.official_facts.find((claim) => claim.id === 'resale-permission')!.reported_value_json = known('true');
    expect(validateResearchDossier(value, 'Sample Card')).toEqual([]);
    value.benefits[0]!.resale.citations[0]!.status = 'unverified';
    expect(messages(value)).toContain('known permission requires unconflicted supported official evidence');
    value.benefits[0]!.resale.citations[0]!.status = 'supported';
    value.benefits[0]!.resale.citations[0]!.effective_to = known('2026-12-29');
    expect(messages(value)).toContain('known permission requires unconflicted supported official evidence effective when checked');
  });

  it('requires explicit unknown reasons, actual currency and unknown personal eligibility', () => {
    const value = dossier();
    value.benefits[0]!.gifting.reason = null;
    value.model_estimates[0]!.currency = unknown();
    const errors = messages(value);
    expect(errors).toContain('unknown permission requires a reason');
    expect(errors).toContain('known amount requires currency');
    value.model_estimates[0]!.maximum = { value: null, reason: '' };
    const malformed = value.personal_eligibility as unknown as { value: boolean };
    malformed.value = true;
    expect(messages(value)).toContain('unknown value requires a reason');
    expect(messages(value)).toContain('must equal null');
  });

  it('requires the resale base to match the conservative modeled minimum without guaranteeing a sale', () => {
    const value = dossier();
    value.model_estimates[0]!.base = known(500);
    expect(messages(value)).toContain('resale minimum and base must be the same conservative modeled estimate');
    value.model_estimates[0]!.base = unknown();
    expect(messages(value)).toContain('resale minimum and base must be the same conservative modeled estimate');
    value.model_estimates[0]!.minimum = unknown();
    expect(validateResearchDossier(value)).toEqual([]);
  });

  it('rejects non-finite and negative prices and inverted ranges even when the middle is unknown', () => {
    const value = dossier();
    value.model_estimates[0]!.minimum = known(800);
    value.model_estimates[0]!.base = unknown();
    value.model_estimates[0]!.maximum = known(700);
    value.market_observations[0]!.amount = known(Number.NaN);
    value.model_estimates[1]!.base = known(-1);
    const errors = messages(value);
    expect(errors).toContain('number must be finite');
    expect(errors).toContain('number must be at least 0');
    // Structural errors are reported first; range validation is exercised independently.
    value.market_observations[0]!.amount = known(500);
    value.model_estimates[1]!.base = known(1000);
    expect(messages(value)).toContain('minimum, base and maximum must be ordered');
  });

  it('checks dates, source and benefit references, and comparable market evidence', () => {
    const value = dossier();
    value.sources[0]!.checked_at = '2026-02-30';
    expect(messages(value)).toContain('invalid date');
    value.sources[0]!.checked_at = '2026-12-30';
    value.public_employer_offers[0]!.starts_on = known('2026-12-31');
    value.public_employer_offers[0]!.ends_on = known('2026-01-01');
    value.official_facts[0]!.citation.effective_from = known('2026-03-01');
    value.official_facts[0]!.citation.effective_to = known('2026-02-01');
    value.market_observations[0]!.observed_on = '2026-12-31';
    value.market_observations[0]!.benefit_id = 'missing-benefit';
    value.model_estimates[0]!.observation_ids.push('missing-observation');
    value.assets[0]!.citation.source_id = 'missing-source';
    const errors = messages(value);
    expect(errors).toContain('end date precedes start date');
    expect(errors).toContain('after source checked_at');
    expect(errors).toContain('unknown benefit missing-benefit');
    expect(errors).toContain('belongs to another benefit');
    expect(errors).toContain('unknown observation missing-observation');
    expect(errors).toContain('unknown source missing-source');
  });

  it('requires source-backed permission and evidence for a permitted asset reuse claim', () => {
    const value = dossier();
    value.benefits[0]!.transfer = { value: 'allowed', reason: null, citations: [citation('community')] };
    value.assets[0]!.reuse_status = 'permitted';
    const errors = messages(value);
    expect(errors).toContain('incompatible kind unofficial');
    expect(errors).toContain('known permission requires unconflicted supported official evidence');
    expect(errors).toContain('permitted reuse requires a license and supported citation');
  });
});
