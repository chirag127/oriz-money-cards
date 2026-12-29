import { SearchIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Input, Label } from '@/components/ui/fields';
import { Badge } from '@/components/ui/primitives';
import type { IndexCard } from '@/lib/cards/types';

interface CardPickerProps {
  readonly cards: readonly IndexCard[] | null;
  readonly label: string;
  readonly onPick: (card: IndexCard) => void;
  /** Only offer cards that pass this test (for example cards with a recorded forex markup). */
  readonly filter?: (card: IndexCard) => boolean;
  readonly exclude?: readonly string[];
  readonly placeholder?: string;
}

/** Search box that lists up to 8 matching cards from the index. */
export function CardPicker({ cards, label, onPick, filter, exclude = [], placeholder }: CardPickerProps) {
  const id = useId();
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!cards || words.length === 0) return [];
    return cards
      .filter((c) => !exclude.includes(c.id) && (!filter || filter(c)))
      .filter((c) => {
        const hay = `${c.name} ${c.issuerName}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 8);
  }, [cards, query, filter, exclude]);

  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={`${id}-q`}>{label}</Label>
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={`${id}-q`}
          name="card-search"
          type="search"
          aria-label={`${label}: search by card or issuer`}
          aria-describedby={`${id}-status`}
          aria-controls={matches.length > 0 ? `${id}-results` : undefined}
          className="min-w-0 pl-9"
          value={query}
          placeholder={cards ? (placeholder ?? 'Type a bank or card name') : 'Loading cards…'}
          disabled={!cards}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </div>
      <p id={`${id}-status`} role="status" className="text-xs text-muted-foreground">
        {!cards ? 'Loading card catalog.' : !query.trim() ? 'Type a bank or card name, then choose a result.' : matches.length === 0 ? 'No matching cards. Try a different bank or card name.' : `Showing ${matches.length} matching ${matches.length === 1 ? 'card' : 'cards'}${matches.length === 8 ? ' (up to 8)' : ''}.`}
      </p>
      {matches.length > 0 && (
        <ul id={`${id}-results`} className="divide-y rounded-md border" aria-label={`${label} results`}>
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  onPick(c);
                  setQuery('');
                }}
              >
                <span className="min-w-0 break-words">
                  <span className="font-medium">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">{c.issuerName}</span>
                </span>
                {c.confidence === 'low' && <Badge variant="outline">Not checked</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
