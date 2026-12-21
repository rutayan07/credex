# Tests

Meterline's test suite is deterministic and offline: it needs no environment variables, secrets, or network access.

Run the whole suite:

```bash
npm test
```

Run one test file:

```bash
npm run test -- src/data/tiers.test.ts
```

## `src/data/tiers.test.ts`

Covers the quality-tier catalog: every catalog model has exactly one placement for each of the six task types, every placement carries either a dated https source or a non-empty judgment note, and `meetsRequirement` enforces the three quality-requirement thresholds (`must-stay-frontier`, `good-enough-is-fine`, `cheapest-that-works`) while always rejecting `null`.

Run it with `npm run test -- src/data/tiers.test.ts`.

## `tests/engine/baseline-downgrade.test.ts`

Covers the baseline list-price formula at full precision, the downgrade lever picking the cheapest eligible model, keeping the current model when it is already below the requirement, keeping it when no eligible model is cheaper, and consistent per-line and aggregate totals.

Run it with `npm run test -- tests/engine/baseline-downgrade.test.ts`.

## `tests/engine/caching.test.ts`

Covers the caching lever on the downgrade-chosen model only: the model's own cache-read and cache-write prices, the repeated-prefix minimum, skipping models without caching support, zero-clamped negative savings, hourly storage billing, templated reasons, and totals consistency.

Run it with `npm run test -- tests/engine/caching.test.ts`.

## `tests/engine/batch.test.ts`

Covers the batch lever on the batchable request share only: recorded batch input/output rates, the non-stacking rule that takes the cheaper single path between batch-only and caching, keeping caching when it is cheaper, zero savings when batch prices are absent, and totals consistency.

Run it with `npm run test -- tests/engine/batch.test.ts`.

## `tests/engine/routing.test.ts`

Covers the routing lever's named task shares: splitting traffic to the cheapest eligible tier-3 model, pricing the routed slice through its own caching and batch steps, skipping when routing is not cheaper, when no tier-3 model exists, when the chosen model is already tier 3, for must-stay-frontier lines, and totals consistency.

Run it with `npm run test -- tests/engine/routing.test.ts`.

## `tests/engine/totals.test.ts`

Covers the finished engine output: a hand-checked worked example through all five levers, non-double-counted per-lever savings summing to baseline minus final cost, the committed-capacity discount applied last, no recommendation costlier than the current model, below-requirement current models kept and flagged, top options with their own lever-adjusted costs, and honest zero savings for a zero-cost line.

Run it with `npm run test -- tests/engine/totals.test.ts`.

## `tests/workload/schema.test.ts`

Covers the workload zod schema: a valid line parses, unknown model ids and providers are rejected, out-of-range, NaN, Infinity and negative numbers are rejected, shares outside 0-1 are rejected, and a model that belongs to a different provider than the selected provider is rejected.

Run it with `npm run test -- tests/workload/schema.test.ts`.

## `tests/data/integrity.test.ts`

Covers the contracted data integrity rules: every price and capability fact has an https sourceUrl on the provider's official-domain allowlist with a valid non-future checkedOn date, all six providers exist with at least one model, every tier placement has a dated https source or a judgment note, the committed generated pricing and tier docs match the generator output without writing files, and every `*.test.ts` file in the repository is listed in `TESTS.md`.

Run it with `npm run test -- tests/data/integrity.test.ts`.

## `tests/results/results-view.test.ts`

Covers the results view: money is rounded to two decimals with thousands separators and percents to whole numbers only at display time, engine results are not mutated, the worked-example engine output renders the hand-checked per-lever running costs, savings, totals and top options with the recommendation clearly marked, zero-savings lines say so in words, table headers are semantic, headings and notes are present in order.

Run it with `npm run test -- tests/results/results-view.test.ts`.

## `tests/guard/no-forbidden-imports.test.ts`

Covers offline guardrails: engine and data modules import no LLM SDK or network module and call no `fetch`, neither `src` nor `.env.example` introduces the public client prefix, and tracked files contain no secret-like key patterns.

Run it with `npm run test -- tests/guard/no-forbidden-imports.test.ts`.

## `tests/intake/validate.test.ts`

Covers the intake mapping layer, which is pure and offline: a valid model reply maps to workload lines with its provenance preserved, a stated period converts to a monthly figure, a null number takes the form default and is marked `inferred`, a model id outside the catalog is rejected, requests above the engine's monthly ceiling are rejected, an unknown task type is rejected, a provider and model from different vendors are rejected, more than ten lines is rejected, an empty `lines` array is accepted with its question carried as an assumption, and a reply that is not an object with `lines` is rejected.

Run it with `npm run test -- tests/intake/validate.test.ts`.

## `tests/intake/budget.test.ts`

Covers the spend guard, which is pure and env-free: a request that lands exactly on the daily cap is allowed, one cent past it is denied, the daily request cap denies at the boundary and allows the last request under it, a missing or non-finite cap denies rather than opening, a zero cap denies, and the cap readers fall back to their documented defaults when the environment is empty or malformed.

Run it with `npm run test -- tests/intake/budget.test.ts`.

## `tests/workload/inferred-chips.test.ts`

Covers the review affordance for AI-filled values: the word `inferred` renders beside exactly the fields whose provenance is `inferred` and no others, the chip id is wired into the input's `aria-describedby` so a screen reader hears it, flipping one field to the user's own value removes that one chip and leaves the rest, and a line with no inferred fields renders no chip at all.

Run it with `npm run test -- tests/workload/inferred-chips.test.ts`.
