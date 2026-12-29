import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@/lib/cards/loader';
import {
  assertCatalogPreserved,
  CATEGORY_21,
  createEmptyRecord,
  createResearchQueues,
  enrichCard,
  validateCardRecord,
  validateResearchOverlay,
  type CardRecordV2,
  type ResearchOverlay,
} from '@/lib/cards/research';
import type { CardDoc } from '@/lib/cards/types';

const legacy: CardDoc = {
  id: 'sample-card', name: 'Sample Card', issuerId: 'sample-bank', issuerName: 'Sample Bank',
  issuerKind: null, type: 'credit', networks: [], tier: null, coBrand: null, status: 'unknown',
  confidence: 'low', lastVerified: null, origin: 'legacy', filledFromLegacy: false,
  fees: { joiningInr: null, annualInr: null, waiverSpendInr: null, waiverText: null, forexPct: null, addOnInr: null },
  interest: { monthlyPct: null, annualPct: null },
  rewards: { currency: null, program: null, basePct: null, baseText: null, rates: [], pointValueInr: null, welcome: null, welcomeValueInr: null, milestones: [], expiry: null },
  lounge: { domestic: null, international: null, railway: null, programs: [], notes: [] },
  eligibility: { minIncomeInr: null, minAge: null, maxAge: null, minCreditScore: null, notes: [] },
  features: { contactless: null, upi: null, international: null }, insurance: [], benefits: [],
  links: { product: null, apply: null, mitc: null, kfs: null }, sources: [], summary: null, bestFor: [],
};
const overlay: ResearchOverlay = {
  cardId: legacy.id, category: 'core_credit_entry', checkedAt: '2026-12-29',
  sources: [{ url: 'https://bank.example/card', title: 'Official product terms' }],
  evidence: [{ path: 'fees_and_charges.annual_fee_inr', value: 0, sourceUrl: 'https://bank.example/card' }],
  notes: ['Only the annual fee was checked.'],
};

