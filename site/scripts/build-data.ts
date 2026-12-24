// Generates src/public/money/cards/data/index.json (slim index for all cards) and src/public/money/cards/data/cards/<issuer>.json
// (full CardDoc records per issuer, fetched on demand by /cards/card/?id=...). Runs before astro build.
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { toIndexCard } from '../src/lib/cards/engine.ts';
import { loadAllCards } from '../src/lib/cards/loader.ts';
import type { CardDoc, CardIndexFile } from '../src/lib/cards/types.ts';

const outRoot = resolve(process.cwd(), 'src', 'public', 'money', 'cards', 'data');
// Read sources before touching the last complete generation.
const all = loadAllCards();
const index: CardIndexFile = {
  version: 1,
  count: all.length,
  cards: all.map(toIndexCard),
};
const byIssuer = new Map<string, CardDoc[]>();
for (const card of all) {
  const list = byIssuer.get(card.issuerId) ?? [];
  list.push(card);
  byIssuer.set(card.issuerId, list);
}
const indexJson = JSON.stringify(index);
const parent = resolve(outRoot, '..');
mkdirSync(parent, { recursive: true });
const transaction = mkdtempSync(join(parent, '.cards-data-'));
const staged = join(transaction, 'next');
const backup = join(transaction, 'previous');
try {
  const issuerDir = join(staged, 'cards');
  mkdirSync(issuerDir, { recursive: true });
  writeFileSync(join(staged, 'index.json'), indexJson);
  for (const [issuer, cards] of byIssuer) {
    writeFileSync(join(issuerDir, `${issuer}.json`), JSON.stringify(cards));
  }
  const hadPrevious = existsSync(outRoot);
  if (hadPrevious) renameSync(outRoot, backup);
  try {
    renameSync(staged, outRoot);
  } catch (error) {
    if (hadPrevious) renameSync(backup, outRoot);
    throw error;
  }
} finally {
  // Retain a backup if restoration itself fails; never delete the only complete copy.
  if (!existsSync(backup) || existsSync(outRoot)) rmSync(transaction, { recursive: true, force: true });
}

const indexKb = (Buffer.byteLength(indexJson) / 1024).toFixed(1);
console.log(`build-data: wrote ${all.length} cards (${indexKb} KB index) across ${byIssuer.size} issuers.`);
