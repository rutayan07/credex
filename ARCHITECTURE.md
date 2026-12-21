# Architecture

## Scope of this build

The repository contains one route (`/`) and no server code. The workload form, the review step, the cost engine and the results view all run in the browser, and the pricing catalog ships with the bundle as typed TypeScript modules. There is no API route, no database, no email provider, no share URL and no LLM call anywhere in the tree. A guard test (`tests/guard/no-forbidden-imports.test.ts`) fails the build if `src/lib/engine` or `src/data` ever imports an LLM SDK or network module, or calls `fetch`.

So the plain-English intake (feature 2), lead capture (feature 5) and the shareable report URL (feature 6) are designed but not built. This document separates what runs from what is planned, because the difference matters for anyone reading the code.

## System diagram

```mermaid
flowchart TD
  subgraph browser["Browser: what runs today"]
    F["workload-form.tsx<br/>9 fields per line, zod validation on change"]
    LS[("localStorage<br/>meterline.workload.v1")]
    O["cost-optimizer.tsx<br/>editing -> reviewing -> results"]
    R["Review step<br/>definition lists, no cost yet"]
    E["calculate(lines, pricingCatalog)<br/>pure TypeScript"]
    V["results-view.tsx<br/>totals, levers, per-line, options"]
    P[("src/data/pricing.ts<br/>16 models, 6 providers")]
    T[("src/data/tiers.ts<br/>96 task placements")]
    F --> O
    F <--> LS
    O -->|"Review and calculate"| R
    R -->|"Confirm and calculate"| E
    E --> V
    P --> E
    T --> E
  end

  subgraph planned["Designed, not built"]
    TX["Plain-English textarea<br/>max 2000 chars"]
    API["Serverless function<br/>/api/intake"]
    LLM["LLM provider<br/>JSON schema output, 8s timeout"]
    Z["zod workloadSchema<br/>plus provenance mapping"]
    TX -.->|"POST"| API
    API -.-> LLM
    LLM -.-> Z
    Z -.->|"prefilled lines"| F
    API -.->|"any failure"| F
  end
```

## Data flow, as built

1. `workload-form.tsx` holds a draft per workload line: provider, model, requests per month, average input tokens, average output tokens, task type, quality requirement, repeated-prefix share, batchable share. Shares are typed as percentages and stored as 0 to 1. Changing the provider resets the model to that provider's first catalog entry, so a provider/model pair can never be mismatched in the form.
2. Every keystroke revalidates the draft against `workloadLineSchema`. Errors render inline through `aria-describedby`, the typed text stays as typed, and only a fully valid line array is written to `localStorage` under `meterline.workload.v1`. On load, stored data is validated again and discarded if it fails.
3. "Review and calculate" runs `workloadSchema` over every line. On failure the user stays in editing with a focused error summary. On success the flow moves to the review step, which reads every field back in definition lists.
4. "Confirm and calculate" is the only place `calculate()` is called. `cost-optimizer.tsx` models the flow as a discriminated union (`editing | reviewing | results`), so returning to edit structurally discards any previous result rather than leaving a stale one on screen.
5. `calculate()` runs the levers in a fixed order per line: downgrade to the cheapest quality-eligible model, then caching on that model, then batch on the batchable share, then routing to the cheapest tier-3 model, then the 20% committed-capacity assumption. Each step returns a running cost and a one-sentence reason, so per-lever savings are differences between consecutive running costs and cannot be double counted.
6. `results-view.tsx` renders headline totals, a lever table across lines, a per-line table of every running cost and saving, per-line reasons and flags, and the top three eligible options per line. Money is formatted only at this boundary; the engine keeps full precision.

## Data flow, as intended

The textarea posts the description to a serverless function. The function makes one model call with a JSON schema and a hard timeout, validates the reply against the same `workloadSchema` the form already uses, maps `null` fields to form defaults and marks them `inferred`, then returns lines to the form. The user reviews and edits exactly as they do now, and the same deterministic engine produces the report. Any failure (timeout, invalid JSON, schema mismatch, spend cap) returns an error and the manual form, which is the path that exists today.

## Why this stack

- **Next.js App Router.** The intake has to call an LLM from a server, because a key in the client bundle is a leak. One deploy can hold the page and the future `/api/intake` route, and the app deploys to Vercel without extra infrastructure. Today it also gives a static page that needs no runtime at all.
- **TypeScript.** The engine is arithmetic over a catalog. The `ModelId` and `ProviderName` unions make an unknown model a compile error rather than a runtime surprise, and the provider/model ownership check in the schema depends on those types.
- **zod.** One contract validates the form, the persisted payload and (later) the model's JSON. Writing a second schema for the LLM path would let the two drift.
- **Vitest.** The engine is pure functions, so tests need no DOM, no network and no clock.
- **Tailwind, no component library.** Layout and focus styles are visible in the markup, and there is no third-party component to audit for accessibility.
- **Pricing as data modules, docs generated from them.** `PRICING_SOURCES.md` and `MODEL_TIERS.md` are produced by `npm run gen:docs`, and an integrity test fails if the committed docs differ from the generator output. A price and its source URL cannot separate.

## How LLM cost and latency are bounded

Today: no LLM is called, so cost is zero and the report has no network latency at all after page load. The engine is synchronous arithmetic over 16 models, run once per report on the client.

Designed for the intake, none of which is built yet: one call per report, a single small model, `max_output_tokens` capped, JSON schema output so a malformed reply is rejected rather than parsed loosely, an 8 second timeout, one schema-repair retry at most, an input length cap, per-IP rate limiting, and a hard daily spend cap that disables the endpoint for the rest of the day and sends everyone to the manual form. Latency sits on the review step, before any number is shown, so a slow or failed call never blocks a report the user could have typed by hand.

## What changes at 10,000 reports a day

Ten thousand reports is about 0.12 per second averaged over a day, with launch traffic perhaps ten times that in a burst. The engine is O(lines x models): ten lines against sixteen models is 160 price evaluations per report, all in memory. That is not the bottleneck, and because it runs in the browser, the server only sees intake calls and, later, saved reports. What would change:

- The catalog moves from a compiled module to a versioned JSON document served from the server, so a price change is a data update and a saved report can record which catalog version it used.
- Reports get an id and a row (Neon Postgres), because the share URL and the email link both need durable storage. The engine stays the same function; it just runs on the server as well, from a shared package, so a stored report can be re-rendered.
- Open Graph images are rendered per report and cached by report id plus catalog version, since the same report is fetched many times when it is shared.
- The intake endpoint sits behind a queue with a rate limiter and a global daily cap; fallback to the manual form becomes the normal path under load rather than an error path.
- Logging shifts to intake failure rate, fallback rate, and the distribution of savings, which is the number that decides whether the tool is doing anything.

## Known gaps

- The results page shows lever contributions as a table, not the chart the brief asks for.
- No deployment URL exists in the repository, so the Lighthouse targets are unverified.
- Three of the six required MVP features (intake, lead capture, share URL) are not implemented.
- `src/lib/engine/index.ts` is a single 734-line module; splitting it per lever would make the tests easier to read.
