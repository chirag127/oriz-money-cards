import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';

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
    const hook = join(dir, 'inject.mjs');
    writeFileSync(
      hook,
      `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const operation = ${JSON.stringify(failure)};
const write = fs.writeFileSync;
fs.writeFileSync = function(path, ...args) {
  if (operation === 'write' && String(path).replaceAll('\\\\', '/').endsWith('/next/cards/synthetic.json')) throw new Error('Synthetic write failure');
  return write.call(this, path, ...args);
};
const rename = fs.renameSync;
fs.renameSync = function(from, to) {
  if (operation === 'promote' && String(from).replaceAll('\\\\', '/').endsWith('/next')) throw new Error('Synthetic promotion failure');
  return rename.call(this, from, to);
};
syncBuiltinESMExports();`,
    );
    const result = spawnSync(
      process.execPath,
      ['--import', pathToFileURL(hook).href, resolve('scripts/build-data.ts')],
      {
        cwd: dir,
        encoding: 'utf8',
        timeout: 5000,
      },
    );
    if (failure === 'success') {
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(readFileSync(join(output, 'index.json'), 'utf8')).cards[0].id).toBe(card.id);
      expect(JSON.parse(readFileSync(join(output, 'cards/synthetic.json'), 'utf8'))[0].id).toBe(card.id);
      expect(readdirSync(join(output, 'cards'))).toEqual(['synthetic.json']);
    } else {
      expect(result.stderr).toContain(
        failure === 'write' ? 'Synthetic write failure' : 'Synthetic promotion failure',
      );
      expect(result.status).not.toBe(0);
      expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
      expect(readFileSync(join(output, 'cards/old.json'), 'utf8')).toBe('["previous"]');
    }
    expect(readdirSync(parent)).toEqual(['data']);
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
    const result = spawnSync(process.execPath, [resolve('scripts/build-data.ts')], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 5000,
    });
    expect(result.status).not.toBe(0);
    expect(readFileSync(join(output, 'index.json'), 'utf8')).toBe('{"previous":true}');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
