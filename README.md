# Meterline LLM Cost Optimizer

Meterline LLM Cost Optimizer is a free web app for Meterline's visitors: they describe an LLM API workload and receive a deterministic cost breakdown and savings estimate. This repository contains the Next.js App Router app with the accessible workload form and local persistence, an optional plain-English intake that fills that form and marks every value it guessed, an explicit review gate, a results view with per-lever breakdown and top eligible options, sourced pricing data, a quality tier catalog, a deterministic cost engine, and generated pricing and tier docs.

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

Environment variables: none needed for the calculator. It runs, calculates and deploys with no `.env` file at all.

The optional AI intake is off until it is configured. To turn it on, set `GEMINI_API_KEY` (or `GROQ_API_KEY` with `LLM_PROVIDER=groq`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `IP_HASH_SALT`, and run `db/schema.sql` once in the Supabase SQL editor. Without them `POST /api/intake` answers `disabled` and the page renders the manual form alone. `.env.example` lists every variable with a one-line comment.

## Generated docs

`npm run gen:docs` regenerates `PRICING_SOURCES.md` and `MODEL_TIERS.md` from `src/data/pricing.ts` and `src/data/tiers.ts`. Do not edit those files by hand; update the source data and run `npm run gen:docs` again.
