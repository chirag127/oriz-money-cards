# Oriz Money Cards

Free Indian card tools at [oriz.in/money/cards](https://oriz.in/money/cards/): a screener for 2,900+ credit,
debit, prepaid and forex cards, side-by-side compare, best card for your monthly spend, lounge finder, reward
value, fee waiver, forex markup and minimum-due interest calculators, and a CSV statement categorizer.
Everything runs in your browser. The redesigned catalog includes 21 editorial categories, bank directories,
full card profiles, and a local-spend estimator with Recharts and matching scenario tables. Unsupported
benefit prices and resale assumptions stay unknown; they are never filled with invented values.

Official-source starter research supplements the original catalog without replacing its records or IDs.
Each researched field retains its source and check date. The remaining catalog has an explicit research
queue; a source link does not mean an entire card has been verified.

Information only, not financial advice. Confirm terms in the issuer's KFS and MITC.

```sh
cd site
pnpm install
pnpm build     # static output in site/out/ under /money/cards/
pnpm preview
```

Astro 7 static site with React islands, Tailwind v4 and shadcn/ui, using the `oriz-kit` shell. This repo lives
at `oriz-site/subs/oriz-money/subs/oriz-money-cards/` and needs the supported `oriz-kit` repo at
`oriz-site/subs/oriz-misc/subs/oriz-kit/` (the `file:` dependencies point there). Old URLs under `/apps/cards/` and `/cards/`
redirect through `site/src/public/_redirects`.

The build validates the research schema and preserves the last complete data generation if publication
fails. Generated data includes the slim index, issuer records, complete per-card records, banks registry,
and starter/full-catalog research queues. Private spend stays in the tab, not URLs or telemetry. This
Cards build does not load advertising or analytics scripts.

See `AGENTS.md` and `okf/`. MIT licensed.
