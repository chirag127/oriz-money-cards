import * as fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';
import { loadAllCards, loadResearchOverlays } from '../src/lib/cards/loader.ts';
import { assertCardRecord, type ResearchOverlay } from '../src/lib/cards/research.ts';
import schemaJson from '../src/lib/cards/research-schema.json' with { type: 'json' };
import type { CardDoc } from '../src/lib/cards/types.ts';

export const PLAN_SCHEMA_VERSION = '1.0.0';
export const DEFAULT_BATCH_SIZE = 10;
export const MAX_BATCH_SIZE = 100;
const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const safeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = ['pending', 'in-progress', 'completed', 'failed', 'blocked'] as const;
type SchemaNode = { type?: string | readonly string[]; properties?: Record<string, SchemaNode>; items?: SchemaNode };
const researchSchema = schemaJson as SchemaNode;
export const RESEARCH_DOMAINS = Object.keys(researchSchema.properties!).filter((key) => key !== 'schema_version');

export const SHARED_QUERY = [
  'Prepare complete, field-specific public evidence for this Indian card using official public sources only. Selected method: official-source; no provider request is authorized by this plan.',
  'Use the supplied CardRecordV2 2.1.0 researchSchema and cover every field in all 14 domains:',
  RESEARCH_DOMAINS.join(', '),
  'Use issuer product pages, MITC/KFS, fee schedules, reward, lounge, insurance and eligibility terms; use only public official partner terms for partner benefits and official retail prices for benefit valuations. Exclude aggregators and unofficial claims as evidence.',
  'For each field return its exact schema path, value, official public source URL, document title, supporting quotation or section, applicable variant/network, and effective date only when the source states it.',
  'Give an actual checked date only if the source was fetched in that research run. Existing evidence and source candidates are leads, not proof of current validity.',
  'Distinguish sourced facts, dated changes, conflicting sources, editorial classification, and computed valuation assumptions. Cover caps, exclusions, spend periods, GST, eligibility, non-credit limits and benefit friction; do not invent missing terms.',
  'Return unknown fields as null with a reason; empty arrays are not evidence of absence. Give field-level evidence and remaining gaps; do not claim the whole card verified.',
  'Do not invent valuations or verified dates. Valuation outputs must distinguish sourced prices from formulas and assumptions; leave unsupported totals unknown.',
  'Use public product information only. Never request, include, upload or infer private user data, card/account numbers, statements, transactions, balances, income, identifiers, credentials, cookies or authenticated pages.',
  'Do not assume provider access, quotas, prices or budget. This query is an offline plan, not permission to execute a provider request.',
].join('\n');

