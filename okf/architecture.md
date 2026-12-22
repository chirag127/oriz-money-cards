---
type: Architecture
title: "Architecture"
description: "Routes, build pipeline, data files and hosting of oriz-money-cards."
tags: [architecture]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
---

# Architecture

## Routes (under /money/cards/)

- / home, /finder/, /compare/, /pick/, /lounge/, /rewards/, /fee-waiver/, /forex/, /interest/, /statement/:
  tool pages from site/src/pages/money/cards/[tool].astro and components/ToolPage.astro with WebApplication,
  HowTo, FAQPage and BreadcrumbList JSON-LD. Tool copy lives in src/lib/cards/registry.ts.
- /c/<id>/: pre-rendered page for every checked card and every credit card (about 1,400 pages).
- /card/?id=<id>&issuer=<issuer>: client page for the other cards, read from /money/cards/data/cards/<issuer>.json.
- /issuers/, /issuers/<issuer>/, /privacy/, /sitemap.xml.

## Build

1. scripts/build-data.ts reads src/data/cards/*.json and writes src/public/money/cards/data/index.json and per-issuer files.
2. astro build exports to site/out/ (1,641 pages, about 1,900 files).
3. _redirects maps /apps/cards/* and /cards/* to /money/cards/:splat (301). _headers sets cache rules.

## History

Rebuilt from Next.js 16 static export to Astro 7 with React islands on 2026-12-14 (moved from oriz-apps-oriz-cards).
Pagefind search and the JS budget script were not carried over yet; the kit header has its own search palette.
