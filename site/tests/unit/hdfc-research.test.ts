import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildHdfcOverlays, convertHdfcRecord, HDFC_CARD_COUNT, publishHdfcOverlays, type HdfcReport, type HdfcReportEvidence, type HdfcReportRecord } from '../../scripts/import-hdfc-research.ts';
import { assertCatalogPreserved, enrichCard, validateResearchOverlay, type ResearchOverlay } from '@/lib/cards/research';
import type { CardDoc } from '@/lib/cards/types';

const source = 'https://www.hdfc.bank.in/credit-cards/example-credit-card';
const checkedAt = '2026-12-29';
function evidence(path: string, value: unknown, overrides: Partial<HdfcReportEvidence> = {}): HdfcReportEvidence {
  return { path, value, sourceUrl: source, quote: 'Annual fee INR500 plus applicable taxes.', checkedAt, ...overrides };
}
function reportRecord(overrides: Partial<HdfcReportRecord> = {}): HdfcReportRecord {
  return { cardId: 'hdfc-example-card', name: 'Original catalog example', checkedAt,
    officialSources: [{ url: source, title: 'Official exact-product terms', checkedAt }],
    evidence: [evidence('fees_and_charges.annual_fee_inr', 500)], gaps: [], conflicts: [], editorialCategory: null, ...overrides };
}
const cards = JSON.parse(readFileSync(resolve('src/data/cards/hdfc-bank.json'), 'utf8')) as CardDoc[];
function completeFixture(): HdfcReport[] {
  return Array.from({ length: 7 }, (_, index) => ({ checkedAt, records: cards.slice(index * 11, (index + 1) * 11).map((card) => reportRecord({ cardId: card.id, name: card.name })) }));
}

