import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { buildData } from '../../scripts/build-data.ts';
import { createDossierCoverage, type ResearchDossier } from '../../src/lib/cards/research-dossier.ts';

const card = {
  id: 'synthetic-card',
  name: 'Synthetic Card',
  issuerId: 'synthetic',
  issuerName: 'Synthetic',
  type: 'credit',
  networks: [],
  status: 'active',
  confidence: 'low',
  fees: { joiningInr: null, annualInr: null, waiverSpendInr: null, forexPct: null },
  interest: { monthlyPct: null },
  rewards: { basePct: null, rates: [], pointValueInr: null, currency: null },
  lounge: { domestic: null, international: null, railway: null },
  features: { upi: null },
  eligibility: { minIncomeInr: null },
};

it('runs the build-data CLI from the supplied working directory', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-cli-'));
  try {
    const source = join(dir, 'src/data/cards');
    mkdirSync(source, { recursive: true });
    writeFileSync(join(source, 'synthetic.json'), JSON.stringify([card]));
    const script = fileURLToPath(new URL('../../scripts/build-data.ts', import.meta.url));
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [script], { cwd: dir });
    expect(stderr).toBe('');
    expect(stdout).toMatch(/^build-data: wrote 1 cards \(\d+\.\d KB index\) across 1 issuers\.\r?\n$/);
    const output = join(dir, 'src/public/money/cards/data');
    expect(JSON.parse(readFileSync(join(output, 'index.json'), 'utf8')).cards[0].id).toBe(card.id);
    expect(JSON.parse(readFileSync(join(output, 'cards/synthetic.json'), 'utf8'))[0].id).toBe(card.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function isolatedFixture() {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'cards-isolated-'));
  const root = join(dir, 'project');
  const cards = join(root, 'src/data/cards');
  const research = join(root, 'src/data/research');
  const canonical = join(root, 'src/public/money/cards/data');
  mkdirSync(cards, { recursive: true });
  mkdirSync(research, { recursive: true });
  mkdirSync(join(canonical, 'cards'), { recursive: true });
  writeFileSync(join(canonical, 'index.json'), '{"previous":true}\n');
  writeFileSync(join(canonical, 'cards/old.json'), '["previous"]\n');
  writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([{
    ...card,
    fees: { ...card.fees, annualInr: 0 },
    rewards: { ...card.rewards, basePct: 0, baseText: 'One point per 100 rupees' },
    features: { ...card.features, upi: false },
  }]));
  const sourceUrl = 'https://bank.example/card';
  writeFileSync(join(research, 'synthetic.json'), JSON.stringify({
    cardId: card.id, category: 'core_credit_entry', checkedAt: '2026-12-29',
    sources: [{ url: sourceUrl, title: 'Official product terms' }],
    evidence: [
      { path: 'lounge_access.domestic_airport.enabled', value: false, sourceUrl },
      { path: 'lounge_access.domestic_airport.visits_count', value: 0, sourceUrl },
      { path: 'lounge_access.domestic_airport.period', value: 'calendar_quarter', sourceUrl },
      { path: 'lounge_access.domestic_airport.spend_condition_inr', value: 0, sourceUrl },
      { path: 'lounge_access.domestic_airport.spend_condition_period', value: 'previous_calendar_quarter', sourceUrl },
      { path: 'lounge_access.domestic_airport.visits_unlimited', value: false, sourceUrl },
    ],
    notes: [],
  }));
  return { dir, root, cards, canonical, output: join(dir, 'isolated') };
}

