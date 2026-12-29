import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import schemaJson from '../src/lib/cards/research-schema.json' with { type: 'json' };
import { assertResearchOverlay, CATEGORY_21, validateResearchOverlay, type ResearchOverlay } from '../src/lib/cards/research.ts';
import type { CardDoc } from '../src/lib/cards/types.ts';

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const HDFC_CARD_COUNT = 73;
const safeId = /^hdfc-[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Exact independently reviewed hosts; report declarations cannot extend this policy.
const issuerHosts: Readonly<Record<string, true>> = {
  'hdfc.bank.in': true, 'www.hdfc.bank.in': true, 'v.hdfc.bank.in': true,
  'hdfcbank.com': true, 'www.hdfcbank.com': true,
};
const partnerHosts: Readonly<Record<string, readonly string[]>> = {
  'cx.indianoil.in': ['hdfc-indianoil-credit-card'],
  'www.marriott.com': ['hdfc-marriott-bonvoy-credit-card'],
  'www.shoppersstop.com': ['hdfc-shoppers-stop-credit-card', 'hdfc-shoppers-stop-black-credit-card'],
  'www.swiggy.com': ['hdfc-swiggy-credit-card', 'hdfc-swiggy-blck-credit-card', 'hdfc-swiggy-ornge-credit-card'],
  'www.tataneu.com': ['hdfc-tata-neu-infinity-credit-card', 'hdfc-tata-neu-plus-credit-card'],
};
// Exact public navigation URLs inspected in the supplied official-source research.
// Query names alone are insufficient: an otherwise benign key can carry private data.
const publicNavigationUrls: Readonly<Record<string, true>> = {
  'https://applyonline.hdfc.bank.in/cards/credit-cards.html?LGCode=MKTG&utm_content=MKTG&mc_id=website_organic_freedom_CC_Cat_pg_apply_online&icid=website_organic_freedom_CC_Cat_pg_apply_online#nbb': true,
  'https://applyonline.hdfc.bank.in/cards/credit-cards?FUNC=FLOAT&LGcode=MKTG&icid=website_organic_prod_hero_banner': true,
  'https://applyonline.hdfc.bank.in/cards/credit-cards.html?channelsource=iocl&LGCode=MKTG&mc_id=iocl_cc_prod_pg_hero_banner_applynow&icid=iocl_cc_prod_pg_hero_banner_applynow': true,
  'https://applyonline.hdfc.bank.in/cards/credit-cards?CHANNELSOURCE=IRCT&LGcode=MKTG': true,
  'https://applyonline.hdfc.bank.in/cards/credit-cards.html?CHANNELSOURCE=MRTB&DEDUPE=N&LGcode=MKTG': true,
  'https://applyonline.hdfc.bank.in/cards/credit-cards.html?CHANNELSOURCE=FCBH&DEDUPE=N&LGcode=MKTG&mc_id=website_catpage&icid=website_catpage#nbb': true,
  'https://www.eternal.com/credit-card/?source=zomato_web': true,
};
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
type SchemaNode = { type?: string | string[]; properties?: Record<string, SchemaNode>; items?: SchemaNode };
const schema = schemaJson as SchemaNode;
type Claim = NonNullable<ResearchOverlay['sourced_claims']>[number];
type Document = NonNullable<ResearchOverlay['documents']>[number];
type Evidence = ResearchOverlay['evidence'][number];

export interface HdfcReportSource extends Record<string, unknown> {
  url: string;
  title: string;
  checkedAt?: string;
}
export interface HdfcReportEvidence extends Record<string, unknown> {
  path: string;
  value: unknown;
  sourceUrl: string;
  quote: string;
  checkedAt: string;
}
export interface HdfcReportRecord extends Record<string, unknown> {
  cardId: string;
  name: string;
  checkedAt: string;
  officialSources: HdfcReportSource[];
  evidence: HdfcReportEvidence[];
  gaps: unknown[];
  conflicts: unknown[];
  editorialCategory: string | null;
}
export interface HdfcReport extends Record<string, unknown> {
  checkedAt: string;
  records: HdfcReportRecord[];
}
export interface ImportOptions {
  inputDir: string;
  outputDir?: string;
  cardsFile?: string;
  existingResearchDir?: string;
}

function date(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new Error(`${label}: actual checked/date-only value required`);
  }
  return value;
}
function nullableDate(value: unknown, label: string): string | null {
  return value === undefined || value === null ? null : date(value, label);
}
function https(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !!url.hostname; }
  catch { return false; }
}
function assertPublicValue(value: unknown, explicitUrl = false): void {
  if (typeof value === 'string') {
    if (explicitUrl && /[\u0000-\u001f\u007f]/.test(value)) throw new Error('Control characters in public URLs are not publishable; review the retained private input.');
    // WHATWG URL parsing removes tabs/newlines. Inspect that view as well as the
    // original text, without forbidding ordinary multiline quotations or notes.
    const joined = value.replace(/[\t\r\n]/g, '');
    for (const text of joined === value ? [value] : [value, joined]) {
      for (const match of text.matchAll(/https?:\/\/[^\s"<>]+/gi)) {
        let url: URL;
        try { url = new URL(match[0]); }
        catch { throw new Error('Malformed public URL; review the retained private input.'); }
        const controlJoinedUrl = text !== value && !value.includes(match[0]);
        if (url.username || url.password || ((url.search || url.hash) && (controlJoinedUrl || publicNavigationUrls[url.href] !== true))) {
          throw new Error('Credentials, fragments or unreviewed URL query parameters are not publishable; review the retained private input.');
        }
      }
    }
  } else if (Array.isArray(value)) {
    for (const child of value) assertPublicValue(child, explicitUrl);
  } else if (object(value)) {
    for (const [key, child] of Object.entries(value)) {
      assertPublicValue(key);
      assertPublicValue(child, /^(?:url|sourceUrl|source_url)$|_url$/.test(key));
    }
  }
}

/** Exact host/card policy applies equally to candidates and conflict detection. */
function trustedClaimSource(evidence: HdfcReportEvidence, cardId: string): boolean {
  const host = new URL(evidence.sourceUrl).hostname;
  const issuerSource = issuerHosts[host] === true;
  const partnerSource = Object.hasOwn(partnerHosts, host) && partnerHosts[host]!.includes(cardId);
  if (!issuerSource && (!partnerSource || /^(fees_and_charges\.|eligibility_and_application\.|identity\.)/.test(evidence.path))) return false;
  if (!/_url$/.test(evidence.path) || evidence.value === null) return true;
  if (typeof evidence.value !== 'string' || !https(evidence.value)) return false;
  const targetHost = new URL(evidence.value).hostname;
  return issuerHosts[targetHost] === true || (evidence.path === 'audit_and_evidence.co_brand_url' &&
    Object.hasOwn(partnerHosts, targetHost) && partnerHosts[targetHost]!.includes(cardId));
}

/** Extension metadata never crosses the public boundary, including on failed mappings. */
function publicClaim(evidence: HdfcReportEvidence): HdfcReportEvidence {
  const result: HdfcReportEvidence = { path: evidence.path, value: evidence.value, sourceUrl: evidence.sourceUrl, quote: evidence.quote, checkedAt: evidence.checkedAt };
  for (const key of ['locator', 'effective_from', 'effective_to', 'status'] as const) {
    if (typeof evidence[key] === 'string' || evidence[key] === null) result[key] = evidence[key];
  }
  assertPublicValue(result);
  if (/_url$/.test(evidence.path)) assertPublicValue(evidence.value, true);
  return result;
}

function publicIssue(value: unknown): unknown {
  if (typeof value === 'string') { assertPublicValue(value); return value; }
  if (!object(value)) throw new Error('Research gaps/conflicts must contain public wording or structured public fields.');
  const result: Record<string, unknown> = {};
  for (const key of ['topic', 'status', 'reason', 'detail'] as const) if (typeof value[key] === 'string') result[key] = value[key];
  for (const key of ['paths', 'sources'] as const) if (Array.isArray(value[key])) result[key] = value[key].filter((entry): entry is string => typeof entry === 'string');
  assertPublicValue(result);
  return result;
}

function nodeForPath(path: string): SchemaNode | undefined {
  let node: SchemaNode | undefined = schema;
  for (const part of path.split('.')) {
    if (!/^[a-z][a-z0-9_]*$/.test(part)) return undefined;
    node = node?.properties?.[part];
  }
  return node;
}
function researchPaths(node = schema, prefix = ''): string[] {
  return Object.entries(node.properties ?? {}).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (/^(schema_version|valuation_model|audit_and_evidence)(\.|$)/.test(path) || /^identity\.(id|slug|name|bank_slug|bank_name|category_21)$/.test(path)) return [];
    return child.type === 'object' ? researchPaths(child, path) : [path];
  });
}
const allResearchPaths = researchPaths();
const raw = (value: unknown): string => JSON.stringify(value);
const wording = (value: unknown): string => typeof value === 'string' ? value : raw(value);
const unique = (values: string[]): string[] => [...new Set(values)];