function withCatalog(run: (dir: string, cardsDir: string, researchDir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'cards-research-'));
  const cardsDir = join(dir, 'src/data/cards');
  const researchDir = join(dir, 'src/data/research');
  mkdirSync(cardsDir, { recursive: true });
  mkdirSync(researchDir, { recursive: true });
  try { run(dir, cardsDir, researchDir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

function emptyRecord(): CardRecordV2 {
  return createEmptyRecord({ id: legacy.id, name: legacy.name, bank_slug: legacy.issuerId, bank_name: legacy.issuerName });
}

describe('complete research records', () => {
  it('initializes all fourteen domains without inventing unknown facts', () => {
    const record = emptyRecord();
    expect(Object.keys(record)).toHaveLength(15);
    expect(validateCardRecord(record)).toEqual([]);
    expect(record.identity.is_ltf).toBeNull();
    expect(record.fees_and_charges.annual_fee_inr).toBeNull();
    expect(record.fees_and_charges.annual_fee_gst_extra).toBeNull();
    expect(record.valuation_model.gst_pct).toBeNull();
    expect(record.lounge_access.domestic_airport.enabled).toBeNull();
    expect(record.limits_and_non_credit_fields.supported_currencies).toEqual([]);
    expect(record.benefits_catalog).toEqual([]);
    expect(record.rewards.earning_rules).toEqual([]);
    expect(record.rewards.cap_groups).toEqual([]);
    expect(record.fees_and_charges.fee_rules).toEqual([]);
    expect(record.exclusions.rules).toEqual([]);
    expect(record.audit_and_evidence.documents).toEqual([]);
    expect(record.audit_and_evidence.sourced_claims).toEqual([]);
    expect(record.audit_and_evidence.research_gaps).toEqual([]);
    expect(record.valuation_model.assumptions).toEqual([]);
    expect(record.valuation_model.calculation_details).toEqual([]);
    expect(Object.hasOwn(record.valuation_model.scenarios.base_case, 'period')).toBe(false);
  });

  it('rejects missing nested keys, invalid types and incomplete array objects', () => {
    const record = emptyRecord();
    const malformed = structuredClone(record) as unknown as Record<string, Record<string, unknown>>;
    delete malformed.fees_and_charges!.annual_fee_inr;
    malformed.identity!.is_contactless = 'false';
    malformed.rewards!.redemption_options = [{ method: 'cashback' }];
    const errors = validateCardRecord(malformed).join('\n');
    expect(errors).toContain('annual_fee_inr: required field missing');
    expect(errors).toContain('is_contactless: expected boolean or null');
    expect(errors).toContain('redemption_options[0].value_per_point_inr: required field missing');
  });

  it('rejects nonfinite/negative amounts and unsafe URLs but permits negative net valuations', () => {
    const record = emptyRecord();
    record.fees_and_charges.annual_fee_inr = Number.NaN;
    record.limits_and_non_credit_fields.daily_atm_limit_inr = -1;
    record.audit_and_evidence.official_product_url = 'javascript:alert(1)';
    record.valuation_model.scenarios.base_case.net_benefit_inr = -500;
    const errors = validateCardRecord(record).join('\n');
    expect(errors).toContain('annual_fee_inr: number must be finite');
    expect(errors).toContain('daily_atm_limit_inr: number must not be negative');
    expect(errors).toContain('official_product_url: expected an HTTP(S) URL');
    expect(errors).not.toContain('net_benefit_inr');
  });

  it('distinguishes disclosed zero/false from unknown and marks official evidence per field', () => {
    const detail = enrichCard(legacy, [overlay]);
    expect(detail.fees_and_charges.annual_fee_inr).toBe(0);
    expect(detail.identity.is_ltf).toBeNull();
    expect(detail.fees_and_charges.joining_fee_inr).toBeNull();
    expect(detail.valuation_model.scenarios.base_case.net_fee_paid_inr).toBe(0);
    expect(detail.valuation_model.scenarios.base_case.net_benefit_inr).toBeNull();
    expect(detail.audit_and_evidence.last_verified).toBeNull();
    expect(detail.audit_and_evidence.verified_by).toBeNull();
    expect(detail.audit_and_evidence.confidence_score).toBeNull();
    expect(detail.audit_and_evidence.field_evidence?.filter((entry) => entry.source_kind === 'official')).toEqual([
      { path: 'fees_and_charges.annual_fee_inr', source_url: overlay.sources[0]!.url, checked_at: overlay.checkedAt, source_kind: 'official', note: overlay.sources[0]!.title },
    ]);
    const withFalse = enrichCard(legacy, [{ ...overlay, evidence: [...overlay.evidence, { path: 'identity.is_contactless', value: false, sourceUrl: overlay.sources[0]!.url }] }]);
    expect(withFalse.identity.is_contactless).toBe(false);
  });

  it('rejects unsupported field paths, undeclared sources, malformed dates and forged totals', () => {
    for (const path of ['identity.id', 'identity.bank_slug', '__proto__.polluted', 'identity.constructor', 'valuation_model.scenarios.base_case.net_benefit_inr', 'audit_and_evidence.verified_by']) {
      expect(validateResearchOverlay({ ...overlay, evidence: [{ ...overlay.evidence[0], path }] }).join('\n')).toContain('unsupported evidence path');
    }
    expect(validateResearchOverlay({ ...overlay, checkedAt: '2026-02-30' }).join('\n')).toContain('invalid date');
    expect(validateResearchOverlay({ ...overlay, evidence: [{ ...overlay.evidence[0], sourceUrl: 'https://different.example/' }] }).join('\n')).toContain('sourceUrl must be declared');
    expect(validateResearchOverlay({ ...overlay, evidence: [{ ...overlay.evidence[0], value: '0' }] }).join('\n')).toContain('expected number or null');
    expect(validateResearchOverlay({ ...overlay, evidence: [{ ...overlay.evidence[0], path: 'audit_and_evidence.official_product_url', value: 'http://bank.example/card' }] }).join('\n')).toContain('must use HTTPS');
  });

  it('retains sourced devaluation history while validating its complete item shape and source', () => {
    const entry = { date: '2026-09-01', description: 'Reward earning ended.', source_url: overlay.sources[0]!.url };
    const history = { ...overlay, evidence: [{ path: 'audit_and_evidence.devaluation_history', value: [entry], sourceUrl: overlay.sources[0]!.url }] };
    expect(validateResearchOverlay(history)).toEqual([]);
    expect(enrichCard(legacy, [history]).audit_and_evidence.devaluation_history).toEqual([entry]);
    expect(validateResearchOverlay({ ...history, evidence: [{ ...history.evidence[0], value: [{ description: entry.description }] }] }).join('\n')).toContain('required field missing');
    expect(validateResearchOverlay({ ...history, evidence: [{ ...history.evidence[0], value: [{ ...entry, source_url: 'https://different.example/' }] }] }).join('\n')).toContain('declared HTTPS source');
    expect(validateResearchOverlay({ ...overlay, evidence: [{ path: 'identity.network', value: 'Visa', sourceUrl: overlay.sources[0]!.url }] }).join('\n')).toContain('expected array');
    expect(validateResearchOverlay({ ...overlay, evidence: [{ path: 'identity.network', value: ['Visa'], sourceUrl: overlay.sources[0]!.url }] })).toEqual([]);
  });

  it('retains conflicting claims as a gap instead of arbitrarily choosing a fee', () => {
    const detail = enrichCard(legacy, [overlay, { ...overlay, evidence: [{ ...overlay.evidence[0]!, value: 100 }] }]);
    expect(detail.fees_and_charges.annual_fee_inr).toBeNull();
    expect(detail.audit_and_evidence.research_gaps).toEqual([expect.objectContaining({ status: 'conflicting', paths: ['fees_and_charges.annual_fee_inr'] })]);
    expect(detail.audit_and_evidence.field_evidence?.filter((entry) => entry.source_kind === 'official').every((entry) => entry.status === 'conflicting')).toBe(true);
  });

  it('preserves quoted documents and unmapped claims without converting them into facts', () => {
    const researched: ResearchOverlay = {
      ...overlay, evidence: [],
      documents: [{ document_id: 'reward-terms', url: overlay.sources[0]!.url, title: 'Reward terms', kind: 'reward_terms', published_on: null, effective_from: null, effective_to: null, checked_at: overlay.checkedAt }],
      sourced_claims: [{ claim_id: 'raw-rule', paths: ['rewards.unmapped_public_rule'], topic: 'Unmapped earning rule', reported_value_json: '{"points":1000}', source_url: overlay.sources[0]!.url, checked_at: overlay.checkedAt, quotation: 'A shared cap applies.', locator: 'Page 2', document_id: 'reward-terms', effective_from: null, effective_to: null, status: 'unmapped', reason: 'No unambiguous field mapping.' }],
      research_gaps: [{ paths: ['rewards.unmapped_public_rule'], topic: 'Earning rule', status: 'calculation_unsupported', reason: 'Merchant-level spend is unavailable.', document_ids: ['reward-terms'], claim_ids: ['raw-rule'] }],
    };
    expect(validateResearchOverlay(researched)).toEqual([]);
    const detail = enrichCard(legacy, [researched]);
    expect(detail.rewards.base_reward_pct).toBeNull();
    expect(detail.audit_and_evidence.sourced_claims).toEqual(researched.sourced_claims);
    expect(detail.audit_and_evidence.documents).toEqual(researched.documents);
    expect(validateResearchOverlay({ ...researched, documents: [{ ...researched.documents![0], published_on: '2026-02-30' }] }).join('\n')).toContain('invalid date');
    expect(validateResearchOverlay({ ...researched, research_gaps: [{ ...researched.research_gaps![0], claim_ids: ['missing-claim'] }] }).join('\n')).toContain('unknown claim reference');
    expect(validateResearchOverlay({ ...researched, confidence: 100 }).join('\n')).toContain('unsupported field');
  });

  it('selects only the applicable dated evidence and retains older quotations', () => {
    const historical: ResearchOverlay = { ...overlay, evidence: [{ ...overlay.evidence[0]!, value: 500, evidence_id: 'old-fee', effective_from: '2025-01-01', effective_to: '2025-12-31', quotation: 'Annual fee 500.', locator: 'Page 1' }] };
    const current: ResearchOverlay = { ...overlay, evidence: [{ ...overlay.evidence[0]!, value: 100, evidence_id: 'current-fee', effective_from: '2026-01-01', effective_to: null, quotation: 'Annual fee 100.', locator: 'Page 2' }] };
    const detail = enrichCard(legacy, [current, historical]);
    expect(detail.fees_and_charges.annual_fee_inr).toBe(100);
    expect(detail.audit_and_evidence.field_evidence?.find((entry) => entry.evidence_id === 'old-fee')?.quotation).toBe('Annual fee 500.');
    expect(detail.audit_and_evidence.research_gaps).toEqual([]);
  });

  it('validates shared cap references, real dates, MCC strings and percentage points', () => {
    const record = emptyRecord();
    record.rewards.earning_rules = [{ rule_id: 'merchant-earn', rate_kind: 'total', earn_points: null, earn_spend_unit_inr: null, reward_pct: 5,
      conditions: { merchant_names: ['Merchant'], included_mccs: ['4121'], excluded_mccs: [], channels: [], requires_issuer_mid_tid_match: true, min_transaction_inr: null, spend_basis: { date_basis: 'settlement_date', amount_basis: 'net_of_reversals' }, exclusions: [], raw_terms: null }, cap_group_ids: ['shared-cap'], evidence_ids: [] }];
    record.rewards.cap_groups = [{ cap_group_id: 'shared-cap', amount: 1000, unit: 'points', period: { kind: 'calendar_month', count: 1, anchor: null, relative_offset: -1 }, applies_to_rule_ids: ['merchant-earn'], component: 'total', parent_cap_group_id: null, evidence_ids: [] }];
    expect(validateCardRecord(record)).toEqual([]);
    const conflicted = enrichCard(legacy, [{ ...overlay, evidence: [
      { path: 'rewards.earning_rules', value: record.rewards.earning_rules, sourceUrl: overlay.sources[0]!.url },
      { path: 'rewards.cap_groups', value: record.rewards.cap_groups, sourceUrl: overlay.sources[0]!.url },
      { path: 'rewards.earning_rules[merchant-earn].reward_pct', value: 6, sourceUrl: overlay.sources[0]!.url },
    ] }]);
    expect(conflicted.rewards.earning_rules?.[0]?.reward_pct).toBeNull();
    expect(conflicted.audit_and_evidence.research_gaps?.some((gap) => gap.paths.includes('rewards.earning_rules[merchant-earn].reward_pct'))).toBe(true);
    record.rewards.cap_groups[0]!.parent_cap_group_id = 'shared-cap';
    record.rewards.earning_rules[0]!.conditions.included_mccs = ['12'];
    record.rewards.earning_rules[0]!.reward_pct = 101;
    expect(validateCardRecord(record).join('\n')).toContain('percentage must not exceed 100');
    record.rewards.earning_rules[0]!.reward_pct = 5;
    record.rewards.earning_rules[0]!.conditions.included_mccs = ['4121'];
    expect(validateCardRecord(record).join('\n')).toContain('cyclic parent reference');
    record.rewards.cap_groups[0]!.parent_cap_group_id = 'missing-cap';
    expect(validateCardRecord(record).join('\n')).toContain('unknown reference missing-cap');
  });

  it('blocks editorial prices through whole-array official benefit evidence', () => {
    const benefit: CardRecordV2['benefits_catalog'][number] = {
      quantity_per_year: 4, benefit_id: 'quarterly-voucher', benefit_name: 'Voucher', category: 'milestone', effective_from: null, unit: 'voucher',
      pricing: { benefit_cost_inr: null, spend_required_to_unlock_inr: null, low_end_value_inr: null, base_case_value_inr: 1000, high_end_value_inr: null,
        resale_haircut_pct: null, resale_low_end_inr: null, resale_base_case_inr: null, resale_high_end_inr: null, liquidity_rating: null,
        valuation_confidence: null, last_price_check_date: null, valuation_assumption: null, is_transferable_or_resellable: null },
    };
    const officialBenefits = { ...overlay, evidence: [{ path: 'benefits_catalog', value: [benefit], sourceUrl: overlay.sources[0]!.url }] };
    expect(validateResearchOverlay(officialBenefits).join('\n')).toContain('editorial pricing base_case_value_inr');
    benefit.pricing.base_case_value_inr = null;
    expect(validateResearchOverlay(officialBenefits)).toEqual([]);
    benefit.pricing.value_basis = 'annual_total';
    expect(validateResearchOverlay(officialBenefits).join('\n')).toContain('editorial pricing value_basis');
  });

  it('keeps source-unavailable research as gaps without inventing a citation', () => {
    const unavailable: ResearchOverlay = { ...overlay, sources: [], evidence: [], research_gaps: [{ paths: ['rewards'], topic: 'Reward terms', status: 'unavailable', reason: 'Public document could not be retrieved.', document_ids: [] }] };
    expect(validateResearchOverlay(unavailable)).toEqual([]);
    expect(enrichCard(legacy, [unavailable]).audit_and_evidence.research_gaps).toEqual(unavailable.research_gaps);
  });

  it('keeps unresolved category unknown and clears only scoped legacy facts', () => {
    const card = { ...legacy, fees: { ...legacy.fees, annualInr: 750, joiningInr: 500 } };
    const unresolved: ResearchOverlay = { ...overlay, category: null, sources: [], evidence: [], research_gaps: [
      { paths: ['fees_and_charges'], topic: 'Public fee terms', status: 'unavailable', reason: 'Public fee terms unavailable.', document_ids: [] },
    ] };
    const detail = enrichCard(card, [unresolved]);
    expect(detail.identity.category_21).toBeNull();
    expect(detail.fees_and_charges.annual_fee_inr).toBeNull();
    expect(detail.fees_and_charges.joining_fee_inr).toBeNull();
    expect(createResearchQueues([{ ...card, detail }], [unresolved]).full[0]).toMatchObject({ categories: [], officialFieldCount: 0, status: 'needs-official-research' });
    for (const overlays of [[unresolved, overlay], [overlay, unresolved]]) {
      const researched = enrichCard(card, overlays);
      expect(researched.fees_and_charges.annual_fee_inr).toBe(0);
      expect(researched.fees_and_charges.joining_fee_inr).toBeNull();
    }
  });

  it('clears scoped conflicts independently of overlay order without erasing catalog identity', () => {
    const conflicting: ResearchOverlay = { ...overlay, evidence: [], research_gaps: [
      { paths: ['fees_and_charges.annual_fee_inr', 'identity.id'], topic: 'Conflicting terms', status: 'conflicting', reason: 'Issuer sources disagree.', document_ids: [] },
    ] };
    for (const overlays of [[conflicting, overlay], [overlay, conflicting]]) {
      const detail = enrichCard(legacy, overlays);
      expect(detail.fees_and_charges.annual_fee_inr).toBeNull();
      expect(detail.identity.id).toBe(legacy.id);
      expect(detail.audit_and_evidence.field_evidence?.find((entry) => entry.path === 'fees_and_charges.annual_fee_inr')?.status).toBe('conflicting');
    }
  });

  it('never erases preserved provenance when a gap names an audit field', () => {
    const unresolved: ResearchOverlay = { ...overlay, evidence: [], notes: ['Preserved public-source report.'], research_gaps: [
      { paths: ['audit_and_evidence.notes', 'audit_and_evidence.field_evidence'], topic: 'Unmapped report metadata', status: 'calculation_unsupported', reason: 'Report wording is provenance, not a calculated fact.', document_ids: [] },
    ] };
    const detail = enrichCard(legacy, [overlay, unresolved]);
    expect(detail.audit_and_evidence.notes).toContain('Preserved public-source report.');
    expect(detail.audit_and_evidence.field_evidence).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'fees_and_charges.annual_fee_inr', source_kind: 'official' }),
    ]));
    expect(detail.fees_and_charges.annual_fee_inr).toBe(0);
  });

  it('supports explicit basis, scenario periods and independent resale direct costs', () => {
    const record = emptyRecord();
    record.valuation_model.scenarios.base_case.period = 'first_year';
    record.valuation_model.scenarios.base_case.resale_benefit_direct_cost_inr = 20;
    record.operational_and_friction.app_channel_controls_available = false;
    record.lifestyle_and_perks.rupay_select_and_wellness.ott_membership_names = ['Service'];
    record.lounge_access.domestic_airport.spend_condition_cycles_label = 'Previous calendar quarter';
    record.category_rates.online.quarterly_cap_inr = 1000;
    record.category_rates.online.min_spend_inr = 200;
    expect(validateCardRecord(record)).toEqual([]);
    const malformed = record as unknown as { valuation_model: { scenarios: { base_case: Record<string, unknown> } } };
    malformed.valuation_model.scenarios.base_case.period = 'calendar_year';
    expect(validateCardRecord(record).join('\n')).toContain('period: unsupported value');
  });

  it('preserves every source field and detects duplicate, dropped and reassigned IDs', () => {
    const enriched = { ...legacy, detail: enrichCard(legacy) };
    assertCatalogPreserved([legacy], [enriched]);
    expect(() => assertCatalogPreserved([legacy, legacy], [enriched, enriched])).toThrow('Duplicate card ID');
    expect(() => assertCatalogPreserved([legacy], [])).toThrow('row count changed');
    expect(() => assertCatalogPreserved([legacy], [{ ...enriched, issuerId: 'other-bank' }])).toThrow('legacy fields changed');
    expect(() => assertCatalogPreserved([legacy], [{ ...enriched, fees: { ...legacy.fees, annualInr: 0 } }])).toThrow('legacy fields changed');
    expect(() => assertCatalogPreserved([legacy], [{ ...enriched, detail: { ...enriched.detail, identity: { ...enriched.detail.identity, id: 'different-card' } } }])).toThrow('identity mismatch');
  });

  it('emits a status for every existing ID and all 21 starter categories without claiming full verification', () => {
    const second = { ...legacy, id: 'second-card' };
    const cards = [{ ...legacy, detail: enrichCard(legacy, [overlay]) }, { ...second, detail: enrichCard(second) }];
    const queues = createResearchQueues(cards, [overlay]);
    expect(queues.full.map((entry) => [entry.cardId, entry.status])).toEqual([
      [legacy.id, 'official-fields-added'], [second.id, 'needs-official-research'],
    ]);
    expect(queues.full[0]!.officialFieldCount).toBe(1);
    expect(queues.categories.map((entry) => entry.category)).toEqual(CATEGORY_21);
    expect(queues.categories[0]!.status).toBe('official-starter-added');
    expect(queues.categories[1]!.status).toBe('needs-official-starter');
  });
});