it('generates the full consumer payload in an isolated directory without touching canonical data', () => {
  const fixture = isolatedFixture();
  try {
    const { root, canonical, output } = fixture;
    const previousIndex = readFileSync(join(canonical, 'index.json'));
    const previousIssuer = readFileSync(join(canonical, 'cards/old.json'));
    expect(buildData(root, undefined, { outputDir: output })).toMatchObject({ count: 1, issuers: 1 });
    const index = JSON.parse(readFileSync(join(output, 'index.json'), 'utf8'));
    expect(index.count).toBe(1);
    expect(index.cards[0]).toMatchObject({
      id: card.id, annualInr: 0, basePct: 0, upi: false,
      rewardText: 'One point per 100 rupees', loungeDomestic: 0,
      loungeDetails: { domestic: {
        enabled: false, visits_count: 0, period: 'calendar_quarter', spend_condition_inr: 0,
        spend_condition_period: 'previous_calendar_quarter', visits_unlimited: false,
      } },
    });
    const issuer = JSON.parse(readFileSync(join(output, 'cards/synthetic.json'), 'utf8'));
    const detail = JSON.parse(readFileSync(join(output, `details/synthetic/${card.id}.json`), 'utf8'));
    expect(issuer[0].id).toBe(card.id);
    expect(issuer[0].detail).toEqual(detail);
    expect(detail.lounge_access.domestic_airport.enabled).toBe(false);
    expect(detail.rewards.base_earn_raw).toBe('One point per 100 rupees');
    expect(JSON.parse(readFileSync(join(output, 'banks.json'), 'utf8')).banks[0].cardIds).toEqual([card.id]);
    expect(JSON.parse(readFileSync(join(output, 'queue-full.json'), 'utf8')).count).toBe(1);
    expect(JSON.parse(readFileSync(join(output, 'queue-21.json'), 'utf8')).categories).toBeDefined();
    expect(JSON.parse(readFileSync(join(output, 'research-schema.json'), 'utf8'))).toBeDefined();
    expect(readFileSync(join(canonical, 'index.json'))).toEqual(previousIndex);
    expect(readFileSync(join(canonical, 'cards/old.json'))).toEqual(previousIssuer);
    expect(readdirSync(join(canonical, 'cards'))).toEqual(['old.json']);
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('resolves a relative isolated destination against the supplied project root', () => {
  const fixture = isolatedFixture();
  try {
    buildData(fixture.root, undefined, { outputDir: `..${sep}isolated` });
    expect(JSON.parse(readFileSync(join(fixture.output, 'index.json'), 'utf8')).cards[0].id).toBe(card.id);
    expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('rejects existing, missing-parent and project-overlapping isolated destinations', () => {
  const fixture = isolatedFixture();
  try {
    const { dir, root, output, canonical } = fixture;
    mkdirSync(output);
    writeFileSync(join(output, 'keep.txt'), 'unchanged');
    for (const destination of [
      output, join(dir, 'missing', 'output'), root, join(root, 'src/data/new'),
      join(root, 'src/public/new'), join(canonical, 'new'), join(root, 'out/new'),
      dir,
    ]) expect(() => buildData(root, undefined, { outputDir: destination })).toThrow();
    expect(readFileSync(join(output, 'keep.txt'), 'utf8')).toBe('unchanged');
    expect(existsSync(join(dir, 'missing'))).toBe(false);
    expect(existsSync(join(root, 'src/data/new'))).toBe(false);
    expect(readFileSync(join(canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('rejects links or junctions in source, root and output paths, including before parent traversal', () => {
  const fixture = isolatedFixture();
  try {
    const { dir, root, cards, output } = fixture;
    const link = join(dir, 'link');
    symlinkSync(dir, link, 'junction');
    expect(() => buildData(root, undefined, { outputDir: join(link, 'new') })).toThrow();
    expect(() => buildData(root, undefined, { outputDir: `${link}${sep}..${sep}${join('unused-output')}` })).toThrow();
    expect(() => buildData(join(link, 'project'), undefined, { outputDir: output })).toThrow();
    const destinationLink = join(dir, 'destination-link');
    symlinkSync(root, destinationLink, 'junction');
    expect(() => buildData(root, undefined, { outputDir: destinationLink })).toThrow();
    const otherRoot = join(dir, 'other-project');
    mkdirSync(join(otherRoot, 'src/data'), { recursive: true });
    symlinkSync(cards, join(otherRoot, 'src/data/cards'), 'junction');
    expect(() => buildData(otherRoot, undefined, { outputDir: output })).toThrow();
    const externalPublicData = join(dir, 'external-public-data');
    mkdirSync(externalPublicData);
    const canonical = join(root, 'src/public/money/cards/data');
    renameSync(canonical, join(root, 'src/public/money/cards/old-data'));
    symlinkSync(externalPublicData, canonical, 'junction');
    expect(() => buildData(root, undefined, { outputDir: join(externalPublicData, 'new') })).toThrow();
    expect(existsSync(join(externalPublicData, 'new'))).toBe(false);
    expect(existsSync(output)).toBe(false);
    expect(existsSync(join(dir, 'new'))).toBe(false);
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

if (process.platform === 'win32') {
  it('generates through forward-slash C drive paths without changing canonical data', () => {
    const fixture = isolatedFixture();
    try {
      const root = fixture.root.replaceAll('\\', '/');
      const output = fixture.output.replaceAll('\\', '/');
      expect(output).toMatch(/^C:\//i);
      buildData(root, undefined, { outputDir: output });
      expect(JSON.parse(readFileSync(join(output, 'index.json'), 'utf8')).cards[0]).toMatchObject({ id: card.id, annualInr: 0, upi: false });
      expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('rejects non-native Windows namespaces before accessing a destination', () => {
    const fixture = isolatedFixture();
    try {
      for (const destination of [
        '//server/share/new', '\\\\server\\share\\new', '\\\\?\\C:\\new', '//?/C:/new',
        '\\\\.\\C:\\new', 'D:/new', 'Z:\\new', 'C:new', '/new', '\\new',
      ]) expect(() => buildData(fixture.root, undefined, { outputDir: destination })).toThrow(/native C:/);
      expect(() => buildData('//server/share/project', undefined, { outputDir: fixture.output })).toThrow(/native C:/);
      expect(existsSync(fixture.output)).toBe(false);
      expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('rejects Windows case-insensitive overlaps and alias-prone names', () => {
    const fixture = isolatedFixture();
    try {
      const sourceParent = join(fixture.root, 'src/data').toUpperCase();
      for (const destination of [
        join(sourceParent, 'new'),
        join(fixture.dir, 'isolated.'),
        join(fixture.dir, 'isolated '),
        join(fixture.dir, 'NUL.json'),
      ]) expect(() => buildData(fixture.root, undefined, { outputDir: destination })).toThrow();
      expect(existsSync(join(fixture.root, 'src/data/new'))).toBe(false);
      expect(existsSync(fixture.output)).toBe(false);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });
}

if (process.platform !== 'win32') {
  it('rejects a linked source JSON file before creating isolated output', () => {
    const fixture = isolatedFixture();
    try {
      const source = join(fixture.cards, 'synthetic.json');
      const externalSource = join(fixture.dir, 'external-source.json');
      renameSync(source, externalSource);
      symlinkSync(externalSource, source);
      expect(() => buildData(fixture.root, undefined, { outputDir: fixture.output })).toThrow();
      expect(existsSync(fixture.output)).toBe(false);
      expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });
}

it('does not create an isolated destination when source validation fails', () => {
  const fixture = isolatedFixture();
  try {
    writeFileSync(join(fixture.cards, 'synthetic.json'), '{invalid');
    expect(() => buildData(fixture.root, undefined, { outputDir: fixture.output })).toThrow();
    expect(existsSync(fixture.output)).toBe(false);
    expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('retains a failed isolated generation and refuses to reuse it', () => {
  const fixture = isolatedFixture();
  try {
    const { root, output, canonical } = fixture;
    expect(() => buildData(root, {
      writeFileSync(path, data) {
        if (path.endsWith(`${sep}banks.json`)) throw new Error('Synthetic isolated write failure');
        writeFileSync(path, data);
      },
      renameSync() { throw new Error('Isolated output must never be renamed'); },
    }, { outputDir: output })).toThrow('Synthetic isolated write failure');
    const partial = readFileSync(join(output, 'index.json'));
    expect(JSON.parse(partial.toString('utf8')).cards[0].id).toBe(card.id);
    expect(existsSync(join(output, 'banks.json'))).toBe(false);
    expect(() => buildData(root, undefined, { outputDir: output })).toThrow();
    expect(readFileSync(join(output, 'index.json'))).toEqual(partial);
    expect(readFileSync(join(canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('accepts only the documented isolated output CLI arguments', () => {
  const fixture = isolatedFixture();
  try {
    const script = fileURLToPath(new URL('../../scripts/build-data.ts', import.meta.url));
    const args = [
      ['--output-dir'], ['--output-dir', ''], ['--output-dir', '   '],
      ['--output-dir', '--output-dir'], ['--output-dir', '-x'], ['--output-dir', fixture.output, '--output-dir', fixture.output],
      ['--output-dir', fixture.output, 'extra'], ['--out-dir', fixture.output], ['--unknown'], ['extra'],
    ];
    for (const invalid of args) {
      const result = spawnSync(process.execPath, [script, ...invalid], { cwd: fixture.root, encoding: 'utf8' });
      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe('');
      expect(existsSync(fixture.output)).toBe(false);
      expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
    }
    const result = spawnSync(process.execPath, [script, '--output-dir', fixture.output], { cwd: fixture.root, encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toMatch(/^build-data: wrote 1 cards \(\d+\.\d KB index\) across 1 issuers\.\r?\n$/);
    expect(JSON.parse(readFileSync(join(fixture.output, 'index.json'), 'utf8')).cards[0].id).toBe(card.id);
    expect(readFileSync(join(fixture.canonical, 'index.json'), 'utf8')).toBe('{"previous":true}\n');
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it.each(['write', 'promote', 'success'])('preserves complete generations during %s', (failure) => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-build-'));
  try {
    const source = join(dir, 'src/data/cards');
    const parent = join(dir, 'src/public/money/cards');
    const output = join(parent, 'data');
    mkdirSync(source, { recursive: true });
    mkdirSync(join(output, 'cards'), { recursive: true });
    writeFileSync(join(source, 'synthetic.json'), JSON.stringify([card]));
    writeFileSync(join(output, 'index.json'), '{"previous":true}');
    writeFileSync(join(output, 'cards/old.json'), '["previous"]');
    const build = () => buildData(dir, {
      writeFileSync(path, data) {
        if (failure === 'write' && path.replaceAll('\\', '/').endsWith('/next/cards/synthetic.json')) throw new Error('Synthetic write failure');
        writeFileSync(path, data);
      },
      renameSync(from, to) {
        if (failure === 'promote' && from.replaceAll('\\', '/').endsWith('/next')) throw new Error('Synthetic promotion failure');
        renameSync(from, to);
      },
    });
    if (failure === 'success') {
      build();
      expect(JSON.parse(readFileSync(join(output, 'index.json'), 'utf8')).cards[0].id).toBe(card.id);
      expect(JSON.parse(readFileSync(join(output, 'cards/synthetic.json'), 'utf8'))[0].id).toBe(card.id);
      expect(readdirSync(join(output, 'cards'))).toEqual(['synthetic.json']);
    } else {
      expect(build).toThrow(failure === 'write' ? 'Synthetic write failure' : 'Synthetic promotion failure');
      expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
      expect(readFileSync(join(output, 'cards/old.json'), 'utf8')).toBe('["previous"]');
    }
    expect(readdirSync(parent)).toEqual(['data']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function dossier(cardId: string, sourced = true) {
  const unknown = { value: null, reason: 'Not established.', citations: [] };
  return {
    schema_version: '1.0.0', cardId,
    personal_eligibility: { value: null, reason: 'Personal eligibility is not assessed.' },
    sources: sourced ? [{ id: 'source', kind: 'unofficial', url: 'https://example.com/card', title: 'Card terms', checked_at: '2026-01-01' }] : [],
    coverage: createDossierCoverage(), official_facts: [], unofficial_reports: [],
    benefits: sourced ? [{ benefit_id: 'independent-benefit', name: 'Independent benefit', transfer: unknown, gifting: unknown, resale: unknown }] : [],
    market_observations: [], model_estimates: [], public_employer_offers: [], assets: [],
  };
}

it.each([
  ['card (and any matching dossier)', 'card'],
  ['issuer', 'issuer'],
] as const)('rejects reserved Windows %s components before either output is created', (_component, kind) => {
  const fixture = isolatedFixture();
  try {
    const { root, cards, canonical, output } = fixture;
    const dossierDir = join(root, 'src/data/dossiers');
    mkdirSync(dossierDir, { recursive: true });
    writeFileSync(join(dossierDir, `${card.id}.json`), JSON.stringify(dossier(card.id)));
    mkdirSync(join(canonical, 'dossiers'));
    writeFileSync(join(canonical, 'dossiers/old.json'), '{"previousDossier":true}\n');
    const previousIndex = readFileSync(join(canonical, 'index.json'));
    const previousIssuer = readFileSync(join(canonical, 'cards/old.json'));
    const previousDossier = readFileSync(join(canonical, 'dossiers/old.json'));
    const parent = join(root, 'src/public/money/cards');
    const reserved = [
      'con', 'prn', 'aux', 'nul',
      ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
      ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
    ];
    for (const id of reserved) {
      // Dossier keys must match card IDs, so rejecting a reserved card ID also
      // prevents a reserved dossier filename without creating one on Windows.
      const records = kind === 'card' ? [card, { ...card, id }] : [{ ...card, issuerId: id }];
      writeFileSync(join(cards, 'synthetic.json'), JSON.stringify(records));
      for (const isolated of [false, true]) {
        expect(() => buildData(root, undefined, isolated ? { outputDir: output } : {}))
          .toThrow(`Reserved Windows device name for ${kind} ID: ${id}`);
        expect(existsSync(output)).toBe(false);
        expect(readFileSync(join(canonical, 'index.json'))).toEqual(previousIndex);
        expect(readFileSync(join(canonical, 'cards/old.json'))).toEqual(previousIssuer);
        expect(readFileSync(join(canonical, 'dossiers/old.json'))).toEqual(previousDossier);
        expect(readdirSync(parent)).toEqual(['data']);
      }
    }
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it.each(['card', 'issuer'] as const)('retains slug validation for dotted %s IDs', (kind) => {
  const fixture = isolatedFixture();
  try {
    const { root, cards, canonical, output } = fixture;
    const previousIndex = readFileSync(join(canonical, 'index.json'));
    const previousIssuer = readFileSync(join(canonical, 'cards/old.json'));
    for (const id of ['con.json', 'com1.extra', 'ordinary.json']) {
      const records = kind === 'card' ? [card, { ...card, id }] : [{ ...card, issuerId: id }];
      writeFileSync(join(cards, 'synthetic.json'), JSON.stringify(records));
      for (const isolated of [false, true]) {
        expect(() => buildData(root, undefined, isolated ? { outputDir: output } : {}))
          .toThrow(kind === 'card' ? 'unsafe asset ID' : 'unsafe issuer ID');
        expect(existsSync(output)).toBe(false);
        expect(readFileSync(join(canonical, 'index.json'))).toEqual(previousIndex);
        expect(readFileSync(join(canonical, 'cards/old.json'))).toEqual(previousIssuer);
      }
    }
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it('publishes non-reserved neighboring IDs identically in default and isolated generations', () => {
  const fixture = isolatedFixture();
  try {
    const { root, cards, canonical, output } = fixture;
    const ids = ['con-card', 'con1', 'com0', 'com10', 'lpt0', 'lpt10'];
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([
      card, ...ids.map((id) => ({ ...card, id, issuerId: id })),
    ]));
    const dossierDir = join(root, 'src/data/dossiers');
    mkdirSync(dossierDir, { recursive: true });
    writeFileSync(join(dossierDir, `${card.id}.json`), JSON.stringify(dossier(card.id)));
    writeFileSync(join(dossierDir, 'con-card.json'), JSON.stringify(dossier('con-card')));
    expect(buildData(root)).toMatchObject({ count: ids.length + 1, issuers: ids.length + 1 });
    expect(buildData(root, undefined, { outputDir: output })).toMatchObject({ count: ids.length + 1, issuers: ids.length + 1 });
    for (const path of [
      'index.json', 'banks.json', 'queue-full.json', 'queue-21.json', 'research-schema.json',
      `dossiers/${card.id}.json`, 'dossiers/con-card.json', 'cards/synthetic.json', `details/synthetic/${card.id}.json`,
      ...ids.flatMap((id) => [`cards/${id}.json`, `details/${id}/${id}.json`]),
    ]) expect(readFileSync(join(output, path))).toEqual(readFileSync(join(canonical, path)));
  } finally {
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

it.each(['invalid', 'unknown-card', 'wrong-card-id', 'malformed', 'private-url', 'query-url', 'unapproved-official'])('preserves the previous generation for a %s dossier', (problem) => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-dossier-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    mkdirSync(join(output, 'dossiers'), { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([card]));
    writeFileSync(join(output, 'index.json'), '{"previous":true}');
    writeFileSync(join(output, 'dossiers/old.json'), '{"previous":true}');
    const filename = problem === 'unknown-card' ? 'unknown-card.json' : `${card.id}.json`;
    const fixture = dossier(problem === 'wrong-card-id' ? 'other-card' : problem === 'unknown-card' ? 'unknown-card' : card.id);
    if (problem === 'private-url') fixture.sources[0]!.url = 'https://example.com/account/profile';
    if (problem === 'query-url') fixture.sources[0]!.url = 'https://example.com/card?account=123';
    if (problem === 'unapproved-official') fixture.sources[0]!.kind = 'official';
    const contents = problem === 'malformed' ? '{invalid' : JSON.stringify(problem === 'invalid' ? { cardId: card.id } : fixture);
    writeFileSync(join(dossiers, filename), contents);
    expect(() => buildData(dir)).toThrow(problem === 'unknown-card' ? 'Unknown card dossier' : problem === 'wrong-card-id' ? 'cardId does not match filename' : problem === 'malformed' ? 'Cannot read dossier' : problem === 'private-url' || problem === 'query-url' ? 'URL is not safe for public publication' : problem === 'unapproved-official' ? 'Unapproved official host' : 'Invalid dossier');
    expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
    expect(readFileSync(join(output, 'dossiers/old.json'), 'utf8')).toBe('{"previous":true}');
    expect(readdirSync(join(dir, 'src/public/money/cards'))).toEqual(['data']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each([
  ['source', 'https://www.kotak.bank.in/content/dam/Kotak/graphics/microsites/microsite-t-n-c.pdf'],
  ['source', 'https://KOTAK.BANK.IN./content/dam/kotak/graphics/microsites/%6dicrosite-t-n-c.pdf?download=1'],
  ['source', 'http://www.kotak.com/content/dam/Kotak/graphics/microsites/other/%2e%2e/microsite-t-n-c.pdf'],
  ['asset', 'https://kotak.com/content/dam/Kotak/graphics/microsites/microsite-t-n-c.pdf'],
])('rejects a directly supplied restricted %s document', (kind, url) => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-restricted-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    mkdirSync(output, { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([card]));
    writeFileSync(join(output, 'index.json'), '{"previous":true}');
    const fixture = dossier(card.id);
    if (kind === 'source') fixture.sources[0]!.url = url;
    const unknown = { value: null, reason: 'Not established.' };
    const assets = kind === 'asset' ? [{ id: 'art', kind: 'card_art', asset_url: url, license: unknown, reuse_status: 'unknown', attribution: unknown,
      citation: { source_id: 'source', quotation: unknown, locator: unknown, effective_from: unknown, effective_to: unknown, status: 'unverified' } }] : [];
    writeFileSync(join(dossiers, `${card.id}.json`), JSON.stringify({ ...fixture, assets }));
    expect(() => buildData(dir)).toThrow('URL is not safe for public publication');
    expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('publishes an official source only when the catalog issuer owns its host', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-official-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([{ ...card, issuerId: 'hdfc-bank', issuerName: 'HDFC Bank' }]));
    const fixture = dossier(card.id);
    fixture.sources[0]!.kind = 'official';
    fixture.sources[0]!.url = 'https://www.hdfc.bank.in/cards';
    writeFileSync(join(dossiers, `${card.id}.json`), JSON.stringify(fixture));
    buildData(dir);
    expect(JSON.parse(readFileSync(join(output, `dossiers/${card.id}.json`), 'utf8'))).toEqual(fixture);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('publishes a YouTube video URL with only its public video identifier', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-video-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([card]));
    const fixture = dossier(card.id);
    fixture.sources[0]!.url = 'https://youtube.com/watch?v=abcdefghijk';
    writeFileSync(join(dossiers, `${card.id}.json`), JSON.stringify(fixture));
    buildData(dir);
    expect(JSON.parse(readFileSync(join(output, `dossiers/${card.id}.json`), 'utf8')).sources[0].url).toBe(fixture.sources[0]!.url);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each([true, false])('publishes only sourced dossiers without adding them to catalog payloads (sourced: %s)', (sourced) => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-dossier-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([card]));
    const fixture = dossier(card.id, sourced);
    writeFileSync(join(dossiers, `${card.id}.json`), JSON.stringify(fixture));
    buildData(dir);
    const index = JSON.parse(readFileSync(join(output, 'index.json'), 'utf8'));
    const issuer = JSON.parse(readFileSync(join(output, 'cards/synthetic.json'), 'utf8'));
    expect(index.cards[0]).not.toHaveProperty('dossier');
    expect(issuer[0]).not.toHaveProperty('dossier');
    if (sourced) {
      expect(JSON.parse(readFileSync(join(output, `dossiers/${card.id}.json`), 'utf8'))).toEqual(fixture);
    } else {
      expect(readdirSync(output)).not.toContain('dossiers');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('exports factual values without republishing copied prose or changing retained source evidence', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-public-evidence-'));
  try {
    const cards = join(dir, 'src/data/cards');
    const dossiers = join(dir, 'src/data/dossiers');
    mkdirSync(cards, { recursive: true });
    mkdirSync(dossiers, { recursive: true });
    writeFileSync(join(cards, 'synthetic.json'), JSON.stringify([card]));
    const fixture = dossier(card.id) as ResearchDossier;
    const citation = {
      source_id: 'source', quotation: { value: 'Enjoy a wonderful new way of life!', reason: null },
      locator: { value: 'Marketing heading', reason: null },
      effective_from: { value: null, reason: 'Not stated.' }, effective_to: { value: null, reason: 'Not stated.' },
      status: 'supported',
    } as const;
    fixture.unofficial_reports = [
      { id: 'slogan', domain: 'identity', field_path: { value: 'identity.name', reason: null }, reported_value_json: { value: JSON.stringify(citation.quotation.value), reason: null }, citation },
      { id: 'fee', domain: 'fees_and_charges', field_path: { value: 'fees_and_charges.annual_fee_inr', reason: null }, reported_value_json: { value: '100', reason: null }, citation: { ...citation, quotation: { value: 'Annual fee INR 100', reason: null } } },
    ];
    const raw = JSON.stringify(fixture);
    const sourceFile = join(dossiers, `${card.id}.json`);
    writeFileSync(sourceFile, raw);
    buildData(dir);
    const published = JSON.parse(readFileSync(join(dir, 'src/public/money/cards/data/dossiers', `${card.id}.json`), 'utf8')) as ResearchDossier;
    expect(published.unofficial_reports.map((claim) => claim.id)).toEqual(['fee']);
    expect(published.unofficial_reports[0]!.reported_value_json.value).toBe('100');
    expect(published.unofficial_reports[0]!.citation.quotation.value).toBeNull();
    expect(published.sources).toEqual(fixture.sources);
    expect(JSON.stringify(published)).not.toContain('Enjoy a wonderful new way of life!');
    expect(readFileSync(sourceFile, 'utf8')).toBe(raw);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('keeps the last generated data when a source file cannot be parsed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cards-build-'));
  try {
    const source = join(dir, 'src/data/cards');
    const output = join(dir, 'src/public/money/cards/data');
    mkdirSync(source, { recursive: true });
    mkdirSync(output, { recursive: true });
    writeFileSync(join(source, 'synthetic.json'), '{invalid');
    writeFileSync(join(output, 'index.json'), '{"previous":true}');
    expect(() => buildData(dir)).toThrow();
    expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
