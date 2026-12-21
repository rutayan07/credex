# Meterline LLM Cost Optimizer

Meterline LLM Cost Optimizer is a free web app for Meterline's visitors: they describe an LLM API workload and receive a deterministic cost breakdown and savings estimate. This repository contains the Next.js App Router app with the accessible workload intake form and local persistence, explicit review gate, results view with per-lever breakdown and top eligible options, sourced pricing data, quality tier catalog, deterministic cost engine, and generated pricing and tier docs.

**Live app:** https://credex-meterline.netlify.app/

## Quick start

```bash
npm ci
npm run dev
npm test
npm run typecheck
npm run lint
npm run build
npm run check:pricing
npm run gen:docs
```

Environment variables: none needed. No `.env` file is required.

## Generated docs

`npm run gen:docs` regenerates `PRICING_SOURCES.md` and `MODEL_TIERS.md` from `src/data/pricing.ts` and `src/data/tiers.ts`. Do not edit those files by hand; update the source data and run `npm run gen:docs` again.