export interface SourceCandidate {
  url: string;
  origins: string[];
  verification: 'candidate-only';
}
export interface DomainCoverage {
  domain: string;
  populatedPaths: string[];
  unknownPaths: string[];
  emptyArrayPaths: string[];
  officialEvidencePaths: string[];
  legacyEvidencePaths: string[];
}
export interface ResearchTask {
  schemaVersion: typeof PLAN_SCHEMA_VERSION;
  id: string;
  issuerId: string;
  issuerName: string;
  name: string;
  officialSourceCandidates: SourceCandidate[];
  coverage: {
    basis: 'existing-local-record-not-new-verification';
    domains: DomainCoverage[];
    existingFieldEvidence: NonNullable<CardDoc['detail']>['audit_and_evidence']['field_evidence'];
    existingOverlayEvidence: ResearchOverlay[];
  };
  query: string;
  method: 'official-source';
  status: (typeof statuses)[number];
  providerAccess: 'provider-access-unverified' | 'provider-access-confirmed';
  retryCount: number;
  result: unknown;
  [key: string]: unknown;
}
export interface ResearchManifest {
  schemaVersion: typeof PLAN_SCHEMA_VERSION;
  researchSchemaVersion: '2.1.0';
  purpose: 'offline-preparation-only';
  method: 'official-source';
  issuerPriority: 'hdfc-first';
  sharedQuery: string;
  researchSchema: typeof schemaJson;
  batchSize: number;
  currentIds: string[];
  retiredIds: string[];
  batches: { issuerId: string; issuerName: string; batch: number; taskIds: string[] }[];
  tasks: ResearchTask[];
  [key: string]: unknown;
}
export interface PlanOptions {
  outputDir?: string;
  cardsDir?: string;
  researchDir?: string;
  batchSize?: number;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function assertIdentity(value: Record<string, unknown>): void {
  for (const key of ['id', 'issuerId']) {
    if (typeof value[key] !== 'string' || !safeId.test(value[key])) throw new Error(`Unsafe ${key} in research task`);
  }
  for (const key of ['name', 'issuerName']) {
    if (typeof value[key] !== 'string' || !value[key].trim()) throw new Error(`Missing ${key} in research task`);
  }
}
function publicSource(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
      url.hostname.includes('.') && !isIP(url.hostname) && !url.hostname.endsWith('.localhost') &&
      !url.hostname.endsWith('.local') && !url.hostname.endsWith('.internal');
  } catch {
    return false;
  }
}
function collectSources(card: CardDoc, overlays: readonly ResearchOverlay[]): SourceCandidate[] {
  const candidates = new Map<string, Set<string>>();
  const add = (url: unknown, origin: string) => {
    if (!publicSource(url)) return;
    const origins = candidates.get(url) ?? new Set<string>();
    origins.add(origin);
    candidates.set(url, origins);
  };
  for (const [kind, url] of Object.entries(card.links ?? {})) add(url, `catalog.links.${kind}`);
  for (const url of card.sources ?? []) add(url, 'catalog.sources');
  for (const overlay of overlays) for (const source of overlay.sources) add(source.url, 'validated-overlay.sources');
  for (const field of card.detail!.audit_and_evidence.field_evidence ?? []) add(field.source_url, `existing-evidence.${field.source_kind}`);
  return [...candidates].sort(([a], [b]) => compare(a, b)).map(([url, origins]) => ({
    url, origins: [...origins].sort(), verification: 'candidate-only',
  }));
}
function coverage(card: CardDoc): DomainCoverage[] {
  const detail = card.detail!;
  const evidence = detail.audit_and_evidence.field_evidence ?? [];
  return RESEARCH_DOMAINS.map((domain) => {
    const result: DomainCoverage = { domain, populatedPaths: [], unknownPaths: [], emptyArrayPaths: [],
      officialEvidencePaths: [], legacyEvidencePaths: [] };
    const walk = (node: SchemaNode, value: unknown, path: string): void => {
      if (node.properties) {
        for (const [key, child] of Object.entries(node.properties)) walk(child, object(value) ? value[key] : undefined, `${path}.${key}`);
      } else if (node.items) {
        if (!Array.isArray(value) || value.length === 0) {
          result.emptyArrayPaths.push(path);
          walk(node.items, undefined, `${path}[]`);
        } else value.forEach((child, index) => walk(node.items!, child, `${path}[${index}]`));
      } else if (value === null || value === undefined) result.unknownPaths.push(path);
      else result.populatedPaths.push(path);
    };
    walk(researchSchema.properties![domain]!, (detail as unknown as Record<string, unknown>)[domain], domain);
    for (const kind of ['official', 'legacy'] as const) {
      const paths = [...new Set(evidence.filter((field) => field.source_kind === kind &&
        (field.path === domain || field.path?.startsWith(`${domain}.`))).map((field) => field.path!))].sort();
      result[kind === 'official' ? 'officialEvidencePaths' : 'legacyEvidencePaths'] = paths;
    }
    return result;
  });
}
function compare(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function makeTask(card: CardDoc, overlays: ResearchOverlay[]): ResearchTask {
  assertIdentity(card as unknown as Record<string, unknown>);
  assertCardRecord(card.detail);
  const officialSourceCandidates = collectSources(card, overlays);
  // Only public product identity and sanitized candidate URLs enter the query, never arbitrary notes or results.
  const querySources = officialSourceCandidates.map(({ url }) => {
    const source = new URL(url);
    source.search = '';
    source.hash = '';
    return source.href;
  });
  return {
    schemaVersion: PLAN_SCHEMA_VERSION,
    id: card.id, issuerId: card.issuerId, issuerName: card.issuerName, name: card.name,
    officialSourceCandidates,
    coverage: { basis: 'existing-local-record-not-new-verification', domains: coverage(card),
      existingFieldEvidence: card.detail.audit_and_evidence.field_evidence ?? [], existingOverlayEvidence: overlays },
    query: `${SHARED_QUERY}\nPublic card identity: ${JSON.stringify({ id: card.id, issuerId: card.issuerId, issuerName: card.issuerName, name: card.name })}\nUnverified public source candidates: ${JSON.stringify([...new Set(querySources)])}`,
    method: 'official-source', status: 'pending', providerAccess: 'provider-access-unverified', retryCount: 0, result: null,
  };
}
function readPrevious(path: string): ResearchManifest | undefined {
  if (!fs.existsSync(path)) return undefined;
  const value: unknown = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (!object(value) || value.schemaVersion !== PLAN_SCHEMA_VERSION || value.researchSchemaVersion !== '2.1.0' ||
      value.purpose !== 'offline-preparation-only' || !Array.isArray(value.tasks)) throw new Error('Invalid or unsupported research manifest; existing progress was not changed');
  const ids = new Set<string>();
  for (const task of value.tasks) {
    if (!object(task)) throw new Error('Invalid research task; existing progress was not changed');
    assertIdentity(task);
    if (task.schemaVersion !== PLAN_SCHEMA_VERSION || !statuses.includes(task.status as ResearchTask['status']) ||
        !['provider-access-unverified', 'provider-access-confirmed'].includes(task.providerAccess as string) ||
        !Number.isSafeInteger(task.retryCount) || (task.retryCount as number) < 0 || !Object.hasOwn(task, 'result') ||
        (task.status === 'completed' && task.result === null) || typeof task.query !== 'string' || !task.query.trim() ||
        !Array.isArray(task.officialSourceCandidates) || !object(task.coverage) || !Array.isArray(task.coverage.domains)) {
      throw new Error(`Invalid saved task ${task.id}; existing progress was not changed`);
    }
    if (ids.has(task.id as string)) throw new Error(`Duplicate saved task ID: ${task.id}`);
    ids.add(task.id as string);
  }
  return value as unknown as ResearchManifest;
}

/** The committed manifest is authoritative. Abandoned staging directories are never promoted on rerun. */
export function publishManifest(outputDir: string, manifest: ResearchManifest): void {
  const bytes = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.mkdirSync(outputDir, { recursive: true });
  const staging = fs.mkdtempSync(join(outputDir, '.manifest-'));
  try {
    const next = join(staging, 'manifest.json');
    const fd = fs.openSync(next, 'wx');
    try {
      fs.writeFileSync(fd, bytes, 'utf8');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    // Same-filesystem rename replaces the old file without an absent-manifest interval.
    fs.renameSync(next, join(outputDir, 'manifest.json'));
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

export function planCardResearch(options: PlanOptions = {}) {
  const outputDir = resolve(options.outputDir ?? join(siteRoot, '.runtime', 'cards-research'));
  const cardsDir = resolve(options.cardsDir ?? join(siteRoot, 'src', 'data', 'cards'));
  const researchDir = resolve(options.researchDir ?? join(cardsDir, '..', 'research'));
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > MAX_BATCH_SIZE) {
    throw new Error(`Batch size must be an integer from 1 to ${MAX_BATCH_SIZE}; this is a local file bound, not a provider quota`);
  }
  // Validate the entire input and prior progress before creating or replacing any output.
  const cards = loadAllCards(cardsDir, researchDir);
  if (!cards.length) throw new Error('Refusing to plan an empty catalog');
  const overlays = loadResearchOverlays(researchDir);
  const byCard = new Map<string, ResearchOverlay[]>();
  for (const overlay of overlays) {
    const list = byCard.get(overlay.cardId) ?? [];
    list.push(overlay);
    byCard.set(overlay.cardId, list);
  }
  const previous = readPrevious(join(outputDir, 'manifest.json'));
  const saved = new Map(previous?.tasks.map((task) => [task.id, task]) ?? []);
  const currentIds = cards.map((card) => card.id).sort(compare);
  const current = new Set(currentIds);
  const newIds = currentIds.filter((id) => !saved.has(id));
  const retiredIds = [...saved.keys()].filter((id) => !current.has(id)).sort(compare);
  const tasks = cards.map((card) => {
    const next = makeTask(card, byCard.get(card.id) ?? []);
    const prior = saved.get(card.id);
    if (!prior) return next;
    if (prior.issuerId !== card.issuerId || prior.issuerName !== card.issuerName || prior.name !== card.name) {
      throw new Error(`Identity mismatch for saved task ${card.id}; existing progress was not changed`);
    }
    // Refresh catalog evidence, but never replace progress, results or unrecognized extension fields.
    return { ...prior, ...next, status: prior.status, providerAccess: prior.providerAccess,
      retryCount: prior.retryCount, result: prior.result };
  });
  for (const id of retiredIds) tasks.push(saved.get(id)!);
  tasks.sort((a, b) => compare(a.id, b.id));
  const issuers = new Map<string, CardDoc[]>();
  for (const card of cards) {
    const list = issuers.get(card.issuerId) ?? [];
    list.push(card);
    issuers.set(card.issuerId, list);
  }
  const batches: ResearchManifest['batches'] = [];
  for (const [issuerId, list] of [...issuers].sort(([a], [b]) =>
    Number(/^hdfc(?:-|$)/.test(b)) - Number(/^hdfc(?:-|$)/.test(a)) || compare(a, b))) {
    list.sort((a, b) => compare(a.id, b.id));
    // Legacy issuer names may differ within an issuerId; choose only a display label, never rewrite card identities.
    const issuerName = list.reduce((name, card) => compare(card.issuerName, name) < 0 ? card.issuerName : name,
      list[0]!.issuerName);
    for (let offset = 0; offset < list.length; offset += batchSize) {
      batches.push({ issuerId, issuerName, batch: offset / batchSize + 1,
        taskIds: list.slice(offset, offset + batchSize).map((card) => card.id) });
    }
  }
  const manifest: ResearchManifest = { ...previous, schemaVersion: PLAN_SCHEMA_VERSION,
    researchSchemaVersion: '2.1.0', purpose: 'offline-preparation-only', method: 'official-source',
    issuerPriority: 'hdfc-first', sharedQuery: SHARED_QUERY,
    researchSchema: schemaJson, batchSize, currentIds, retiredIds, batches, tasks };
  publishManifest(outputDir, manifest);
  return { outputDir, manifestPath: join(outputDir, 'manifest.json'), currentCount: cards.length,
    batchCount: batches.length, newIds, retiredIds };
}

function main(args: string[]): void {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node scripts/plan-card-research.ts [--output-dir PATH] [--batch-size 1..100] [--cards-dir PATH] [--research-dir PATH]\nDefault output: site/.runtime/cards-research/manifest.json. Official public sources only, HDFC batches first. Offline preparation only; no provider execution.');
    return;
  }
  const options: PlanOptions = {};
  const seen = new Set<string>();
  const flags: Record<string, keyof PlanOptions> = { '--output-dir': 'outputDir', '--cards-dir': 'cardsDir',
    '--research-dir': 'researchDir', '--batch-size': 'batchSize' };
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i]!;
    const key = Object.hasOwn(flags, flag) ? flags[flag] : undefined;
    const value = args[i + 1];
    if (!key || seen.has(flag) || !value || value.startsWith('--')) throw new Error(`Invalid or duplicate option: ${flag}`);
    seen.add(flag);
    if (key === 'batchSize') options.batchSize = /^\d+$/.test(value) ? Number(value) : Number.NaN;
    else options[key] = resolve(value);
  }
  console.log(JSON.stringify(planCardResearch(options), null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(`plan-card-research: ${error instanceof Error ? error.message : 'Planning failed'}`);
    process.exitCode = 1;
  }
}
