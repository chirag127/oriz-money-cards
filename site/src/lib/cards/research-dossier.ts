import schemaJson from './research-dossier-schema.json' with { type: 'json' };
import cardSchemaJson from './research-schema.json' with { type: 'json' };

/** Unknown values are explicit and explained; empty collections do not claim completeness. */
export type DossierValue<T> = { value: T; reason: null } | { value: null; reason: string };
export type DossierDomain = 'identity' | 'fees_and_charges' | 'limits_and_non_credit_fields' | 'category_rates' | 'benefits_catalog' | 'valuation_model' | 'rewards' | 'lounge_access' | 'lifestyle_and_perks' | 'insurance_and_protection' | 'exclusions' | 'operational_and_friction' | 'eligibility_and_application' | 'audit_and_evidence';
export type DossierSource = {
  id: string; kind: 'official' | 'unofficial' | 'market' | 'asset'; url: string; title: string; checked_at: string;
  video?: { platform: string; channel: DossierValue<string>; published_on: DossierValue<string>; duration_seconds: DossierValue<number> };
};
export type DossierCitation = {
  source_id: string; quotation: DossierValue<string>; locator: DossierValue<string>;
  effective_from: DossierValue<string>; effective_to: DossierValue<string>;
  status: 'supported' | 'conflicting' | 'superseded' | 'unverified';
};
export type DossierClaim = {
  id: string; domain: DossierDomain; field_path: DossierValue<string>;
  /** Serialized source-reported JSON, never an assigned CardRecordV2 fact. */
  reported_value_json: DossierValue<string>; citation: DossierCitation;
};
export type DossierCoverage = {
  domain: DossierDomain; field_path: DossierValue<string>;
  status: 'not_reviewed' | 'partial' | 'reviewed' | 'unavailable' | 'conflicting';
  reason: DossierValue<string>; source_ids: string[];
};
export type DossierPermission = {
  value: 'allowed' | 'prohibited' | null; reason: string | null; citations: DossierCitation[];
};
export type DossierBenefit = {
  benefit_id: string; name: string; transfer: DossierPermission; gifting: DossierPermission; resale: DossierPermission;
};
export type DossierMarketObservation = {
  id: string; benefit_id: string; kind: 'asking_price' | 'completed_sale'; observed_on: string;
  amount: DossierValue<number>; currency: DossierValue<string>; unit: string;
  conditions: DossierValue<string>; citation: DossierCitation;
};
/** Editorial estimates are hypotheses, not verified facts or guaranteed prices. For resale, minimum and base are the same conservative modeled value. */
export type DossierModelEstimate = {
  id: string; benefit_id: string; kind: 'retail_full_price' | 'resale_executable' | 'resale_hypothetical'; status: 'hypothesis';
  minimum: DossierValue<number>; base: DossierValue<number>; maximum: DossierValue<number>;
  currency: DossierValue<string>; unit: string; as_of: DossierValue<string>; rationale: string;
  source_ids: string[]; observation_ids: string[];
};
export type DossierPublicEmployerOffer = {
  id: string; employer: string; description: string; conditions: string[];
  starts_on: DossierValue<string>; ends_on: DossierValue<string>; citation: DossierCitation;
};
export type DossierAsset = {
  id: string; kind: 'bank_logo' | 'card_art'; asset_url: string; license: DossierValue<string>;
  reuse_status: 'permitted' | 'restricted' | 'prohibited' | 'unknown'; attribution: DossierValue<string>; citation: DossierCitation;
};
export interface ResearchDossier {
  schema_version: '1.0.0'; cardId: string; personal_eligibility: { value: null; reason: string };
  sources: DossierSource[]; coverage: DossierCoverage[]; official_facts: DossierClaim[]; unofficial_reports: DossierClaim[];
  benefits: DossierBenefit[]; market_observations: DossierMarketObservation[]; model_estimates: DossierModelEstimate[];
  public_employer_offers: DossierPublicEmployerOffer[]; assets: DossierAsset[];
}

