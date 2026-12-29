// Generates src/public/money/cards/data/index.json (slim index for all cards) and src/public/money/cards/data/cards/<issuer>.json
// (full CardDoc records per issuer, fetched on demand by /cards/card/?id=...). Runs before astro build.
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { toIndexCard } from '../src/lib/cards/engine.ts';
import { loadAllCards, loadResearchOverlays } from '../src/lib/cards/loader.ts';
import { assertCardRecord, createResearchQueues } from '../src/lib/cards/research.ts';
import researchSchema from '../src/lib/cards/research-schema.json' with { type: 'json' };
import type { CardDoc, CardIndexFile } from '../src/lib/cards/types.ts';

const outRoot = resolve(process.cwd(), 'src', 'public', 'money', 'cards', 'data');
// Read sources before touching the last complete generation.
const all = loadAllCards();
if (all.length === 0) throw new Error('Refusing to publish an empty catalog: source cards are missing or empty');
for (const card of all) assertCardRecord(card.detail);
const queues = createResearchQueues(all, loadResearchOverlays());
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
const banks = [...byIssuer.entries()].map(([id, cards]) => ({
  id,
  name: cards[0]!.issuerName,
  kind: cards[0]!.issuerKind ?? null,
  count: cards.length,
  cardIds: cards.map((card) => card.id),
  officialResearchCount: cards.filter((card) => card.detail!.audit_and_evidence.field_evidence?.some((field) => field.source_kind === 'official')).length,
}));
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
  writeFileSync(join(staged, 'banks.json'), JSON.stringify({ schemaVersion: '2.1.0', banks }));
  writeFileSync(join(staged, 'queue-full.json'), JSON.stringify({ schemaVersion: '2.1.0', count: all.length, cards: queues.full }));
  writeFileSync(join(staged, 'queue-21.json'), JSON.stringify({ schemaVersion: '2.1.0', categories: queues.categories }));
  writeFileSync(join(staged, 'research-schema.json'), JSON.stringify(researchSchema));
  for (const [issuer, cards] of byIssuer) {
    writeFileSync(join(issuerDir, `${issuer}.json`), JSON.stringify(cards));
    const detailsDir = join(staged, 'details', issuer);
    mkdirSync(detailsDir, { recursive: true });
    for (const card of cards) writeFileSync(join(detailsDir, `${card.id}.json`), JSON.stringify(card.detail));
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
