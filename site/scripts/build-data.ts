// Generates src/public/money/cards/data/index.json (slim index for all cards) and src/public/money/cards/data/cards/<issuer>.json
// (full CardDoc records per issuer, fetched on demand by /cards/card/?id=...). Runs before astro build.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toIndexCard } from '../src/lib/cards/engine.ts';
import { loadResearchDossiers } from '../src/lib/cards/dossier-loader.ts';
import { loadAllCards, loadResearchOverlays } from '../src/lib/cards/loader.ts';
import { assertCardRecord, createResearchQueues } from '../src/lib/cards/research.ts';
import researchSchema from '../src/lib/cards/research-schema.json' with { type: 'json' };
import type { CardDoc, CardIndexFile } from '../src/lib/cards/types.ts';

type PublishOperations = {
  writeFileSync: (path: string, data: string) => void;
  renameSync: (from: string, to: string) => void;
};

// Do not normalize away a link followed by '..' before checking each component.
function absoluteInput(path: string, base = process.cwd()): string {
  if (!path.trim()) throw new Error('Output directory must not be blank');
  // This isolated build contract is pinned to the workspace's native C: drive.
  // Reject UNC, device, rooted-relative and alternate-drive namespaces before I/O.
  if (process.platform === 'win32' && (/^[\\/]/.test(path) || (/^[a-z]:/i.test(path) && !/^c:[\\/]/i.test(path)))) {
    throw new Error('Isolated Windows paths must use the native C: drive');
  }
  const absolute = isAbsolute(path) ? path : `${base}${sep}${path}`;
  if (process.platform === 'win32' && !/^c:[\\/]/i.test(absolute)) {
    throw new Error('Isolated Windows paths must use the native C: drive');
  }
  return absolute;
}

function assertCanonicalComponent(path: string): void {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw new Error(`Symbolic link or junction is not allowed: ${path}`);
  const actual = realpathSync(path);
  const same = process.platform === 'win32'
    ? actual.replaceAll('\\', '/').toLowerCase() === path.replaceAll('\\', '/').toLowerCase()
    : actual === path;
  if (!same) throw new Error(`Path alias is not allowed: ${path}`);
}