type SchemaNode = {
  $ref?: string; type?: string | readonly string[]; const?: unknown; enum?: readonly unknown[];
  required?: readonly string[]; properties?: Record<string, SchemaNode>; items?: SchemaNode;
  additionalProperties?: boolean; minLength?: number; minimum?: number; pattern?: string;
  format?: string; uniqueItems?: boolean; $defs?: Record<string, SchemaNode>;
};
const schema = schemaJson as SchemaNode;
const cardSchema = cardSchemaJson as SchemaNode;

/** Schema leaf paths use [*] for array items, including optional fields. */
function cardLeafPaths(node: SchemaNode, path: string): string[] {
  if (node.properties) return Object.entries(node.properties).flatMap(([key, child]) => cardLeafPaths(child, path ? `${path}.${key}` : key));
  if (node.items) return cardLeafPaths(node.items, `${path}[*]`);
  return [path];
}
const coveragePaths = Object.entries(cardSchema.properties ?? {})
  .filter(([domain]) => domain !== 'schema_version')
  .flatMap(([domain, node]) => cardLeafPaths(node, domain).map((path) => ({ domain: domain as DossierDomain, path })));

/** Enumerates every CardRecordV2 schema leaf without claiming it was researched. */
export function createDossierCoverage(): DossierCoverage[] {
  return coveragePaths.map(({ domain, path }) => ({
    domain, field_path: { value: path, reason: null }, status: 'not_reviewed',
    reason: { value: 'Not yet reviewed.', reason: null }, source_ids: [],
  }));
}

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const validDate = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function schemaErrors(value: unknown, input: SchemaNode, path: string, errors: string[]): void {
  const reference = input.$ref;
  const node = reference ? schema.$defs?.[reference.slice('#/$defs/'.length)] : input;
  if (!node) throw new Error(`Unknown dossier schema reference: ${reference}`);
  const types = typeof node.type === 'string' ? [node.type] : node.type ?? [];
  const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (types.length && !types.includes(actual) && !(actual === 'number' && types.includes('integer') && Number.isInteger(value))) {
    errors.push(`${path}: expected ${types.join(' or ')}, received ${actual}`);
    return;
  }
  if ('const' in node && value !== node.const) errors.push(`${path}: must equal ${String(node.const)}`);
  if (node.enum && !node.enum.includes(value)) errors.push(`${path}: unsupported value`);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) errors.push(`${path}: number must be finite`);
    if (node.minimum !== undefined && value < node.minimum) errors.push(`${path}: number must be at least ${node.minimum}`);
  }
  if (typeof value === 'string') {
    if (node.minLength && value.trim().length < node.minLength) errors.push(`${path}: must not be empty`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errors.push(`${path}: invalid format`);
    if (node.format === 'date' && !validDate(value)) errors.push(`${path}: invalid date`);
    if (node.format === 'uri') {
      try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error();
      } catch { errors.push(`${path}: expected an HTTP(S) URL without credentials`); }
    }
  }
  if (Array.isArray(value)) {
    if (node.uniqueItems && new Set(value).size !== value.length) errors.push(`${path}: duplicate items`);
    if (node.items) value.forEach((item, index) => schemaErrors(item, node.items!, `${path}[${index}]`, errors));
  } else if (object(value)) {
    for (const key of node.required ?? []) if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required field missing`);
    for (const [key, child] of Object.entries(value)) {
      const childSchema = node.properties && Object.hasOwn(node.properties, key) ? node.properties[key] : undefined;
      if (childSchema) schemaErrors(child, childSchema, `${path}.${key}`, errors);
      else if (node.additionalProperties === false) errors.push(`${path}.${key}: unsupported field`);
    }
    if (reference && /^#\/\$defs\/unknown/.test(reference) && Object.hasOwn(value, 'value') && Object.hasOwn(value, 'reason')) {
      if (value.value === null && (typeof value.reason !== 'string' || !value.reason.trim())) errors.push(`${path}: unknown value requires a reason`);
      if (value.value !== null && value.reason !== null) errors.push(`${path}: known value must have null reason`);
    }
  }
}

function indexed<T>(items: readonly T[], key: (item: T) => string, path: string, errors: string[]): Map<string, T> {
  const result = new Map<string, T>();
  for (const item of items) {
    const id = key(item);
    if (result.has(id)) errors.push(`${path}: duplicate id ${id}`);
    else result.set(id, item);
  }
  return result;
}

/** The caller checks cardId against the catalog and supplies its name to validate known permissions. Benefits may be new discoveries. */
export function validateResearchDossier(value: unknown, expectedCardName?: string): string[] {
  const errors: string[] = [];
  schemaErrors(value, schema, 'dossier', errors);
  if (errors.length) return errors;
  const dossier = value as ResearchDossier;
  const sources = indexed(dossier.sources, (source) => source.id, 'dossier.sources', errors);
  const benefits = indexed(dossier.benefits, (benefit) => benefit.benefit_id, 'dossier.benefits', errors);
  const observations = indexed(dossier.market_observations, (observation) => observation.id, 'dossier.market_observations', errors);
  indexed([...dossier.official_facts, ...dossier.unofficial_reports], (claim) => claim.id, 'dossier claims', errors);
  indexed(dossier.model_estimates, (estimate) => estimate.id, 'dossier.model_estimates', errors);
  indexed(dossier.public_employer_offers, (offer) => offer.id, 'dossier.public_employer_offers', errors);
  indexed(dossier.assets, (asset) => asset.id, 'dossier.assets', errors);

  const sourceRef = (id: string, path: string, kinds?: readonly DossierSource['kind'][]): DossierSource | undefined => {
    const source = sources.get(id);
    if (!source) errors.push(`${path}: unknown source ${id}`);
    else if (kinds && !kinds.includes(source.kind)) errors.push(`${path}: source ${id} has incompatible kind ${source.kind}`);
    return source;
  };
  const dates = (start: DossierValue<string>, end: DossierValue<string>, path: string): void => {
    if (start.value !== null && end.value !== null && start.value > end.value) errors.push(`${path}: end date precedes start date`);
  };
  const citation = (entry: DossierCitation, path: string, kinds?: readonly DossierSource['kind'][]): DossierSource | undefined => {
    dates(entry.effective_from, entry.effective_to, path);
    return sourceRef(entry.source_id, `${path}.source_id`, kinds);
  };
  const pathDomain = (field: DossierValue<string>, domain: DossierDomain, path: string): void => {
    if (field.value !== null && field.value.split(/[.[]/, 1)[0] !== domain) errors.push(`${path}: field path does not match domain`);
  };
  // Coverage is at schema-leaf granularity; an actual array item ID maps to its [*] template.
  const templatePath = (path: string): string => path.replace(/\[[a-z0-9-]+\]/g, '[*]');
  const applicable = (entry: DossierCitation): boolean => {
    const source = sources.get(entry.source_id);
    return !!source && (entry.effective_from.value === null || entry.effective_from.value <= source.checked_at) &&
      (entry.effective_to.value === null || entry.effective_to.value >= source.checked_at);
  };
  const supportedOfficialCitation = (entry: DossierCitation): boolean =>
    entry.status === 'supported' && sources.get(entry.source_id)?.kind === 'official' && applicable(entry) &&
    (!!entry.quotation.value?.trim() || !!entry.locator.value?.trim());
  const claimsByTemplate = new Map<string, DossierClaim[]>();
  for (const [claims, kind] of [[dossier.official_facts, 'official'], [dossier.unofficial_reports, 'unofficial']] as const) {
    for (const claim of claims) {
      if (claim.field_path.value === null || claim.reported_value_json.value === null ||
        sources.get(claim.citation.source_id)?.kind !== kind || !applicable(claim.citation)) continue;
      const key = templatePath(claim.field_path.value);
      const list = claimsByTemplate.get(key);
      if (list) list.push(claim);
      else claimsByTemplate.set(key, [claim]);
    }
  }
  for (const source of dossier.sources) {
    if (source.video?.published_on.value && source.video.published_on.value > source.checked_at) errors.push(`dossier.sources.${source.id}.video.published_on: after checked_at`);
    if (source.video?.duration_seconds.value !== null && source.video?.duration_seconds.value !== undefined && !Number.isInteger(source.video.duration_seconds.value)) errors.push(`dossier.sources.${source.id}.video.duration_seconds: expected whole seconds`);
  }
  const coveredPaths = new Set<string>();
  for (const [index, entry] of dossier.coverage.entries()) {
    const path = `dossier.coverage[${index}]`;
    pathDomain(entry.field_path, entry.domain, path);
    if (entry.field_path.value !== null) {
      if (coveredPaths.has(entry.field_path.value)) errors.push(`${path}: duplicate coverage path ${entry.field_path.value}`);
      coveredPaths.add(entry.field_path.value);
    }
    if ((entry.status === 'not_reviewed' || entry.status === 'unavailable') && entry.reason.value === null) errors.push(`${path}: ${entry.status} requires a reason`);
    if ((entry.status === 'reviewed' || entry.status === 'partial' || entry.status === 'conflicting') && !entry.source_ids.length) errors.push(`${path}: ${entry.status} requires reviewed sources`);
    for (const id of entry.source_ids) sourceRef(id, `${path}.source_ids`);
    if (entry.status === 'reviewed' || entry.status === 'partial' || entry.status === 'conflicting') {
      const evidence = entry.field_path.value === null ? [] : (claimsByTemplate.get(templatePath(entry.field_path.value)) ?? []).filter((claim) =>
        claim.domain === entry.domain && (entry.field_path.value!.includes('[*]') || claim.field_path.value === entry.field_path.value));
      const allowedStatuses = entry.status === 'reviewed' ? ['supported'] : entry.status === 'conflicting' ? ['conflicting'] : ['supported', 'unverified', 'conflicting'];
      for (const id of entry.source_ids) {
        if (!evidence.some((claim) => claim.citation.source_id === id && allowedStatuses.includes(claim.citation.status))) {
          errors.push(`${path}: ${entry.status} source ${id} requires applicable field-specific ${allowedStatuses.join('/')} claim`);
        }
      }
    }
  }
  for (const { path } of coveragePaths) if (!coveredPaths.has(path)) errors.push(`dossier.coverage: missing schema leaf ${path}`);
  for (const [name, claims, kinds] of [
    ['official_facts', dossier.official_facts, ['official']],
    ['unofficial_reports', dossier.unofficial_reports, ['unofficial']],
  ] as const) {
    for (const [index, claim] of claims.entries()) {
      const path = `dossier.${name}[${index}]`;
      pathDomain(claim.field_path, claim.domain, path);
      citation(claim.citation, `${path}.citation`, kinds);
      if (claim.reported_value_json.value !== null) {
        try { JSON.parse(claim.reported_value_json.value); } catch { errors.push(`${path}.reported_value_json: invalid JSON`); }
      }
    }
  }
  for (const [index, benefit] of dossier.benefits.entries()) {
    for (const name of ['transfer', 'gifting', 'resale'] as const) {
      const permission = benefit[name];
      const path = `dossier.benefits[${index}].${name}`;
      if (permission.value === null && (typeof permission.reason !== 'string' || !permission.reason.trim())) errors.push(`${path}: unknown permission requires a reason`);
      if (permission.value !== null && permission.reason !== null) errors.push(`${path}: known permission must have null reason`);
      for (const [citationIndex, entry] of permission.citations.entries()) citation(entry, `${path}.citations[${citationIndex}]`, ['official']);
      if (permission.value !== null && (!permission.citations.some(supportedOfficialCitation) ||
        permission.citations.some((entry) => entry.status === 'conflicting' || entry.status === 'unverified'))) errors.push(`${path}: known permission requires unconflicted supported official evidence effective when checked with a quotation or locator`);
      if (permission.value !== null) {
        const officialClaim = (field: string, expected: unknown, sourceId: string): boolean => dossier.official_facts.some((claim) => {
          if (claim.field_path.value !== field || claim.citation.source_id !== sourceId ||
            !supportedOfficialCitation(claim.citation) || claim.reported_value_json.value === null) return false;
          try { return JSON.parse(claim.reported_value_json.value) === expected; } catch { return false; }
        });
        const benefitField = `benefits_catalog[${benefit.benefit_id}].benefit_name`;
        const permissionField = `benefits_catalog[${benefit.benefit_id}].issuer_terms.${name === 'transfer' ? 'transfer_allowed' : name === 'gifting' ? 'gifting_allowed' : 'resale_allowed'}`;
        let hasLink = false;
        let hasPermission = false;
        let hasEvidence = false;
        for (const entry of permission.citations) {
          if (!supportedOfficialCitation(entry)) continue;
          const linked = typeof expectedCardName === 'string' && expectedCardName.trim().length > 0 &&
            officialClaim('identity.name', expectedCardName, entry.source_id) && officialClaim(benefitField, benefit.name, entry.source_id);
          const matching = officialClaim(permissionField, permission.value === 'allowed', entry.source_id);
          hasLink ||= linked;
          hasPermission ||= matching;
          hasEvidence ||= linked && matching;
        }
        if (!hasLink) errors.push(`${path}: known permission requires supported official claims linking the named benefit and exact catalog card name from the same source`);
        if (!hasPermission) errors.push(`${path}: known permission requires matching supported official benefit-specific permission claim`);
        if (hasLink && hasPermission && !hasEvidence) {
          errors.push(`${path}: known permission requires the card, benefit and permission claims from the same cited official source`);
        }
      }
    }
  }
  for (const [index, observation] of dossier.market_observations.entries()) {
    const path = `dossier.market_observations[${index}]`;
    if (!benefits.has(observation.benefit_id)) errors.push(`${path}: unknown benefit ${observation.benefit_id}`);
    const source = citation(observation.citation, `${path}.citation`, ['market', 'unofficial']);
    if (source && observation.observed_on > source.checked_at) errors.push(`${path}.observed_on: after source checked_at`);
    if (observation.amount.value !== null && observation.currency.value === null) errors.push(`${path}: known amount requires currency`);
  }
  for (const [index, estimate] of dossier.model_estimates.entries()) {
    const path = `dossier.model_estimates[${index}]`;
    const benefit = benefits.get(estimate.benefit_id);
    if (!benefit) errors.push(`${path}: unknown benefit ${estimate.benefit_id}`);
    const amounts = [estimate.minimum.value, estimate.base.value, estimate.maximum.value];
    if (estimate.kind !== 'retail_full_price' && estimate.minimum.value !== estimate.base.value) errors.push(`${path}: resale minimum and base must be the same conservative modeled estimate`);
    for (let left = 0; left < amounts.length; left++) for (let right = left + 1; right < amounts.length; right++) {
      const a = amounts[left]; const b = amounts[right];
      if (a !== null && a !== undefined && b !== null && b !== undefined && a > b) errors.push(`${path}: minimum, base and maximum must be ordered`);
    }
    if (amounts.some((amount) => amount !== null) && estimate.currency.value === null) errors.push(`${path}: known amount requires currency`);
    if (amounts.some((amount) => amount !== null && amount > 0) && !estimate.source_ids.length && !estimate.observation_ids.length) errors.push(`${path}: positive estimate requires supporting sources or observations`);
    if (estimate.kind === 'resale_executable' && benefit?.resale.value !== 'allowed' && amounts.some((amount) => amount !== null && amount > 0)) errors.push(`${path}: positive executable resale requires allowed permission`);
    for (const id of estimate.source_ids) sourceRef(id, `${path}.source_ids`);
    for (const id of estimate.observation_ids) {
      const observation = observations.get(id);
      if (!observation) errors.push(`${path}.observation_ids: unknown observation ${id}`);
      else {
        if (observation.benefit_id !== estimate.benefit_id) errors.push(`${path}.observation_ids: observation ${id} belongs to another benefit`);
        if (observation.unit !== estimate.unit || (observation.currency.value !== null && estimate.currency.value !== null && observation.currency.value !== estimate.currency.value)) errors.push(`${path}.observation_ids: observation ${id} has incompatible unit or currency`);
      }
    }
  }
  for (const [index, offer] of dossier.public_employer_offers.entries()) {
    const path = `dossier.public_employer_offers[${index}]`;
    dates(offer.starts_on, offer.ends_on, path);
    citation(offer.citation, `${path}.citation`, ['official', 'unofficial']);
  }
  for (const [index, asset] of dossier.assets.entries()) {
    const path = `dossier.assets[${index}]`;
    citation(asset.citation, `${path}.citation`, ['official', 'unofficial', 'asset']);
    if (asset.reuse_status === 'permitted' && (asset.license.value === null || asset.citation.status !== 'supported')) errors.push(`${path}: permitted reuse requires a license and supported citation`);
  }
  return errors;
}
