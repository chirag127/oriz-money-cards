// Server-only canonical dossier loader. Never import this from a client component.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateResearchDossier, type ResearchDossier } from './research-dossier.ts';
import { blockedOfficialHost } from './official-source-registry.ts';
import { publicPublicationUrl } from './publication-policy.ts';
import { toPublicResearchDossier } from './public-dossier.ts';
import type { CardDoc } from './types.ts';

const DOSSIERS_DIR = resolve(process.cwd(), 'src', 'data', 'dossiers');
const safeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function assertPublicUrl(raw: string, file: string): void {
  if (!publicPublicationUrl(raw)) throw new Error(`Dossier ${file}: URL is not safe for public publication`);
}

/** Validate every canonical sidecar before publishing anything. */
export function loadResearchDossiers(cards: readonly CardDoc[], dir = DOSSIERS_DIR): Map<string, ResearchDossier> {
  const dossiers = new Map<string, ResearchDossier>();
  if (!existsSync(dir)) return dossiers;
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json')).sort()) {
    const id = file.slice(0, -5);
    if (!safeId.test(id)) throw new Error(`Invalid dossier filename: ${file}`);
    if (!byId.has(id)) throw new Error(`Unknown card dossier: ${file}`);
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (error) {
      throw new Error(`Cannot read dossier ${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const errors = validateResearchDossier(value, byId.get(id)!.name);
    if (errors.length) throw new Error(`Invalid dossier ${file}: ${errors.join('; ')}`);
    const dossier = value as ResearchDossier;
    if (dossier.cardId !== id) throw new Error(`Dossier ${file}: cardId does not match filename`);
    for (const source of dossier.sources) {
      assertPublicUrl(source.url, file);
      if (source.kind === 'official') {
        const host = blockedOfficialHost(byId.get(id)!.issuerId, id, source.url);
        if (host) throw new Error(`Dossier ${file}: Unapproved official host ${host} for ${byId.get(id)!.issuerId}/${id}`);
      }
    }
    for (const asset of dossier.assets) assertPublicUrl(asset.asset_url, file);
    // A blank coverage template is not a researched dossier. Coverage itself remains explicit
    // whenever a sourced dossier exists; a source alone does not imply reviewed fields.
    if (dossier.sources.length) {
      const published = toPublicResearchDossier(dossier, byId.get(id)!.name);
      const publicationErrors = validateResearchDossier(published, byId.get(id)!.name);
      if (publicationErrors.length) throw new Error(`Invalid public dossier ${file}: ${publicationErrors.join('; ')}`);
      dossiers.set(id, published);
    }
  }
  return dossiers;
}

let cached: Map<string, ResearchDossier> | undefined;
export function getResearchDossier(id: string, cards: readonly CardDoc[]): ResearchDossier | null {
  cached ??= loadResearchDossiers(cards);
  return cached.get(id) ?? null;
}