function canonicalDirectory(path: string): string {
  const root = parse(path).root;
  let current = root;
  assertCanonicalComponent(current);
  for (const part of path.slice(root.length).split(process.platform === 'win32' ? /[\\/]+/ : /\/+/)) {
    if (!part || part === '.') continue;
    if (part === '..') { current = dirname(current); continue; }
    if (process.platform === 'win32' && (/[.: ]$/.test(part) || part.includes(':') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
      throw new Error(`Non-canonical Windows path component: ${part}`);
    }
    current = join(current, part);
    assertCanonicalComponent(current);
    if (!lstatSync(current).isDirectory()) throw new Error(`Not a directory: ${current}`);
  }
  return current;
}

function overlaps(a: string, b: string): boolean {
  const path = relative(a, b);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`));
}

function isolatedDestination(root: string, outputDir: string): string {
  const rootInput = absoluteInput(root);
  const project = canonicalDirectory(rootInput);
  const outputInput = absoluteInput(outputDir, rootInput);
  const name = basename(outputInput);
  if (!name || name === '.' || name === '..') throw new Error('Output directory must name a new directory');
  if (process.platform === 'win32' && (/[.: ]$/.test(name) || name.includes(':') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))) {
    throw new Error('Non-canonical Windows output directory name');
  }
  const parent = canonicalDirectory(dirname(outputInput));
  const destination = join(parent, name);
  // Isolation is deliberately stricter than just avoiding the three generated/source trees.
  if (overlaps(project, destination) || overlaps(destination, project)) {
    throw new Error('Output directory must be external to and not overlap the project');
  }
  return destination;
}

function assertGeneratedComponent(id: string, kind: 'card' | 'issuer'): void {
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(id)) {
    throw new Error(`Reserved Windows device name for ${kind} ID: ${id}`);
  }
}

function assertIsolatedSources(root: string): void {
  // The loaders follow these paths and read direct JSON files. Reject redirects in both
  // existing directory components and files, including dangling links.
  for (const parts of [['src', 'data', 'cards'], ['src', 'data', 'research'], ['src', 'data', 'dossiers'], ['src', 'public', 'money', 'cards', 'data'], ['out']]) {
    let path = root;
    let present = true;
    for (const part of parts) {
      path = join(path, part);
      try { assertCanonicalComponent(path); } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') { present = false; break; }
        throw error;
      }
    }
    if (present && parts[1] === 'data') {
      for (const name of readdirSync(path).filter((name) => name.endsWith('.json'))) assertCanonicalComponent(join(path, name));
    }
  }
}

export function buildData(root = process.cwd(), operations: PublishOperations = { writeFileSync, renameSync }, { outputDir }: { outputDir?: string } = {}) {
  const isolated = outputDir !== undefined ? isolatedDestination(root, outputDir) : undefined;
  if (isolated) assertIsolatedSources(canonicalDirectory(absoluteInput(root)));
  const dataRoot = resolve(root, 'src', 'data');
  const researchDir = join(dataRoot, 'research');
  const outRoot = resolve(root, 'src', 'public', 'money', 'cards', 'data');
  // Read sources before touching the last complete generation or creating isolated output.
  const all = loadAllCards(join(dataRoot, 'cards'), researchDir);
  if (all.length === 0) throw new Error('Refusing to publish an empty catalog: source cards are missing or empty');
  for (const card of all) {
    assertCardRecord(card.detail);
    // Dossier keys are checked against these same card IDs by loadResearchDossiers.
    assertGeneratedComponent(card.id, 'card');
    assertGeneratedComponent(card.issuerId, 'issuer');
  }
  const dossiers = loadResearchDossiers(all, join(dataRoot, 'dossiers'));
  const queues = createResearchQueues(all, loadResearchOverlays(researchDir));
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
  const writeGeneration = (staged: string) => {
    const issuerDir = join(staged, 'cards');
    mkdirSync(issuerDir, { recursive: true });
    operations.writeFileSync(join(staged, 'index.json'), indexJson);
    operations.writeFileSync(join(staged, 'banks.json'), JSON.stringify({ schemaVersion: '2.1.0', banks }));
    operations.writeFileSync(join(staged, 'queue-full.json'), JSON.stringify({ schemaVersion: '2.1.0', count: all.length, cards: queues.full }));
    operations.writeFileSync(join(staged, 'queue-21.json'), JSON.stringify({ schemaVersion: '2.1.0', categories: queues.categories }));
    operations.writeFileSync(join(staged, 'research-schema.json'), JSON.stringify(researchSchema));
    if (dossiers.size) {
      const dossierDir = join(staged, 'dossiers');
      mkdirSync(dossierDir, { recursive: true });
      for (const [id, dossier] of dossiers) operations.writeFileSync(join(dossierDir, `${id}.json`), JSON.stringify(dossier));
    }
    for (const [issuer, cards] of byIssuer) {
      operations.writeFileSync(join(issuerDir, `${issuer}.json`), JSON.stringify(cards));
      const detailsDir = join(staged, 'details', issuer);
      mkdirSync(detailsDir, { recursive: true });
      for (const card of cards) operations.writeFileSync(join(detailsDir, `${card.id}.json`), JSON.stringify(card.detail));
    }
  };
  if (isolated) {
    // Exclusive, non-recursive creation: a failed generation remains for inspection.
    mkdirSync(isolated);
    writeGeneration(isolated);
  } else {
    const parent = resolve(outRoot, '..');
    mkdirSync(parent, { recursive: true });
    const transaction = mkdtempSync(join(parent, '.cards-data-'));
    const staged = join(transaction, 'next');
    const backup = join(transaction, 'previous');
    try {
      writeGeneration(staged);
      const hadPrevious = existsSync(outRoot);
      if (hadPrevious) operations.renameSync(outRoot, backup);
      try {
        operations.renameSync(staged, outRoot);
      } catch (error) {
        if (hadPrevious) operations.renameSync(backup, outRoot);
        throw error;
      }
    } finally {
      // Retain a backup if restoration itself fails; never delete the only complete copy.
      if (!existsSync(backup) || existsSync(outRoot)) rmSync(transaction, { recursive: true, force: true });
    }
  }

  const indexKb = (Buffer.byteLength(indexJson) / 1024).toFixed(1);
  return { count: all.length, indexKb, issuers: byIssuer.size };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (args.length !== 0 && (args.length !== 2 || args[0] !== '--output-dir' || !args[1]?.trim() || args[1].startsWith('-'))) {
    throw new Error('Usage: build-data [--output-dir <directory>]');
  }
  const { count, indexKb, issuers } = buildData(process.cwd(), undefined, { outputDir: args[1] });
  console.log(`build-data: wrote ${count} cards (${indexKb} KB index) across ${issuers} issuers.`);
}
