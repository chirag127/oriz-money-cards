import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { planCardResearch, type ResearchManifest } from '../../scripts/plan-card-research.ts';
import type { ResearchOverlay } from '@/lib/cards/research';
import type { CardDoc } from '@/lib/cards/types';

const failures = vi.hoisted(() => ({ write: false, publish: false }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return {
    ...actual,
    writeFileSync: (...args: Parameters<typeof actual.writeFileSync>) => {
      if (failures.write && typeof args[0] === 'number') throw new Error('Simulated staging write failure');
      return actual.writeFileSync(...args);
    },
    renameSync: (...args: Parameters<typeof actual.renameSync>) => {
      if (failures.publish) throw new Error('Simulated atomic publish failure');
      return actual.renameSync(...args);
    },
  };
});

const temporaryDirs: string[] = [];
afterEach(() => {
  failures.write = false;
  failures.publish = false;
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function card(id: string, issuerId = 'hdfc-bank', issuerName = 'HDFC Bank'): CardDoc {
  return {
    id, name: `Public ${id}`, issuerId, issuerName,
    issuerKind: null, type: 'credit', networks: [], tier: null, coBrand: null, status: 'unknown',
    confidence: 'low', lastVerified: null, origin: 'legacy', filledFromLegacy: false,
    fees: { joiningInr: null, annualInr: null, waiverSpendInr: null, waiverText: null, forexPct: null, addOnInr: null },
    interest: { monthlyPct: null, annualPct: null },
    rewards: { currency: null, program: null, basePct: null, baseText: null, rates: [], pointValueInr: null,
      welcome: null, welcomeValueInr: null, milestones: [], expiry: null },
    lounge: { domestic: null, international: null, railway: null, programs: [], notes: [] },
    eligibility: { minIncomeInr: null, minAge: null, maxAge: null, minCreditScore: null, notes: [] },
    features: { contactless: null, upi: null, international: null }, insurance: [], benefits: [],
    links: { product: 'https://bank.example/cards/public?tracking=not-for-query#fragment', apply: null, mitc: null, kfs: null },
    sources: ['https://localhost/private', 'https://127.0.0.1/private'], summary: null, bestFor: [],
  };
}

function fixture(cards: CardDoc[] = [card('sample-card')]) {
  const root = fs.mkdtempSync(join(tmpdir(), 'cards-research-plan-'));
  temporaryDirs.push(root);
  const cardsDir = join(root, 'cards');
  const researchDir = join(root, 'research');
  const outputDir = join(root, 'output');
  fs.mkdirSync(cardsDir);
  fs.mkdirSync(researchDir);
  fs.writeFileSync(join(cardsDir, 'catalog.json'), JSON.stringify(cards));
  return { cardsDir, researchDir, outputDir, batchSize: 1 };
}

function readManifest(outputDir: string): ResearchManifest {
  return JSON.parse(fs.readFileSync(join(outputDir, 'manifest.json'), 'utf8')) as ResearchManifest;
}

function saveManifest(outputDir: string, manifest: ResearchManifest): void {
  fs.writeFileSync(join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

describe('offline card research preparation', () => {
  it('preserves source identities and generates deterministic bounded issuer batches with HDFC first', () => {
    const cards = [card('z-card'), card('a-card'), card('b-card', 'alpha-bank', 'Alpha Bank')];
    const options = fixture(cards);
    const overlay: ResearchOverlay = {
      cardId: 'a-card', category: 'core_credit_entry', checkedAt: '2026-12-29',
      sources: [{ url: 'https://bank.example/terms', title: 'Official annual fee terms' }],
      evidence: [{ path: 'fees_and_charges.annual_fee_inr', value: 0, sourceUrl: 'https://bank.example/terms' }],
      notes: ['Only this annual fee field has existing evidence.'],
    };
    fs.writeFileSync(join(options.researchDir, 'annual-fee.json'), JSON.stringify(overlay));
    const first = planCardResearch(options);
    const firstBytes = fs.readFileSync(first.manifestPath, 'utf8');
    const manifest = readManifest(options.outputDir);
    expect(first.newIds).toEqual(['a-card', 'b-card', 'z-card']);
    expect(first.retiredIds).toEqual([]);
    expect(manifest.method).toBe('official-source');
    expect(manifest.issuerPriority).toBe('hdfc-first');
    expect(manifest.currentIds).toEqual(['a-card', 'b-card', 'z-card']);
    expect(manifest.tasks.map(({ id, issuerId, issuerName, name }) => ({ id, issuerId, issuerName, name })))
      .toEqual([...cards].sort((a, b) => a.id < b.id ? -1 : 1)
        .map(({ id, issuerId, issuerName, name }) => ({ id, issuerId, issuerName, name })));
    expect(manifest.batches).toEqual([
      { issuerId: 'hdfc-bank', issuerName: 'HDFC Bank', batch: 1, taskIds: ['a-card'] },
      { issuerId: 'hdfc-bank', issuerName: 'HDFC Bank', batch: 2, taskIds: ['z-card'] },
      { issuerId: 'alpha-bank', issuerName: 'Alpha Bank', batch: 1, taskIds: ['b-card'] },
    ]);
    const task = manifest.tasks.find(({ id }) => id === 'a-card')!;
    expect(task).toMatchObject({ schemaVersion: '1.0.0', status: 'pending',
      providerAccess: 'provider-access-unverified', retryCount: 0, result: null, method: 'official-source' });
    expect(task.coverage.domains.map(({ domain }) => domain)).toEqual([
      'identity', 'fees_and_charges', 'limits_and_non_credit_fields', 'category_rates', 'benefits_catalog',
      'valuation_model', 'rewards', 'lounge_access', 'lifestyle_and_perks', 'insurance_and_protection',
      'exclusions', 'operational_and_friction', 'eligibility_and_application', 'audit_and_evidence',
    ]);
    const fees = task.coverage.domains.find(({ domain }) => domain === 'fees_and_charges')!;
    expect(fees.populatedPaths).toContain('fees_and_charges.annual_fee_inr');
    expect(fees.officialEvidencePaths).toContain('fees_and_charges.annual_fee_inr');
    expect(fees.unknownPaths).toContain('fees_and_charges.joining_fee_inr');
    expect(task.coverage.existingOverlayEvidence).toEqual([overlay]);
    expect(task.officialSourceCandidates.map(({ url }) => url)).toEqual([
      'https://bank.example/cards/public?tracking=not-for-query#fragment', 'https://bank.example/terms',
    ]);
    expect(task.query).toContain('https://bank.example/terms');
    expect(task.query).toContain('Never request, include, upload or infer private user data');
    expect(task.query).not.toContain('tracking=');
    expect(task.query).not.toContain('#fragment');
    expect(task.query).not.toContain('localhost');
    expect(task.query).not.toContain('127.0.0.1');
    fs.writeFileSync(join(options.cardsDir, 'catalog.json'), JSON.stringify([...cards].reverse()));
    const rerun = planCardResearch(options);
    expect(rerun.newIds).toEqual([]);
    expect(fs.readFileSync(rerun.manifestPath, 'utf8')).toBe(firstBytes);
  });

  it('groups legacy issuer names by issuerId without changing identities or saved progress on deterministic reruns', () => {
    const cards = [
      card('z-amex-card', 'american-express', 'American Express'),
      card('a-amex-card', 'american-express', 'American Express Banking Corp.'),
      card('india-card', 'american-express-india', 'American Express'),
    ];
    const options = fixture(cards);
    const catalogPath = join(options.cardsDir, 'catalog.json');
    const originalBytes = fs.readFileSync(catalogPath, 'utf8');
    const first = planCardResearch(options);
    const manifest = readManifest(options.outputDir);
    expect(first.newIds).toEqual(['a-amex-card', 'india-card', 'z-amex-card']);
    expect(manifest.tasks.map(({ id, issuerId, issuerName, name }) => ({ id, issuerId, issuerName, name })))
      .toEqual([...cards].sort((a, b) => a.id < b.id ? -1 : 1)
        .map(({ id, issuerId, issuerName, name }) => ({ id, issuerId, issuerName, name })));
    for (const { id, issuerId, issuerName, name } of cards) {
      expect(manifest.tasks.find((task) => task.id === id)!.query)
        .toContain(`Public card identity: ${JSON.stringify({ id, issuerId, issuerName, name })}`);
    }
    expect(manifest.batches).toEqual([
      { issuerId: 'american-express', issuerName: 'American Express', batch: 1, taskIds: ['a-amex-card'] },
      { issuerId: 'american-express', issuerName: 'American Express', batch: 2, taskIds: ['z-amex-card'] },
      { issuerId: 'american-express-india', issuerName: 'American Express', batch: 1, taskIds: ['india-card'] },
    ]);
    expect(fs.readFileSync(catalogPath, 'utf8')).toBe(originalBytes);
    const completed = manifest.tasks.find(({ id }) => id === 'a-amex-card')!;
    completed.status = 'completed';
    completed.providerAccess = 'provider-access-confirmed';
    completed.retryCount = 2;
    completed.result = { note: 'Existing completed public review' };
    completed.reviewerNotes = 'Preserve this local progress.';
    manifest.localMetadata = { owner: 'local-review' };
    saveManifest(options.outputDir, manifest);
    const savedBytes = fs.readFileSync(first.manifestPath, 'utf8');
    const reversedBytes = JSON.stringify([...cards].reverse());
    fs.writeFileSync(catalogPath, reversedBytes);
    for (let run = 0; run < 2; run += 1) {
      const rerun = planCardResearch(options);
      expect(rerun.newIds).toEqual([]);
      expect(rerun.retiredIds).toEqual([]);
      expect(fs.readFileSync(rerun.manifestPath, 'utf8')).toBe(savedBytes);
      expect(fs.readFileSync(catalogPath, 'utf8')).toBe(reversedBytes);
    }
  });

  it.each(['../escaped', '..\\escaped', 'a/b', 'a\\b', '/absolute', 'C:\\absolute'])
    ('rejects malicious card IDs before creating output: %s', (id) => {
      const options = fixture([card(id)]);
      expect(() => planCardResearch(options)).toThrow(/unsafe|invalid.*ID/i);
      expect(fs.existsSync(options.outputDir)).toBe(false);
      expect(fs.existsSync(join(options.cardsDir, '..', 'escaped.json'))).toBe(false);
    });

  it('rejects a malicious saved task identity without replacing prior progress', () => {
    const options = fixture();
    planCardResearch(options);
    const previous = readManifest(options.outputDir);
    previous.tasks[0]!.id = '../escaped';
    saveManifest(options.outputDir, previous);
    const bytes = fs.readFileSync(join(options.outputDir, 'manifest.json'), 'utf8');
    expect(() => planCardResearch(options)).toThrow(/Unsafe id/);
    expect(fs.readFileSync(join(options.outputDir, 'manifest.json'), 'utf8')).toBe(bytes);
  });

  it('retains completed progress and extensions while reporting new and retired IDs', () => {
    const options = fixture([card('completed-card'), card('retired-card')]);
    planCardResearch(options);
    const previous = readManifest(options.outputDir);
    for (const task of previous.tasks) {
      task.status = 'completed';
      task.retryCount = 2;
      task.result = { publicEvidence: [{ path: 'fees_and_charges.annual_fee_inr', value: 0 }], remaining: ['eligibility'] };
      task.reviewerNotes = 'Preserve this local progress.';
    }
    previous.tasks[0]!.providerAccess = 'provider-access-confirmed';
    previous.localMetadata = { owner: 'local-review' };
    saveManifest(options.outputDir, previous);
    fs.writeFileSync(join(options.cardsDir, 'catalog.json'), JSON.stringify([card('new-card'), card('completed-card')]));
    const report = planCardResearch(options);
    const next = readManifest(options.outputDir);
    expect(report.newIds).toEqual(['new-card']);
    expect(report.retiredIds).toEqual(['retired-card']);
    expect(next.currentIds).toEqual(['completed-card', 'new-card']);
    expect(next.tasks.filter(({ id }) => id !== 'new-card')).toEqual(previous.tasks);
    expect(next.localMetadata).toEqual(previous.localMetadata);
    expect(next.batches.flatMap(({ taskIds }) => taskIds)).toEqual(['completed-card', 'new-card']);
    expect(next.tasks.find(({ id }) => id === 'new-card')).toMatchObject({ status: 'pending', retryCount: 0, result: null });
    const repeat = planCardResearch(options);
    expect(repeat.newIds).toEqual([]);
    expect(repeat.retiredIds).toEqual(['retired-card']);
  });

  it.each(['name', 'issuerId', 'issuerName'] as const)('detects %s mismatch without overwriting a saved task', (key) => {
    const options = fixture();
    planCardResearch(options);
    const path = join(options.outputDir, 'manifest.json');
    const bytes = fs.readFileSync(path, 'utf8');
    fs.writeFileSync(join(options.cardsDir, 'catalog.json'), JSON.stringify([{ ...card('sample-card'), [key]: 'different-identity' }]));
    expect(() => planCardResearch(options)).toThrow(/Identity mismatch/);
    expect(fs.readFileSync(path, 'utf8')).toBe(bytes);
  });

  it.each(['write', 'publish'] as const)('keeps the previous manifest intact on a failed %s', (failure) => {
    const options = fixture();
    planCardResearch(options);
    const previous = readManifest(options.outputDir);
    previous.tasks[0]!.status = 'completed';
    previous.tasks[0]!.result = { note: 'Existing completed public review' };
    saveManifest(options.outputDir, previous);
    const path = join(options.outputDir, 'manifest.json');
    const bytes = fs.readFileSync(path, 'utf8');
    fs.writeFileSync(join(options.cardsDir, 'catalog.json'), JSON.stringify([card('sample-card'), card('new-card')]));
    failures[failure] = true;
    expect(() => planCardResearch(options)).toThrow(/Simulated/);
    expect(fs.readFileSync(path, 'utf8')).toBe(bytes);
    expect(readManifest(options.outputDir).tasks[0]!.result).toEqual(previous.tasks[0]!.result);
    expect(fs.readdirSync(options.outputDir)).toEqual(['manifest.json']);
  });

  it('ignores an interrupted staging publish and resumes from the committed manifest', () => {
    const options = fixture();
    planCardResearch(options);
    const previous = readManifest(options.outputDir);
    previous.tasks[0]!.status = 'completed';
    previous.tasks[0]!.result = { note: 'Keep the committed result' };
    saveManifest(options.outputDir, previous);
    const abandoned = join(options.outputDir, '.manifest-interrupted');
    fs.mkdirSync(abandoned);
    fs.writeFileSync(join(abandoned, 'manifest.json'), '{"incomplete":');
    const report = planCardResearch(options);
    expect(report.newIds).toEqual([]);
    expect(readManifest(options.outputDir).tasks[0]).toEqual(previous.tasks[0]);
    expect(fs.readFileSync(join(abandoned, 'manifest.json'), 'utf8')).toBe('{"incomplete":');
  });
});
