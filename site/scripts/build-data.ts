// Generates src/public/money/cards/data/index.json (slim index for all cards) and src/public/money/cards/data/cards/<issuer>.json
// (full CardDoc records per issuer, fetched on demand by /cards/card/?id=...). Runs before astro build.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { toIndexCard } from '../src/lib/cards/engine.ts';
import { loadAllCards } from '../src/lib/cards/loader.ts';
import type { CardDoc, CardIndexFile } from '../src/lib/cards/types.ts';

const outRoot = resolve(process.cwd(), 'src', 'public', 'money', 'cards', 'data');
const issuerDir = join(outRoot, 'cards');
rmSync(outRoot, { recursive: true, force: true });
mkdirSync(issuerDir, { recursive: true });

const all = loadAllCards();
const index: CardIndexFile = {
  version: 1,
  count: all.length,
  cards: all.map(toIndexCard),
};
writeFileSync(join(outRoot, 'index.json'), JSON.stringify(index));

const byIssuer = new Map<string, CardDoc[]>();
for (const card of all) {
  const list = byIssuer.get(card.issuerId) ?? [];
  list.push(card);
  byIssuer.set(card.issuerId, list);
}
for (const [issuer, cards] of byIssuer) {
  writeFileSync(join(issuerDir, `${issuer}.json`), JSON.stringify(cards));
}

const indexKb = (Buffer.byteLength(JSON.stringify(index)) / 1024).toFixed(1);
console.log(`build-data: wrote ${all.length} cards (${indexKb} KB index) across ${byIssuer.size} issuers.`);