describe('HDFC report import', () => {
  it('retains every distinct catalog identity and does not modify the original payload', () => {
    const before = JSON.stringify(cards);
    const reports = completeFixture();
    const overlays = buildHdfcOverlays(reports, cards);
    expect(overlays.map((overlay) => overlay.cardId).sort()).toEqual(cards.map((card) => card.id).sort());
    expect(overlays).toHaveLength(HDFC_CARD_COUNT);
    expect(overlays.find((overlay) => overlay.cardId === 'hdfc-prepaid-card')).toBeDefined();
    expect(overlays.find((overlay) => overlay.cardId === 'hdfc-prepaid-card-2')).toBeDefined();
    const byId = new Map(overlays.map((overlay) => [overlay.cardId, overlay]));
    const enriched = cards.map((card) => ({ ...card, detail: enrichCard(card, [byId.get(card.id)!]) }));
    assertCatalogPreserved(cards, enriched);
    expect(JSON.stringify(cards)).toBe(before);
  });

  it('rejects missing, duplicated and foreign identities instead of publishing a partial batch', () => {
    const incomplete = completeFixture();
    incomplete[0]!.records.pop();
    expect(() => buildHdfcOverlays(incomplete, cards)).toThrow(/Incomplete HDFC/);
    const duplicate = completeFixture();
    duplicate[1]!.records[0] = duplicate[0]!.records[0]!;
    expect(() => buildHdfcOverlays(duplicate, cards)).toThrow(/Duplicate report identity/);
    const foreign = completeFixture();
    foreign[0]!.records[0]!.cardId = 'hdfc-invented-identity';
    expect(() => buildHdfcOverlays(foreign, cards)).toThrow(/unknown catalog identity/);
    expect(() => buildHdfcOverlays(completeFixture().slice(0, 6), cards)).toThrow(/seven/);
  });

  it('preserves unsupported literal paths, original value shapes and quotations without publishing extensions', () => {
    const original = evidence('rewards.unrepresented_redemption_rule', { cap: '500 points, NOT INR', exclusive: true }, { quote: '500 points, NOT INR', sourceTitle: 'Private researcher source title' });
    const overlay = convertHdfcRecord(reportRecord({ evidence: [original], analysis: { assumptions: ['Private research assumption'] } }), { methodology: ['Private method'], scope: 'Private report scope' });
    expect(overlay.evidence).toEqual([]);
    expect(overlay.sourced_claims).toEqual([expect.objectContaining({ paths: [original.path], reported_value_json: JSON.stringify(original.value), quotation: original.quote, source_url: source, checked_at: checkedAt, status: 'unmapped' })]);
    expect(overlay.research_gaps!.some((gap) => gap.reason.includes(JSON.stringify(original.value)))).toBe(true);
    expect(JSON.stringify(overlay)).not.toContain('Private');
    expect(validateResearchOverlay(overlay)).toEqual([]);
  });

  it('does not promote a schema-compatible claim explicitly marked unmapped by its report', () => {
    const original = evidence('fees_and_charges.annual_fee_inr', 500, { status: 'unmapped' });
    const overlay = convertHdfcRecord(reportRecord({ evidence: [original] }));
    expect(overlay.evidence).toEqual([]);
    expect(overlay.sourced_claims![0]).toMatchObject({ status: 'unmapped', reported_value_json: '500', quotation: original.quote });
    expect(overlay.research_gaps![0]).toMatchObject({ paths: [original.path], claim_ids: [overlay.sourced_claims![0]!.claim_id] });
  });

  it('keeps unsupported array members intact rather than dropping properties to make them fit', () => {
    const value = [{ method: 'Points+Pay', unmodelled_cap: '70% booking price' }];
    const overlay = convertHdfcRecord(reportRecord({ evidence: [evidence('rewards.redemption_options', value)] }));
    expect(overlay.evidence).toEqual([]);
    expect(JSON.parse(overlay.sourced_claims![0]!.reported_value_json!)).toEqual(value);
    expect(overlay.research_gaps![0]!.reason).toContain('unmodelled_cap');
  });

  it('binds each claim and evidence to an actual declared document without invented locators or dates', () => {
    const overlay = convertHdfcRecord(reportRecord());
    expect(overlay.documents).toEqual([expect.objectContaining({ url: source, title: 'Official exact-product terms', checked_at: checkedAt, published_on: null, effective_from: null, effective_to: null })]);
    const document = overlay.documents![0]!;
    expect(overlay.evidence[0]).toMatchObject({ document_id: document.document_id, quotation: 'Annual fee INR500 plus applicable taxes.', locator: null });
    expect(overlay.sourced_claims![0]).toMatchObject({ document_id: document.document_id, checked_at: checkedAt, effective_from: null, effective_to: null });
    expect(() => convertHdfcRecord(reportRecord({ evidence: [evidence('fees_and_charges.annual_fee_inr', 500, { sourceUrl: 'https://www.hdfc.bank.in/undeclared-page' })] }))).toThrow(/officialSources/);
  });

  it('retains repeated sourced notes independently rather than overwriting them', () => {
    const overlay = convertHdfcRecord(reportRecord({ evidence: [evidence('audit_and_evidence.notes', ['First restriction.']), evidence('audit_and_evidence.notes', ['Second restriction.'])] }));
    expect(overlay.sourced_claims!.map((claim) => JSON.parse(claim.reported_value_json!))).toEqual([['First restriction.'], ['Second restriction.']]);
    expect(new Set(overlay.sourced_claims!.map((claim) => claim.claim_id)).size).toBe(2);
    const detail = enrichCard({ ...cards[0]!, id: overlay.cardId }, [overlay]);
    expect(detail.audit_and_evidence.sourced_claims!.map((claim) => JSON.parse(claim.reported_value_json!))).toEqual([['First restriction.'], ['Second restriction.']]);
    expect(detail.audit_and_evidence.notes).toEqual(expect.arrayContaining(overlay.notes));
  });

  it('keeps unresolved identities evidence-free and never uses a homepage as fee evidence', () => {
    const unresolved = convertHdfcRecord(reportRecord({ evidence: [], gaps: ['Exact product identity not established; do not substitute another variant.'], officialSources: [{ url: 'https://www.hdfc.bank.in/', title: 'Official homepage' }] }));
    expect(unresolved.evidence).toEqual([]);
    expect(unresolved.research_gaps).toContainEqual(expect.objectContaining({ topic: 'Exact catalog identity unresolved', status: 'unavailable', paths: expect.arrayContaining(['identity.status', 'fees_and_charges.annual_fee_inr']) }));
    const homepage = convertHdfcRecord(reportRecord({ officialSources: [{ url: 'https://www.hdfc.bank.in/', title: 'Official homepage' }], evidence: [evidence('fees_and_charges.annual_fee_inr', 0, { sourceUrl: 'https://www.hdfc.bank.in/' })] }));
    expect(homepage.evidence).toEqual([]);
    expect(homepage.sourced_claims![0]!.status).toBe('unmapped');
  });

  it('does not promote future or superseded values into current evidence', () => {
    const overlay = convertHdfcRecord(reportRecord({ evidence: [
      evidence('fees_and_charges.annual_fee_inr', 1000, { effective_from: '2027-01-01', quote: 'From 1 January 2027 the annual fee is INR1000.' }),
      evidence('rewards.base_earn_points', 5, { effective_to: '2026-11-30', quote: 'Offer ended 30 November 2026.' }),
    ] }));
    expect(overlay.evidence).toEqual([]);
    expect(overlay.sourced_claims![0]).toMatchObject({ status: 'unmapped', effective_from: '2027-01-01', reported_value_json: '1000' });
    expect(overlay.sourced_claims![1]).toMatchObject({ status: 'superseded', effective_to: '2026-11-30' });
    expect(overlay.research_gaps!.every((gap) => gap.status === 'unavailable')).toBe(true);
  });

  it('honors declared document-effective dates and preserves the individual source-check date', () => {
    const overlay = convertHdfcRecord(reportRecord({
      officialSources: [{ url: source, title: 'Future fee notice', checkedAt: '2026-12-28', effective_from: '2027-01-01' }],
      evidence: [evidence('fees_and_charges.annual_fee_inr', 1000, { checkedAt: '2026-12-28' })],
    }));
    expect(overlay.evidence).toEqual([]);
    expect(overlay.documents![0]).toMatchObject({ checked_at: '2026-12-28', effective_from: '2027-01-01' });
    expect(overlay.sourced_claims![0]).toMatchObject({ checked_at: '2026-12-28', effective_from: '2027-01-01', status: 'unmapped' });
  });

  it('retains prose-only future dates without inventing an effective date or current fact', () => {
    const overlay = convertHdfcRecord(reportRecord({ evidence: [
      evidence('fees_and_charges.annual_fee_inr', 1000, { quote: 'Annual fee INR1000 effective from 1 January 2027.' }),
    ] }));
    expect(overlay.evidence).toEqual([]);
    expect(overlay.sourced_claims![0]).toMatchObject({ status: 'unmapped', effective_from: null, quotation: 'Annual fee INR1000 effective from 1 January 2027.' });
    const card = { ...cards[0]!, id: overlay.cardId };
    expect(enrichCard(card, [overlay]).fees_and_charges.annual_fee_inr).toBeNull();
  });

  it('keeps conflicting fees unknown without suppressing unrelated supported facts', () => {
    const conflict = { paths: ['fees_and_charges.annual_fee_inr'], topic: 'Annual fee conflict', detail: 'Product says INR500; MITC says INR1000; unresolved.', sources: [source] };
    const overlay = convertHdfcRecord(reportRecord({ conflicts: [conflict], evidence: [evidence('fees_and_charges.annual_fee_inr', 500), evidence('identity.is_contactless', true, { quote: 'Enabled for contactless payments.' })] }));
    expect(overlay.evidence.find((item) => item.path === 'fees_and_charges.annual_fee_inr')!.status).toBe('conflicting');
    expect(overlay.evidence.find((item) => item.path === 'identity.is_contactless')!.status).toBe('supported');
    expect(overlay.research_gaps!.some((gap) => gap.topic === conflict.topic && JSON.stringify(JSON.parse(gap.reason).paths) === JSON.stringify(conflict.paths))).toBe(true);
    const card = { ...cards[0]!, id: overlay.cardId };
    expect(enrichCard(card, [overlay]).fees_and_charges.annual_fee_inr).toBeNull();
  });

  it('does not treat strict income thresholds or analysis scores as issuer scalar facts', () => {
    const overlay = convertHdfcRecord(reportRecord({ evidence: [
      evidence('eligibility_and_application.min_income_salaried_monthly_inr', 100000, { quote: 'Net Monthly Income >Rs1,00,000' }),
      evidence('audit_and_evidence.confidence_score', 99, { quote: 'Researcher confidence score.' }),
    ], analysis: { assumptions: ['Example annual spend INR500000'] } }));
    expect(overlay.evidence).toEqual([]);
    expect(overlay.sourced_claims!.every((claim) => claim.status === 'unmapped')).toBe(true);
    expect(overlay.research_gaps!.every((gap) => gap.status === 'calculation_unsupported')).toBe(true);
    expect(JSON.stringify(overlay)).not.toContain('Example annual spend INR500000');
  });

  it('preserves attacker-host claims as untrusted provenance and never as active apply URLs', () => {
    for (const host of ['attacker.example', 'www.hdfc.bank.in.attacker.example', 'hdfc.bank.in.evil.example']) {
      const attackerUrl = `https://${host}/card`;
      const overlay = convertHdfcRecord(reportRecord({
        officialSources: [{ url: attackerUrl, title: 'Claimed official terms' }],
        evidence: [evidence('fees_and_charges.annual_fee_inr', 0, { sourceUrl: attackerUrl }), evidence('eligibility_and_application.official_apply_url', attackerUrl, { sourceUrl: attackerUrl })],
      }));
      expect(overlay.evidence).toEqual([]);
      expect(overlay.sourced_claims!.every((claim) => claim.status === 'unmapped' && claim.reason?.includes('Untrusted'))).toBe(true);
      expect(overlay.sourced_claims![0]).toMatchObject({ source_url: attackerUrl, reported_value_json: '0' });
      const detail = enrichCard({ ...cards[0]!, id: overlay.cardId }, [overlay]);
      expect(detail.fees_and_charges.annual_fee_inr).toBeNull();
      expect(detail.eligibility_and_application.official_apply_url).toBeNull();
    }
    const target = convertHdfcRecord(reportRecord({ evidence: [evidence('eligibility_and_application.official_apply_url', 'https://attacker.example/apply')] }));
    expect(target.evidence).toEqual([]);
    expect(target.sourced_claims![0]!.status).toBe('unmapped');
  });

  it('does not let an unapproved source manufacture a conflict with an independently approved fact', () => {
    const attackerUrl = 'https://attacker.example/card';
    const overlay = convertHdfcRecord(reportRecord({
      officialSources: [{ url: source, title: 'Official terms' }, { url: attackerUrl, title: 'Unapproved claim' }],
      evidence: [evidence('fees_and_charges.annual_fee_inr', 500), evidence('fees_and_charges.annual_fee_inr', 0, { sourceUrl: attackerUrl })],
    }));
    expect(overlay.evidence).toEqual([expect.objectContaining({ value: 500, status: 'supported', sourceUrl: source })]);
    expect(overlay.sourced_claims![1]!.status).toBe('unmapped');
    expect(enrichCard({ ...cards[0]!, id: overlay.cardId }, [overlay]).fees_and_charges.annual_fee_inr).toBe(500);
  });

  it('limits reviewed partner hosts to the matching card and partner facts', () => {
    const partnerUrl = 'https://www.marriott.com/credit-cards/india-credit-cards.mi';
    const matching = convertHdfcRecord(reportRecord({ cardId: 'hdfc-marriott-bonvoy-credit-card', officialSources: [{ url: partnerUrl, title: 'Marriott official card overview' }], evidence: [
      evidence('audit_and_evidence.co_brand_url', partnerUrl, { sourceUrl: partnerUrl }),
      evidence('fees_and_charges.annual_fee_inr', 0, { sourceUrl: partnerUrl }),
    ] }));
    expect(matching.evidence.map((item) => item.path)).toEqual(['audit_and_evidence.co_brand_url']);
    expect(matching.sourced_claims![1]!.status).toBe('unmapped');
    const unrelated = convertHdfcRecord(reportRecord({ officialSources: [{ url: partnerUrl, title: 'Marriott overview' }], evidence: [evidence('audit_and_evidence.co_brand_url', partnerUrl, { sourceUrl: partnerUrl })] }));
    expect(unrelated.evidence).toEqual([]);
  });

  it('quarantines unknown private metadata at every envelope instead of copying it to public notes', () => {
    const marker = 'PRIVATE_EXTENSION_SENTINEL';
    const input = reportRecord({
      privateNotes: marker, analysis: { privateNotes: marker },
      officialSources: [{ url: source, title: 'Official terms', privateNotes: marker }],
      evidence: [evidence('fees_and_charges.annual_fee_inr', 500, { privateNotes: marker }), evidence('unknown.rule', { publicRule: '70% booking price' }, { privateNotes: marker })],
      gaps: [{ topic: 'Public gap', reason: 'Redemption cap is unavailable.', privateNotes: marker }],
      conflicts: [{ topic: 'Public conflict', paths: ['rewards.points_expiry_months'], detail: 'Expiry wording differs.', privateNotes: marker }],
    });
    const before = JSON.stringify(input);
    const overlay = convertHdfcRecord(input, { privateNotes: marker });
    expect(JSON.stringify(overlay)).not.toContain(marker);
    expect(JSON.stringify(input)).toBe(before);
    expect(overlay.sourced_claims![1]!.reported_value_json).toBe('{"publicRule":"70% booking price"}');
    expect(overlay.research_gaps!.some((gap) => gap.reason.includes('Expiry wording differs.'))).toBe(true);
  });

  it('rejects credentials and sensitive query values before publication without echoing them', () => {
    const privateValue = 'PRIVATE_URL_SENTINEL';
    for (const url of [`https://user:${privateValue}@www.hdfc.bank.in/card`, `${source}?token=${privateValue}`, `${source}?source=${privateValue}`]) {
      expect(() => convertHdfcRecord(reportRecord({ evidence: [evidence('eligibility_and_application.official_apply_url', url)] }))).toThrow(/not publishable/);
    }
    const overlay = convertHdfcRecord(reportRecord({ privateUrl: `${source}?token=${privateValue}` }));
    expect(JSON.stringify(overlay)).not.toContain(privateValue);
  });

  it('rejects control-separated URL queries and fragments without exposing their values', () => {
    const marker = 'PRIVATE_CONTROL_SENTINEL';
    for (const control of ['\n', '\t', '\r', '\r\n']) {
      for (const suffix of [`?token=${marker}`, `#${marker}`]) {
        const unsafe = `${source}${control}${suffix}`;
        for (const input of [
          reportRecord({ officialSources: [{ url: unsafe, title: 'Official terms' }], evidence: [] }),
          reportRecord({ evidence: [evidence('eligibility_and_application.official_apply_url', unsafe)] }),
          reportRecord({ evidence: [evidence('fees_and_charges.annual_fee_inr', 500, { sourceUrl: unsafe })], officialSources: [{ url: unsafe, title: 'Official terms' }] }),
          reportRecord({ evidence: [evidence('fees_and_charges.annual_fee_inr', 500, { quote: `See ${unsafe} for terms.` })] }),
          reportRecord({ evidence: [evidence('rewards.base_earn_raw', `See ${unsafe} for terms.`)] }),
        ]) {
          let message = '';
          try { convertHdfcRecord(input); } catch (error) { message = (error as Error).message; }
          expect(message).toContain('not publishable');
          expect(message).not.toContain(marker);
        }
      }
    }
  });

  it('retains benign multiline quotation and value prose, including a public URL on its own line', () => {
    const quote = `Annual fee INR500.\nSource: ${source}\nTerms apply.\tTaxes are extra.`;
    const value = 'Earn points on eligible spending.\r\nSeparate exclusions apply.';
    const overlay = convertHdfcRecord(reportRecord({ evidence: [
      evidence('fees_and_charges.annual_fee_inr', 500, { quote }),
      evidence('rewards.base_earn_raw', value, { quote }),
    ] }));
    expect(overlay.evidence.map((item) => item.value)).toEqual([500, value]);
    expect(overlay.sourced_claims!.map((claim) => claim.quotation)).toEqual([quote, quote]);
  });

  it('preserves overlapping Marriott claims without choosing a value based on overlay order', () => {
    const previous: ResearchOverlay = { cardId: 'hdfc-marriott-bonvoy-credit-card', category: 'hotel_loyalty_credit', checkedAt,
      sources: [{ url: source, title: 'Earlier official terms' }], evidence: [{ path: 'rewards.base_earn_raw', value: 'Earlier wording', sourceUrl: source }], notes: [] };
    const overlay = convertHdfcRecord(reportRecord({ cardId: previous.cardId, evidence: [evidence('rewards.base_earn_raw', 'Reviewed wording', { quote: 'Reviewed wording' })] }), {}, [previous]);
    const card = cards.find((item) => item.id === previous.cardId)!;
    expect(enrichCard(card, [previous, overlay]).rewards.base_earn_raw).toBeNull();
    expect(enrichCard(card, [overlay, previous]).rewards.base_earn_raw).toBeNull();
    expect(overlay.sourced_claims![0]!.reported_value_json).toBe(JSON.stringify('Reviewed wording'));
    expect(overlay.research_gaps!.some((gap) => gap.reason.includes('Earlier wording'))).toBe(true);
  });
});

