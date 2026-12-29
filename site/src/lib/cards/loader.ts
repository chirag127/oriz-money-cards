// Server-only build-time loader for data/cards/*.json. Never import this from a 'use client' component.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compareSummary, toIndexCard } from './engine.ts';
import { assertCatalogPreserved, assertResearchOverlay, enrichCard, type ResearchOverlay } from './research.ts';
import type { CardDoc, CardType, IndexCard } from './types.ts';

const CARDS_DIR = resolve(process.cwd(), 'src', 'data', 'cards');
const RESEARCH_DIR = resolve(CARDS_DIR, '..', 'research');

let cached: CardDoc[] | null = null;

/** Only direct JSON overlays are read; generated research queues live in public data. */
export function loadResearchOverlays(dir = RESEARCH_DIR): ResearchOverlay[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((file) => file.endsWith('.json')).sort().map((file) => {
    const overlay: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    assertResearchOverlay(overlay);
    return overlay;
  });
}

export function loadAllCards(dir = CARDS_DIR, researchDir = resolve(dir, '..', 'research')): CardDoc[] {
  const useCache = dir === CARDS_DIR && researchDir === RESEARCH_DIR;
  if (cached && useCache) return cached;
  if (!existsSync(dir)) return [];
  const source: CardDoc[] = [];
  const ids = new Set<string>();
  for (const file of readdirSync(dir).filter((file) => file.endsWith('.json')).sort()) {
    const raw: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (!Array.isArray(raw)) throw new Error(`Catalog file ${file} must contain an array`);
    for (const value of raw) {
      if (!value || typeof value !== 'object' || typeof value.id !== 'string' ||
        typeof value.name !== 'string' || typeof value.issuerId !== 'string' || typeof value.issuerName !== 'string') {
        throw new Error(`Catalog file ${file} contains an invalid card identity`);
      }
      if (ids.has(value.id)) throw new Error(`Duplicate card ID: ${value.id}`);
      ids.add(value.id);
      source.push(value as CardDoc);
    }
  }
  const byCard = new Map<string, ResearchOverlay[]>();
  for (const overlay of loadResearchOverlays(researchDir)) {
    if (!ids.has(overlay.cardId)) throw new Error(`Research overlay references unknown card ID: ${overlay.cardId}`);
    const entries = byCard.get(overlay.cardId) ?? [];
    entries.push(overlay);
    byCard.set(overlay.cardId, entries);
  }
  const cards = source.map((card) => ({ ...card, detail: enrichCard(card, byCard.get(card.id)) }));
  assertCatalogPreserved(source, cards);
  cards.sort((a, b) => a.issuerName.localeCompare(b.issuerName, 'en') || a.name.localeCompare(b.name, 'en'));
  if (useCache) cached = cards;
  return cards;
}

export function getCardById(id: string): CardDoc | undefined {
  return loadAllCards().find((c) => c.id === id);
}

/** Checked cards (high or medium confidence) get their own pre-rendered SEO detail page. */
export function getVerifiedCards(): CardDoc[] {
  return loadAllCards().filter((c) => c.confidence !== 'low');
}

export interface IssuerInfo {
  readonly id: string;
  readonly name: string;
  readonly kind: string | null;
  readonly total: number;
  readonly verified: number;
  readonly byType: Record<CardType, number>;
}

export function getIssuers(): IssuerInfo[] {
  const map = new Map<string, IssuerInfo>();
  for (const c of loadAllCards()) {
    let entry = map.get(c.issuerId);
    if (!entry) {
      entry = {
        id: c.issuerId,
        name: c.issuerName,
        kind: c.issuerKind,
        total: 0,
        verified: 0,
        byType: { credit: 0, debit: 0, prepaid: 0, forex: 0, corporate: 0 },
      };
      map.set(c.issuerId, entry);
    }
    (entry as { total: number }).total += 1;
    (entry.byType as Record<CardType, number>)[c.type] += 1;
    if (c.confidence !== 'low') (entry as { verified: number }).verified += 1;
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'en'));
}

export function getCardsByIssuer(issuerId: string): CardDoc[] {
  return loadAllCards().filter((c) => c.issuerId === issuerId);
}

export interface PopularPair {
  readonly title: string;
  readonly ids: readonly [string, string];
  readonly summary: string;
}

/** Build-time comparison summaries for popular Indian credit card pairs found in the catalog. */
export function getPopularPairs(): PopularPair[] {
  const byId = new Map(loadAllCards().map((card) => [card.id, card]));
  const candidates: readonly [string, string, string][] = [
    ['HDFC Millennia vs SBI Cashback', 'hdfc-millennia-credit-card', 'sbi-card-cashback'],
    ['HDFC Regalia Gold vs Axis Atlas', 'hdfc-regalia-gold-credit-card', 'axis-atlas-credit-card'],
    [
      'Amazon Pay ICICI vs Flipkart Axis',
      'icici-amazon-pay-credit-card',
      'axis-flipkart-credit-card',
    ],
    [
      'HDFC Infinia vs ICICI Emeralde Private',
      'hdfc-infinia-credit-card',
      'icici-emeralde-private-metal-credit-card',
    ],
    ['SBI SimplyCLICK vs SBI SimplySAVE', 'sbi-card-simplyclick', 'sbi-card-simply-save'],
    [
      'Amex Membership Rewards vs Amex Platinum Travel',
      'american-express-membership-rewards-credit-card',
      'american-express-platinum-travel-credit-card',
    ],
    ['HDFC Swiggy vs Axis Airtel', 'hdfc-swiggy-credit-card', 'axis-airtel-credit-card'],
    ['IDFC First Millennia vs Kotak 811', 'idfc-first-bank-first-millennia', 'kotak-kotak-811-credit-card'],
  ];

  const pairs: PopularPair[] = [];
  for (const [title, idA, idB] of candidates) {
    const a = byId.get(idA);
    const b = byId.get(idB);
    if (!a || !b || a.type !== 'credit' || b.type !== 'credit' || a.id === b.id) continue;
    const rows: IndexCard[] = [toIndexCard(a), toIndexCard(b)];
    pairs.push({ title, ids: [a.id, b.id], summary: compareSummary(rows) });
  }
  return pairs;
}
