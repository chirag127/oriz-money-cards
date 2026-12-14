# Oriz Money Cards: agent instructions

Free Indian card tools at `oriz.in/money/cards/`: card screener, compare, best card for your spend, lounge
finder, reward value, fee waiver, forex markup, minimum-due interest and a CSV statement categorizer.
Everything runs in the browser. Read `okf/index.md` first.

## Location

- Repo `chirag127/oriz-money-cards`, at `oriz-site/subs/oriz-money/subs/oriz-money-cards/`.
- Moved from `oriz-apps-oriz-cards` (Next.js) and rebuilt on Astro. The old copy under `oriz-apps` is retired.
- The website is in `site/`. `subs/` is reserved for child repos (none yet).
- `@chirag127/oriz-shell` and `@chirag127/oriz-design` come from `oriz-site/subs/oriz-kit` via `file:`.
  The other kit packages are tarballs in `site/vendor/`.

## Stack

- Astro 7, `output: 'static'`, `trailingSlash: 'always'`, assets in `/money/cards/_astro/`.
- React islands (`client:load`) for the tools, Tailwind v4, shadcn/ui, Lucide icons.
- Pages in `site/src/pages/money/cards/`. Layout `site/src/layouts/CardsLayout.astro`.
- In-site links in React use `src/components/Link.tsx`, which adds the `/money/cards` base path.

## Commands (run in `site/`)

| Job | Command |
| --- | --- |
| Install | `pnpm install` |
| Type-check | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Unit tests | `pnpm test` |
| Build | `pnpm build` (1,641 pages) |

## Rules

- Card data is `site/src/data/cards/<issuer>.json` (CardDoc, `src/lib/cards/types.ts`). Unknown values are
  `null`, never 0. `scripts/build-data.ts` writes `src/public/money/cards/data/` (git-ignored) before each build.
- No AI picks cards or categories. Optional AI only explains numbers the tool already computed. Each helper
  passes a `feature` id from `AI_FEATURES` in `src/lib/ai.ts`, which sets its privacy floor.
- Unchecked (low confidence) cards are marked "Not checked yet" and their pages are `noindex`.
- Redirects live in `site/src/public/_redirects`. Do not add Worker routes here.
- OKF notes in `okf/`. Update in place. Never create `log.md` or `CLAUDE.md`.