describe('recoverable HDFC publication', () => {
  it('rolls back the entire owned generation after a later replacement fails, leaving unrelated overlays intact', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hdfc-publication-'));
    try {
      const overlays = buildHdfcOverlays(completeFixture(), cards);
      const original = new Map<string, string>();
      for (const overlay of overlays.slice(1)) {
        const name = `${overlay.cardId}.json`;
        const bytes = `original bytes for ${overlay.cardId}\n`;
        writeFileSync(join(dir, name), bytes);
        original.set(name, bytes);
      }
      writeFileSync(join(dir, 'hotel_loyalty_credit.json'), 'unrelated-overlay');
      let installed = 0;
      const interrupt: typeof renameSync = (from, to) => {
        if (String(from).includes(`${join('next', '')}`) && ++installed === 3) throw new Error('simulated publication interruption');
        renameSync(from, to);
      };
      expect(() => publishHdfcOverlays(overlays, dir, interrupt)).toThrow('simulated publication interruption');
      expect(existsSync(join(dir, `${overlays[0]!.cardId}.json`))).toBe(false);
      for (const [name, bytes] of original) expect(readFileSync(join(dir, name), 'utf8')).toBe(bytes);
      expect(readFileSync(join(dir, 'hotel_loyalty_credit.json'), 'utf8')).toBe('unrelated-overlay');
      expect(readdirSync(dir).some((name) => name.startsWith('.hdfc-import-'))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('keeps complete backups and a journal if rollback fails and refuses to hide them with a new generation', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hdfc-recovery-'));
    try {
      const overlays = buildHdfcOverlays(completeFixture(), cards);
      for (const overlay of overlays) writeFileSync(join(dir, `${overlay.cardId}.json`), `previous:${overlay.cardId}`);
      let installed = 0;
      const interrupt: typeof renameSync = (from, to) => {
        if (String(from).includes(`${join('restore', '')}`)) throw new Error('simulated rollback interruption');
        if (++installed === 2) throw new Error('simulated publication interruption');
        renameSync(from, to);
      };
      expect(() => publishHdfcOverlays(overlays, dir, interrupt)).toThrow(/recovery incomplete/);
      const generation = readdirSync(dir).find((name) => name.startsWith('.hdfc-import-'))!;
      expect(JSON.parse(readFileSync(join(dir, generation, 'generation.json'), 'utf8')).previous).toHaveLength(73);
      for (const overlay of overlays) expect(readFileSync(join(dir, generation, 'previous', `${overlay.cardId}.json`), 'utf8')).toBe(`previous:${overlay.cardId}`);
      expect(() => publishHdfcOverlays(overlays, dir)).toThrow(/unfinished HDFC generation/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('published HDFC overlays', () => {
  it('integrates all 73 generated rows with source references and untouched catalog IDs', () => {
    const dir = resolve('src/data/research');
    const overlays = readdirSync(dir).filter((name) => name.startsWith('hdfc-') && name.endsWith('.json')).map((name) => JSON.parse(readFileSync(resolve(dir, name), 'utf8')) as ResearchOverlay);
    expect(overlays.map((overlay) => overlay.cardId).sort()).toEqual(cards.map((card) => card.id).sort());
    for (const overlay of overlays) {
      expect(validateResearchOverlay(overlay), overlay.cardId).toEqual([]);
      const documents = new Map(overlay.documents!.map((document) => [document.document_id, document]));
      for (const claim of overlay.sourced_claims ?? []) {
        expect(documents.get(claim.document_id!)?.url, `${overlay.cardId}: ${claim.claim_id}`).toBe(claim.source_url);
        expect(overlay.sources.some((item) => item.url === claim.source_url)).toBe(true);
      }
      for (const item of overlay.evidence) expect(documents.get(item.document_id!)?.url).toBe(item.sourceUrl);
    }
    const byId = new Map(overlays.map((overlay) => [overlay.cardId, overlay]));
    assertCatalogPreserved(cards, cards.map((card) => ({ ...card, detail: enrichCard(card, [byId.get(card.id)!]) })));
  });
});
