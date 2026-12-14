# Oriz Money Cards

Free Indian card tools at [oriz.in/money/cards](https://oriz.in/money/cards/): a screener for 2,900+ credit,
debit, prepaid and forex cards, side-by-side compare, best card for your monthly spend, lounge finder, reward
value, fee waiver, forex markup and minimum-due interest calculators, and a CSV statement categorizer.
Everything runs in your browser.

Information only, not financial advice. Confirm terms in the issuer's KFS and MITC.

```sh
cd site
pnpm install
pnpm build     # static output in site/out/ under /money/cards/
pnpm preview
```

Astro 7 static site with React islands, Tailwind v4 and shadcn/ui, using the `oriz-kit` shell. This repo lives
at `oriz-site/subs/oriz-money/subs/oriz-money-cards/` and needs the `oriz-kit` repo at
`oriz-site/subs/oriz-kit/` (the `file:` dependencies point there). Old URLs under `/apps/cards/` and `/cards/`
redirect through `site/src/public/_redirects`.

See `AGENTS.md` and `okf/`. MIT licensed.
