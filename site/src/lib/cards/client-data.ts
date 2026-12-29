// Client-side fetch + in-memory cache for /cards/data/index.json and per-issuer full CardDoc files.
import { useEffect, useState } from 'react';
import { BASE_PATH } from '@/lib/site';
import type { CardDoc, CardIndexFile, IndexCard } from './types.ts';

let indexPromise: Promise<readonly IndexCard[]> | null = null;
const issuerCache = new Map<string, Promise<readonly CardDoc[]>>();

export function fetchCardIndex(): Promise<readonly IndexCard[]> {
  if (!indexPromise) {
    indexPromise = fetch(`${BASE_PATH}/data/index.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load card index (HTTP ${res.status})`);
        return res.json() as Promise<CardIndexFile>;
      })
      .then((data) => data.cards)
      .catch((err: unknown) => {
        indexPromise = null;
        throw err;
      });
  }
  return indexPromise;
}

export function fetchIssuerCards(issuerId: string): Promise<readonly CardDoc[]> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(issuerId)) {
    return Promise.reject(new Error('Invalid issuer id'));
  }
  const existing = issuerCache.get(issuerId);
  if (existing) return existing;
  const req = fetch(`${BASE_PATH}/data/cards/${issuerId}.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Could not load issuer cards (HTTP ${res.status})`);
      return res.json() as Promise<CardDoc[]>;
    })
    .catch((err: unknown) => {
      issuerCache.delete(issuerId);
      throw err;
    });
  issuerCache.set(issuerId, req);
  return req;
}

/** Loads only selected issuers. Shared promises are cached; obsolete selection results stay hidden. */
export function useSelectedCards(selected: readonly IndexCard[]): {
  readonly cards: readonly CardDoc[];
  readonly loading: boolean;
  readonly error: string | null;
} {
  const key = JSON.stringify(selected.map((card) => [card.issuerId, card.id]));
  const [result, setResult] = useState<{
    key: string;
    cards: readonly CardDoc[];
    error: string | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const selection = JSON.parse(key) as [string, string][];
    if (selection.length === 0) return;
    const issuers = [...new Set(selection.map(([issuer]) => issuer))];
    Promise.all(issuers.map(fetchIssuerCards))
      .then((groups) => {
        const docs = new Map<string, CardDoc>();
        for (const group of groups) {
          for (const card of group) docs.set(`${card.issuerId}/${card.id}`, card);
        }
        const cards = selection.map(([issuer, id]) => {
          const card = docs.get(`${issuer}/${id}`);
          if (!card) throw new Error('A selected card is missing from its issuer data. Please reload the page.');
          return card;
        });
        if (active) setResult({ key, cards, error: null });
      })
      .catch((err: unknown) => {
        if (active) setResult({ key, cards: [], error: err instanceof Error ? err.message : String(err) });
      });
    return () => { active = false; };
  }, [key]);

  if (selected.length === 0) return { cards: [], loading: false, error: null };
  if (result?.key !== key) return { cards: [], loading: true, error: null };
  return { cards: result.cards, loading: false, error: result.error };
}

export function useCardIndex(): {
  readonly cards: readonly IndexCard[] | null;
  readonly error: string | null;
  readonly loading: boolean;
} {
  const [cards, setCards] = useState<readonly IndexCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCardIndex()
      .then((data) => {
        if (active) setCards(data);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  return { cards, error, loading: cards === null && error === null };
}