describe('loader and publication preservation', () => {
  it('attaches complete detail without altering legacy rows or consuming nested queue files', () => withCatalog((_dir, cardsDir, researchDir) => {
    writeFileSync(join(cardsDir, 'sample-bank.json'), JSON.stringify([legacy]));
    writeFileSync(join(researchDir, 'core_credit_entry.json'), JSON.stringify(overlay));
    mkdirSync(join(researchDir, 'queue'));
    writeFileSync(join(researchDir, 'queue/queue-full.json'), '{not an overlay}');
    const cards = loadAllCards(cardsDir, researchDir);
    expect(cards[0]!.detail?.fees_and_charges.annual_fee_inr).toBe(0);
    const { detail, ...preserved } = cards[0]!;
    expect(preserved).toEqual(legacy);
    expect(validateCardRecord(detail)).toEqual([]);
  }));

  it('rejects duplicate catalog IDs and overlays referencing absent cards', () => withCatalog((_dir, cardsDir, researchDir) => {
    writeFileSync(join(cardsDir, 'sample-bank.json'), JSON.stringify([legacy, legacy]));
    expect(() => loadAllCards(cardsDir, researchDir)).toThrow('Duplicate card ID');
    writeFileSync(join(cardsDir, 'sample-bank.json'), JSON.stringify([legacy]));
    writeFileSync(join(researchDir, 'core_credit_entry.json'), JSON.stringify({ ...overlay, cardId: 'missing-card' }));
    expect(() => loadAllCards(cardsDir, researchDir)).toThrow('unknown card ID');
  }));

  it.each(['invalid-overlay', 'empty-catalog'])('preserves the last published generation for %s', (failure) => withCatalog((dir, cardsDir, researchDir) => {
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, 'index.json'), '{"previous":true}');
    if (failure === 'invalid-overlay') {
      writeFileSync(join(cardsDir, 'sample-bank.json'), JSON.stringify([legacy]));
      writeFileSync(join(researchDir, 'core_credit_entry.json'), JSON.stringify({ ...overlay, evidence: [{ ...overlay.evidence[0], value: 'invalid' }] }));
    }
    const result = spawnSync(process.execPath, [resolve('scripts/build-data.ts')], { cwd: dir, encoding: 'utf8', timeout: 5000 });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(failure === 'invalid-overlay' ? 'Invalid research overlay' : 'Refusing to publish an empty catalog');
    expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
  }));
});