/** These are topic bindings, not resolutions: an implicated field stays unknown. */
const topicPaths: readonly [RegExp, RegExp][] = [
  [/interest|finance.?charge/i, /^fees_and_charges\.(interest_|cash_advance_interest)/],
  [/annual.?fee|joining.?fee|membership.?fee|tariff|lifetime.?free|\bltf\b/i, /^(fees_and_charges\.(annual_fee|joining_fee)|identity\.is_ltf)/],
  [/waiver/i, /^(fees_and_charges\.(annual_fee_waiver|joining_fee_waiver)|exclusions\.no_fee_waiver)/],
  [/replacement|reissu/i, /^fees_and_charges\.(card_replacement|reissue)/],
  [/forex|cross.?currency/i, /^fees_and_charges\.forex/],
  [/\bdcc\b/i, /^fees_and_charges\.dcc/],
  [/fuel|petrol/i, /^(fees_and_charges\.fuel|rewards\.|exclusions\.no_reward)/],
  [/rent/i, /^(fees_and_charges\.rent|exclusions\.no_reward|rewards\.)/],
  [/utility/i, /^(fees_and_charges\.utility|exclusions\.no_reward|rewards\.)/],
  [/wallet|voucher|gift|prepaid|mcc/i, /^(rewards\.|exclusions\.no_reward|benefits_catalog$)/],
  [/reward|cashback|cash.?points|earn|redemption|points?|smartbuy/i, /^(rewards\.|category_rates\.|exclusions\.no_reward)/],
  [/lounge/i, /^(lounge_access\.|operational_and_friction\.(lounge|addon_shares_caps)|exclusions\.no_lounge)/],
  [/insurance|cover|medical|baggage|accident/i, /^insurance_and_protection\./],
  [/atm|shopping.?limit|pos|e.?com|withdrawal|security.?ceiling/i, /^limits_and_non_credit_fields\.daily_/],
  [/golf/i, /^(lifestyle_and_perks\.golf|operational_and_friction\.perk_booking)/],
  [/milestone|welcome|renewal.?benefit|free.?night|\bfna\b|silver.?elite|membership|promotion/i, /^(benefits_catalog$|fees_and_charges\.renewal_benefit|lifestyle_and_perks\.)/],
  [/expiry|expire|validity/i, /^rewards\.points_expiry/],
  [/network|mastercard|visa|rupay/i, /^identity\.(network|network_tier)/],
  [/income|salary|itr|age|eligibility/i, /^eligibility_and_application\./],
  [/identity|variant|metal|plastic|generic.?catalog/i, /^identity\.(material|status|successor_card_id|predecessor_card_id|variant_group_id)/],
];
function pathsForTopic(value: unknown, available: readonly string[]): string[] {
  if (object(value) && Array.isArray(value.paths)) return unique(value.paths.filter((path): path is string => typeof path === 'string'));
  const text = wording(value).replace(/https?:\/\/[^\s"<>]+/g, ' ');
  return unique(available.filter((path) => topicPaths.some(([words, paths]) => words.test(text) && paths.test(path))));
}
function sourceReferences(value: unknown, documents: Document[]): string[] {
  const text = wording(value);
  return documents.filter((document) => text.includes(document.url)).map((document) => document.document_id);
}
function sourceIsNavigation(url: string): boolean {
  const path = new URL(url).pathname.replace(/\/+$/, '');
  return !path || /^\/(?:credit-cards|debit-cards|prepaid-cards|forex-cards|sitemap)$/.test(path);
}
function temporalReason(evidence: HdfcReportEvidence, checkedAt: string): string | null {
  const from = nullableDate(evidence.effective_from, `${evidence.path}.effective_from`);
  const to = nullableDate(evidence.effective_to, `${evidence.path}.effective_to`);
  if (from && from > checkedAt) return `Future-effective claim (${from}); not current on ${checkedAt}.`;
  if (to && to < checkedAt) return `Claim ended ${to}; not current on ${checkedAt}.`;
  const text = `${evidence.quote} ${raw(evidence.value)}`;
  if (/\bfuture\b|not yet effective/i.test(text)) return 'Future wording is retained as provenance, not a current field.';
  if (/historical|expired|superseded/i.test(text)) return 'Historical or expired wording is retained as provenance, not a current field.';
  // Dates already structured by the researcher are authoritative. Prose-only dates
  // only prevent promotion; they do not manufacture structured effective dates.
  const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  for (const match of text.matchAll(/(?:effective(?:\s+from)?|applicable\s+from|from|starts?|starting|w\.?e\.?f\.?)\s*(\d{1,2})(?:st|nd|rd|th)?[\s-]*([a-z]+)[\s'’.-]*(\d{2,4})/gi)) {
    const month = months.findIndex((name) => name.startsWith(match[2]!.toLowerCase()));
    const year = match[3]!.length === 2 ? `20${match[3]}` : match[3]!;
    const stated = `${year}-${String(month + 1).padStart(2, '0')}-${match[1]!.padStart(2, '0')}`;
    if (month >= 0 && stated > checkedAt) return 'Future-effective wording is retained verbatim; current value is unknown.';
  }
  return null;
}
function assumptionReason(evidence: HdfcReportEvidence): string | null {
  if (/^(valuation_model|audit_and_evidence\.(confidence_score|verified_by|last_verified))/.test(evidence.path)) return 'Analysis, scores and verification totals are not issuer field facts.';
  if (typeof evidence.value === 'number' && /^eligibility_and_application\.min_income/.test(evidence.path) && />|greater than|more than|over\s*(?:rs|inr|₹|\d)/i.test(evidence.quote)) return 'Strict greater-than income wording cannot be represented by an inclusive numeric minimum.';
  if (evidence.path === 'benefits_catalog' && Array.isArray(evidence.value) && evidence.value.some((benefit) => object(benefit) && object(benefit.pricing) && Object.entries(benefit.pricing).some(([key, value]) => /^(low_end_value|base_case_value|high_end_value|resale_|valuation_confidence|liquidity_rating)/.test(key) && value !== null))) return 'Benefit valuation assumptions are not issuer prices or resale permissions.';
  return null;
}

/** Exact report paths only. Unsupported shapes remain intact in claims and gaps. */
export function convertHdfcRecord(record: HdfcReportRecord, _reportMetadata: Record<string, unknown> = {}, existing: readonly ResearchOverlay[] = []): ResearchOverlay {
  if (!safeId.test(record.cardId)) throw new Error(`Unsafe HDFC ID: ${record.cardId}`);
  date(record.checkedAt, `${record.cardId}.checkedAt`);
  if (!Array.isArray(record.officialSources) || !Array.isArray(record.evidence) || !Array.isArray(record.gaps) || !Array.isArray(record.conflicts)) throw new Error(`${record.cardId}: incomplete report record`);
  const category = record.editorialCategory === null ? null : CATEGORY_21.find((entry) => entry === record.editorialCategory);
  if (category === undefined) throw new Error(`${record.cardId}: unsupported editorial category`);
  const documents: Document[] = record.officialSources.map((source, index) => {
    if (!https(source.url) || typeof source.title !== 'string' || !source.title.trim()) throw new Error(`${record.cardId}: invalid officialSources entry`);
    assertPublicValue(source.url, true);
    assertPublicValue(source.title);
    const declaredKind = source.kind;
    const kind: Document['kind'] = declaredKind === 'product' || declaredKind === 'mitc' || declaredKind === 'reward_terms' || declaredKind === 'benefit_terms' || declaredKind === 'change_notice' ? declaredKind : 'other';
    return { document_id: `${record.cardId}-doc-${index + 1}`, url: source.url, title: source.title, kind,
      published_on: nullableDate(source.published_on, 'published_on'), effective_from: nullableDate(source.effective_from, 'effective_from'),
      effective_to: nullableDate(source.effective_to, 'effective_to'), checked_at: date(source.checkedAt ?? record.checkedAt, 'source.checkedAt') };
  });
  const byUrl = new Map(documents.map((document) => [document.url, document]));
  const publicEvidence = record.evidence.map(publicClaim);
  const overlay: ResearchOverlay = {
    cardId: record.cardId, category, checkedAt: record.checkedAt,
    sources: record.officialSources.map(({ url, title }) => ({ url, title })), evidence: [],
    notes: [
      'Official review is field-specific. Raw report claims, conflicts and gaps are retained without treating analysis or navigation pages as issuer facts.',
      'Report, record, source and claim extension metadata is quarantined in the original private input reports, not serialized into this public overlay.',
      'Declared sources are navigation/provenance references, not an automatic claim of official ownership. Unapproved hosts remain explicitly unmapped.',
    ], documents, research_gaps: [], sourced_claims: [],
  };
  const gaps = overlay.research_gaps!;
  const claims = overlay.sourced_claims!;
  const available = unique([...allResearchPaths, ...record.evidence.map((evidence) => evidence.path).filter((path) => !!nodeForPath(path))]);
  const conflictPaths = new Set<string>();
  for (const conflict of record.conflicts.map(publicIssue)) {
    const paths = pathsForTopic(conflict, available);
    for (const path of paths) conflictPaths.add(path);
    gaps.push({ paths, topic: object(conflict) && typeof conflict.topic === 'string' ? conflict.topic : 'Reported source conflict', status: 'conflicting', reason: wording(conflict), document_ids: sourceReferences(conflict, documents) });
  }
  for (const gap of record.gaps.map(publicIssue)) {
    const paths = pathsForTopic(gap, available);
    gaps.push({ paths, topic: object(gap) && typeof gap.topic === 'string' ? gap.topic : 'Reported research gap', status: 'unavailable', reason: wording(gap), document_ids: sourceReferences(gap, documents) });
  }
  if (!record.evidence.length) {
    gaps.push({ paths: allResearchPaths, topic: 'Exact catalog identity unresolved', status: 'unavailable',
      reason: 'No exact-product field evidence was supplied. Catalog ID and original payload remain separate; directory/homepage navigation establishes neither product fees nor status nor identity equivalence.', document_ids: documents.map((document) => document.document_id) });
  }
  const groups = new Map<string, HdfcReportEvidence[]>();
  for (const evidence of publicEvidence) {
    if (!object(evidence) || typeof evidence.path !== 'string' || !Object.hasOwn(evidence, 'value') || typeof evidence.quote !== 'string') throw new Error(`${record.cardId}: malformed evidence claim`);
    date(evidence.checkedAt, `${record.cardId}.${evidence.path}.checkedAt`);
    if (!https(evidence.sourceUrl) || !byUrl.has(evidence.sourceUrl)) throw new Error(`${record.cardId}.${evidence.path}: sourceUrl must be in officialSources`);
    const group = groups.get(evidence.path) ?? [];
    group.push(evidence); groups.set(evidence.path, group);
  }
  for (const [path, group] of groups) {
    const trustedGroup = group.filter((evidence) => trustedClaimSource(evidence, record.cardId));
    if (path !== 'audit_and_evidence.notes' && new Set(trustedGroup.map((evidence) => raw(evidence.value))).size > 1) conflictPaths.add(path);
    const prior = existing.filter((item) => item.cardId === record.cardId).flatMap((item) => item.evidence).filter((evidence) => evidence.path === path && (evidence.status ?? 'supported') === 'supported').map((evidence) => ({ path: evidence.path, value: evidence.value, sourceUrl: evidence.sourceUrl }));
    assertPublicValue(prior);
    if (prior.some((previous) => trustedGroup.some((evidence) => raw(previous.value) !== raw(evidence.value)))) {
      conflictPaths.add(path);
      gaps.push({ paths: [path], topic: 'Existing overlay differs from reviewed report', status: 'conflicting', reason: `No automatic equivalence or precedence was inferred. Existing evidence: ${raw(prior)}; report evidence: ${raw(group)}`, document_ids: unique(group.map((evidence) => byUrl.get(evidence.sourceUrl)!.document_id)) });
    }
  }
  publicEvidence.forEach((original, index) => {
    const claimId = `${record.cardId}-claim-${index + 1}`;
    const document = byUrl.get(original.sourceUrl)!;
    const candidate: Evidence = { path: original.path, value: original.value, sourceUrl: original.sourceUrl,
      evidence_id: claimId, document_id: document.document_id, quotation: original.quote,
      locator: typeof original.locator === 'string' ? original.locator : null,
      effective_from: nullableDate(original.effective_from, 'evidence.effective_from') ?? document.effective_from,
      effective_to: nullableDate(original.effective_to, 'evidence.effective_to') ?? document.effective_to,
      status: 'supported', checked_at: original.checkedAt };
    const errors = validateResearchOverlay({ ...overlay, evidence: [candidate], research_gaps: [], sourced_claims: [] });
    const conflict = conflictPaths.has(original.path) || original.status === 'conflicting';
    const temporal = temporalReason({ ...original, effective_from: candidate.effective_from, effective_to: candidate.effective_to }, record.checkedAt);
    const assumption = assumptionReason(original);
    const navigation = sourceIsNavigation(original.sourceUrl) && !original.path.startsWith('audit_and_evidence.');
    const untrusted = !trustedClaimSource(original, record.cardId);
    const reason = untrusted ? 'Untrusted source or URL target: not independently approved for this issuer/card. Retained as unmapped provenance only.' : conflict ? 'Conflicting claims have no resolved current value.' : temporal ?? assumption ?? (original.status === 'unmapped' ? 'The source report explicitly leaves this claim unmapped.' : navigation ? 'Generic navigation is not product-specific field evidence.' : errors.length ? `Unsupported literal schema path/value: ${errors.join('; ')}` : null);
    const status: Claim['status'] = untrusted ? 'unmapped' : conflict ? 'conflicting' : (original.status === 'superseded' || (temporal !== null && /ended|expired|historical/i.test(temporal))) ? 'superseded' : reason ? 'unmapped' : 'supported';
    claims.push({ claim_id: claimId, paths: [original.path], topic: original.path, reported_value_json: raw(original.value),
      quotation: original.quote, locator: candidate.locator ?? null, source_url: original.sourceUrl,
      checked_at: original.checkedAt, document_id: document.document_id, status,
      effective_from: candidate.effective_from ?? null, effective_to: candidate.effective_to ?? null, reason });
    if (!reason && status === 'supported') overlay.evidence.push(candidate);
    else {
      gaps.push({ paths: [original.path], topic: `Unpromoted report claim: ${original.path}`,
        status: !untrusted && conflict ? 'conflicting' : assumption ? 'calculation_unsupported' : 'unavailable',
        reason: `${reason ?? 'Superseded report claim.'} Original claim: ${raw(original)}`, document_ids: [document.document_id], claim_ids: [claimId] });
      // Non-current evidence explicitly clears an older overlay without changing its source file.
      if (!untrusted && conflict && !errors.length) overlay.evidence.push({ ...candidate, status: 'conflicting' });
    }
  });
  assertResearchOverlay(overlay);
  return overlay;
}

/** Refuse partial or duplicate input before any output file is touched. */
export function buildHdfcOverlays(reports: readonly HdfcReport[], cards: readonly Pick<CardDoc, 'id' | 'name'>[], existing: readonly ResearchOverlay[] = []): ResearchOverlay[] {
  if (reports.length !== 7) throw new Error('Exactly seven completed HDFC reports are required');
  if (cards.length !== HDFC_CARD_COUNT || new Set(cards.map((card) => card.id)).size !== HDFC_CARD_COUNT) throw new Error('HDFC catalog must contain all 73 distinct IDs');
  const ids = new Set(cards.map((card) => card.id));
  const seen = new Set<string>();
  const overlays: ResearchOverlay[] = [];
  for (const report of reports) {
    date(report.checkedAt, 'report.checkedAt');
    if (!Array.isArray(report.records)) throw new Error('Report records must be an array');
    const { records, ...metadata } = report;
    for (const record of records) {
      if (!ids.has(record.cardId)) throw new Error(`Report references unknown catalog identity ${record.cardId}`);
      if (seen.has(record.cardId)) throw new Error(`Duplicate report identity ${record.cardId}`);
      seen.add(record.cardId);
      overlays.push(convertHdfcRecord(record, metadata, existing));
    }
  }
  if (seen.size !== HDFC_CARD_COUNT) throw new Error(`Incomplete HDFC reports; missing: ${[...ids].filter((id) => !seen.has(id)).join(', ')}`);
  return overlays.sort((a, b) => a.cardId.localeCompare(b.cardId, 'en'));
}

/** Backups remain complete until every owned destination is installed or restored. */
export function publishHdfcOverlays(overlays: readonly ResearchOverlay[], outputDir: string, renameFile: typeof renameSync = renameSync): string[] {
  if (overlays.length !== HDFC_CARD_COUNT || new Set(overlays.map((overlay) => overlay.cardId)).size !== HDFC_CARD_COUNT || overlays.some((overlay) => !safeId.test(overlay.cardId))) throw new Error('Publication requires 73 distinct safe HDFC identities');
  mkdirSync(outputDir, { recursive: true });
  if (readdirSync(outputDir).some((name) => name.startsWith('.hdfc-import-'))) throw new Error('An unfinished HDFC generation is retained; recover it before publishing another generation.');
  const generation = mkdtempSync(join(outputDir, '.hdfc-import-'));
  const nextDir = join(generation, 'next');
  const backupDir = join(generation, 'previous');
  const restoreDir = join(generation, 'restore');
  const destinations = overlays.map((overlay) => join(outputDir, `${overlay.cardId}.json`));
  const previous: string[] = [];
  let publicationStarted = false;
  let preserveRecovery = false;
  try {
    mkdirSync(nextDir); mkdirSync(backupDir); mkdirSync(restoreDir);
    for (const overlay of overlays) {
      const name = `${overlay.cardId}.json`;
      assertResearchOverlay(overlay);
      writeFileSync(join(nextDir, name), `${JSON.stringify(overlay, null, 2)}\n`, 'utf8');
      if (existsSync(join(outputDir, name))) { copyFileSync(join(outputDir, name), join(backupDir, name)); previous.push(name); }
    }
    const journal = { files: overlays.map((overlay) => `${overlay.cardId}.json`), previous };
    writeFileSync(join(generation, 'generation.json'), JSON.stringify({ ...journal, state: 'prepared' }), 'utf8');
    publicationStarted = true;
    for (const name of journal.files) renameFile(join(nextDir, name), join(outputDir, name));
    return destinations;
  } catch (failure) {
    if (publicationStarted) {
      const recoveryErrors: unknown[] = [];
      for (const overlay of overlays) {
        const name = `${overlay.cardId}.json`;
        try {
          if (previous.includes(name)) {
            copyFileSync(join(backupDir, name), join(restoreDir, name));
            renameFile(join(restoreDir, name), join(outputDir, name));
          } else rmSync(join(outputDir, name), { force: true });
        } catch (error) { recoveryErrors.push(error); }
      }
      if (recoveryErrors.length) {
        preserveRecovery = true;
        throw new AggregateError([failure, ...recoveryErrors], `HDFC publication recovery incomplete; complete previous generation and journal retained at ${generation}`);
      }
    }
    throw failure;
  } finally {
    if (!preserveRecovery) rmSync(generation, { recursive: true, force: true });
  }
}

export function importHdfcResearch(options: ImportOptions): string[] {
  const outputDir = resolve(options.outputDir ?? join(siteRoot, 'src/data/research'));
  const cardsFile = resolve(options.cardsFile ?? join(siteRoot, 'src/data/cards/hdfc-bank.json'));
  const reports: HdfcReport[] = Array.from({ length: 7 }, (_, index) => JSON.parse(readFileSync(join(resolve(options.inputDir), `hdfc-batch-${index + 1}.json`), 'utf8')));
  const cards: CardDoc[] = JSON.parse(readFileSync(cardsFile, 'utf8'));
  const existingDir = resolve(options.existingResearchDir ?? join(siteRoot, 'src/data/research'));
  const existing: ResearchOverlay[] = existsSync(existingDir) ? readdirSync(existingDir).filter((name) => name.endsWith('.json') && !name.startsWith('hdfc-')).map((name) => JSON.parse(readFileSync(join(existingDir, name), 'utf8'))) : [];
  const overlays = buildHdfcOverlays(reports, cards, existing);
  return publishHdfcOverlays(overlays, outputDir);
}

function main(args: string[]): void {
  const options: Partial<ImportOptions> = {};
  const flags: Record<string, keyof ImportOptions> = { '--input-dir': 'inputDir', '--output-dir': 'outputDir', '--cards-file': 'cardsFile', '--existing-research-dir': 'existingResearchDir' };
  for (let index = 0; index < args.length; index += 2) {
    const key = flags[args[index]!]; const value = args[index + 1];
    if (!key || !value || value.startsWith('--')) throw new Error('Usage: node scripts/import-hdfc-research.ts --input-dir <completed-reports-directory> [--output-dir <directory>] [--cards-file <hdfc-bank.json>] [--existing-research-dir <directory>]');
    options[key] = value;
  }
  if (!options.inputDir) throw new Error('--input-dir is required; this importer performs no research or network requests');
  const paths = importHdfcResearch(options as ImportOptions);
  console.log(`Imported ${paths.length} separate HDFC research overlays into ${dirname(paths[0]!)}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
