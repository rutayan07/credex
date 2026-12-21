# Meterline LLM Cost Optimizer

Meterline LLM Cost Optimizer is a free web app for Meterline's visitors: they will describe an LLM API workload and receive a deterministic cost breakdown and savings estimate. This repository currently contains the Next.js App Router app with the accessible workload intake form, review gate, results view with per-lever breakdown and eligible options, sourced pricing data, tier catalog, and deterministic cost engine.

## Quick start

```bash
npm install
npm run dev
npm test
npm run build
npm run gen:docs
```

Environment variables: none needed yet.

## Generated docs

`npm run gen:docs` regenerates `PRICING_SOURCES.md` and `MODEL_TIERS.md` from `src/data/pricing.ts` and `src/data/tiers.ts`. Do not edit those files by hand; update the source data and run `npm run gen:docs` again.
