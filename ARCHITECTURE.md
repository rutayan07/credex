# Architecture

## Scope of this build

The repository has two routes. `/` is the calculator: the workload form, the review step, the cost engine and the results view all run in the browser, and the pricing catalog ships with the bundle as typed TypeScript modules. `/api/intake` is the only server code: it takes a plain-English description, makes one model call, validates the reply and hands back workload lines for the form to review. The cost engine never runs on the server and never touches the network; a guard test (`tests/guard/no-forbidden-imports.test.ts`) fails the build if `src/lib/engine` or `src/data` ever imports an LLM SDK or network module, or calls `fetch`.

The intake is built but switched off by default: with no provider key set, the page renders the manual form and nothing else. Setting `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `IP_HASH_SALT` turns it on. Lead capture (feature 5) and the shareable report URL (feature 6) are still designed only. This document separates what runs from what is planned, because the difference matters for anyone reading the code.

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

## Data flow of the intake

The textarea in `intake-box.tsx` posts the description to `POST /api/intake`. The route checks the length (20 to 2,000 characters), hashes the caller's address with `IP_HASH_SALT` and counts it against a one-hour window, reserves one request's estimated cost against the day's budget, then makes one model call with a JSON schema and an 8 second timeout. The reply is parsed, validated against the zod contract in `src/lib/llm/validate.ts`, mapped onto `WorkloadLine` with a per-field provenance, and run through the same `workloadSchema` the manual form uses as the final gate. `null` numbers take the form default and are marked `inferred`. The user reviews and edits exactly as they do now, and the same deterministic engine produces the report.

Every failure releases the budget reservation and returns a plain sentence with a machine reason: `disabled`, `rate-limited`, `cap-reached`, `timeout`, `invalid-output` or `provider-error`. The form below is untouched in all of them, which is the whole point of the fallback: a broken model call costs the user nothing but a sentence.

## Why this stack

- **Next.js App Router.** The intake has to call an LLM from a server, because a key in the client bundle is a leak. One deploy holds the page and the `/api/intake` route, and the app deploys to Vercel without extra infrastructure. The route is rendered on demand (`export const instant = false`) because the intake flag is read per request rather than baked in at build time.
- **TypeScript.** The engine is arithmetic over a catalog. The `ModelId` and `ProviderName` unions make an unknown model a compile error rather than a runtime surprise, and the provider/model ownership check in the schema depends on those types.
- **zod.** One contract validates the form, the persisted payload and the model's JSON. The intake adds a second schema for the provider reply, but its output still has to pass `workloadSchema`, so the two cannot drift into disagreeing about what a valid line is.
- **Vitest.** The engine is pure functions, so tests need no DOM, no network and no clock.
- **Tailwind, no component library.** Layout and focus styles are visible in the markup, and there is no third-party component to audit for accessibility.
- **Pricing as data modules, docs generated from them.** `PRICING_SOURCES.md` and `MODEL_TIERS.md` are produced by `npm run gen:docs`, and an integrity test fails if the committed docs differ from the generator output. A price and its source URL cannot separate.

## How LLM cost and latency are bounded

The calculator itself calls no LLM: cost is zero and the report has no network latency at all after page load. The engine is synchronous arithmetic over 16 models, run once per report on the client.

The intake is bounded on seven axes, all enforced in code rather than by prompt wording:

- **One call per intake**, to one small model (`LLM_MODEL`, default `gemini-3.5-flash-lite`), at temperature 0.
- **Output capped** at 1,200 tokens, in JSON mode, with zod as the gate so a malformed reply is rejected rather than parsed loosely. Gemini's `responseSchema` was the first attempt and Gemini refused it with `400 INVALID_ARGUMENT: the specified schema produces a constraint that has too many states`; eleven fields with nullable values is more optionality than its structured-output constraint solver will serve. The prompt states the exact shape instead, and the zod contract is what actually enforces it.
- **An 8 second timeout** through `AbortSignal.timeout`.
- **Input capped** at 2,000 characters.
- **Per-IP limit** of 10 an hour, keyed by a salted hash plus the window index, so no address is ever stored.
- **A daily spend cap** (`LLM_DAILY_USD_CAP`) and request cap (`LLM_DAILY_REQUEST_CAP`) reserved atomically in Postgres before the call, and released if the call fails.
- **Fail closed everywhere.** A missing key, a missing database, a database error or an unreadable cap all deny rather than open.

Latency sits before any number is shown, on the intake step, so a slow or failed call never blocks a report the user could have typed by hand. No schema-repair retry is implemented: a second call doubles the cost of the worst case, and the review step already makes a retry cheap for the user (press the button again).

## What changes at 10,000 reports a day

Ten thousand reports is about 0.12 per second averaged over a day, with launch traffic perhaps ten times that in a burst. The engine is O(lines x models): ten lines against sixteen models is 160 price evaluations per report, all in memory. That is not the bottleneck, and because it runs in the browser, the server only sees intake calls and, later, saved reports. What would change:

- The catalog moves from a compiled module to a versioned JSON document served from the server, so a price change is a data update and a saved report can record which catalog version it used.
- Reports get an id and a row (Neon Postgres), because the share URL and the email link both need durable storage. The engine stays the same function; it just runs on the server as well, from a shared package, so a stored report can be re-rendered.
- Open Graph images are rendered per report and cached by report id plus catalog version, since the same report is fetched many times when it is shared.
- The intake endpoint sits behind a queue with a rate limiter and a global daily cap; fallback to the manual form becomes the normal path under load rather than an error path.
- Logging shifts to intake failure rate, fallback rate, and the distribution of savings, which is the number that decides whether the tool is doing anything.

## Known gaps

- The results page shows lever contributions as a table, not the chart the brief asks for.
- The intake prompt has never been run against a real model: no key was available while it was written, so its accuracy, latency and cost per intake are unmeasured. `PROMPTS.md` says the same.
- Two of the six required MVP features (lead capture, the shareable report URL) are not implemented.
- The spend cap and per-IP limiter are written against Postgres functions that have not been run on a live database, because no Supabase project was provisioned while they were written.
- `src/lib/engine/index.ts` is a single 734-line module; splitting it per lever would make the tests easier to read.
