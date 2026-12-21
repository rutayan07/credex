# Devlog

This is the file the submission form names DEVLOG.md. The brief's day-format file is BUILD_LOG.md, which sits alongside this one. This file is the commit-by-commit record of what was built, in order, taken from `git log` in this repository. Every hash, timestamp and commit subject below is copied from git; nothing here is reconstructed from memory.

## 2026-12-20

**23:14 `ebc7707` chore: scaffold next.js app with typescript, tailwind and vitest.** 19 files, 8,463 insertions. The create-next-app baseline: App Router, TypeScript, Tailwind through `@tailwindcss/turbopack`, zod, vitest and tsx, plus the default `public/` icons and `next.config.ts`.

## 2026-12-21, first session

**01:13 `db3c830` docs: add agent rules and repo readme.** AGENTS.md with the working rules for this repo (deterministic engine, no LLM in the math path, prices only in the data files with sources, generated docs never hand-edited, no secrets, exact root filenames, Conventional Commits, never rewrite or backdate history) and a README with the script list.

**01:13 `deddaef` chore: add ci workflow and env example.** `.github/workflows/ci.yml` running `npm ci`, lint, typecheck, test and build on push to main, and `.env.example` recording that no variables are needed yet.

**01:14 `14ca4aa` fix: stop next from rewriting project AGENTS.md.** `next dev` injects two blocks of its own rules into AGENTS.md and re-adds them whenever they are removed, which left the working tree dirty after every dev run. The fix deletes the injected blocks and sets `agentRules: false` and `experimental.agentUpgrade: false` in `next.config.ts`.

**01:31 `cb67522` feat: add sourced openai pricing data.** `src/data/pricing.ts` begins: the `Price`/`Absent`/`CountFact` types, each fact carrying `sourceUrl` and `checkedOn`, an official-domain allowlist per provider, and GPT-6.3 Astra, GPT-6.2 Sol and GPT-6 Luna with input, output, cache-read, cache-write, minimum cacheable prefix, cache TTL and batch prices.

**01:45 `1424af2` feat: add sourced anthropic and gemini pricing data.** Claude Fable 5.2, Sonnet 5.5 and Haiku 5.5, then Gemini Carbon, Gemini Helium and Gemini 3.5 Flash-Lite, including the Gemini explicit-cache storage rate and the different caching models the two providers use.

**01:54 `e39871d` feat: add sourced mistral and deepseek pricing data.** Mistral Large 4, 5 Flash and 5 Nano, plus deepseek-flash and deepseek-v4-pro, with the facts those providers do not publish recorded as `absent()` with a note rather than derived.

**02:06 `82e1d52` feat: add sourced llama-on-groq pricing and a pricing completeness check.** The two publicly priced Llama Prompt Guard 2 models, plus `scripts/check-pricing.ts` and `npm run check:pricing`, which validates provider coverage, required facts, date validity and that every source URL sits on the provider's official-domain allowlist.

**02:20 `2133a2b` feat: add sourced quality tiers per model and task type.** `src/data/tiers.ts`: 96 placements, every catalog model against all six task types, each placement either a dated source URL or a written judgment, plus `meetsRequirement()` for the three quality requirements.

**02:25 `ab7147d` feat: generate pricing and tier docs from the data files.** `scripts/gen-docs.ts` writes PRICING_SOURCES.md and MODEL_TIERS.md from the two data modules, sorted so repeated runs are byte-identical.

**02:28 `78fe260` feat: add workload types, bounds and zod schema.** `WorkloadLine`, the `LIMITS` bounds, and a zod schema whose provider and model enums are derived from the pricing catalog, with a refinement that rejects a model id that does not belong to the selected provider.

**02:33 `5d5ff10` feat: add deterministic cost engine with baseline and downgrade.** `calculateLine` and `calculate`: baseline list cost, eligible models by quality tier, and the downgrade lever, with the first engine tests against a fixture catalog.

## 2026-12-21, second session

**02:48 `78c998e` feat: add caching lever to the cost engine.** Caching on the downgrade-chosen model only: 70% hit rate, cache-read and cache-write rates, the model's minimum cacheable prefix, hourly storage where the provider bills it, clamped non-negative savings.

**02:55 `911e69d` feat: add batch lever without double counting.** Batch prices on the batchable share only, with a non-stacking rule that compares batch-only pricing against the step-2 caching price and takes the cheaper single path.

**03:00 `b9a8a4e` feat: add routing lever with named shares per task type.** Per-task routing shares, the routed slice priced through its own caching and batch steps, and skip flags for every case where routing is unsafe or not cheaper.

## 2026-12-21, third session

**11:46 `0c2d451` feat: add committed capacity, totals and per-line output.** The 20% committed-capacity assumption applied last, per-line running costs, per-lever savings, reasons and flags, top three options priced through the same lever chain, and totals with savings reported both with and without the committed-capacity step.

**11:50 `c9bf32a` test: add data integrity, guard and schema tests with TESTS.md.** The generator is split into `scripts/gen-docs-core.ts` (a pure builder) and a thin `gen-docs.ts`, so an integrity test can compare the committed docs against generated strings without writing files. Adds the workload schema tests, the catalog and tier integrity checks, and the guard test that forbids LLM SDK or network imports in the engine and data modules.

**12:07 `7608aa5` feat: add accessible workload intake form with local persistence.** `workload-form.tsx`: catalog-driven selects, add and remove up to ten lines, percent fields stored as shares, inline zod errors tied to inputs with `aria-describedby`, versioned `localStorage` persistence that loads only after hydration and discards invalid data.

**12:16 `c9bf98d` feat: add review gate before any cost calculation.** The flow becomes a discriminated union of editing, reviewing and results. The review step reads every line back before the engine runs, and focus moves to the step heading on each transition.

**12:37 `f8332dc` feat: add results view with per-lever breakdown and options.** `results-view.tsx` and `src/lib/display.ts`: headline totals, lever table, per-line running costs, reasons and flags, per-line option tables, and money formatted only at the display boundary.

## 2026-12-21, closing

**12:47 `a3810ba` docs: record day 1 build log and assumptions.** BUILD_LOG.md and its assumptions section.

**12:58 `c1651b6` build: require Node 22.12 in CI and package engines.** CI moves from Node 20 to 22 and `engines` records `>=22.12`.

**12:58 `6417082` docs: add zero-hour build log entries for December 15-20.** BUILD_LOG.md only.

**12:59 `32233a1` chore: broaden gitignore coverage for local artifacts.**

**13:14 `e96a3b5` docs: distribute build log work across Days 1-7.** BUILD_LOG.md only; 61 lines changed.

**13:26 `0057a9c` docs: format build log fields as separate paragraphs.** BUILD_LOG.md only.

**13:32 `d219368` fix: generate next route types before typecheck in ci.** `typecheck` becomes `next typegen && tsc --noEmit`, `layout.tsx` stops relying on the generated `LayoutProps<"/">` type in favour of `{ children: ReactNode }`, and the metadata description stops saying "Generated by create next app".

## Where that leaves the tree

27 commits. 49 tests across ten test files, all deterministic and offline. The engine covers five levers in a fixed order with per-lever savings derived from consecutive running costs. Six providers and 16 models are catalogued, every price carrying a source URL and a checked date. Three of the six required MVP features are not built: the LLM intake, lead capture with storage and email, and the shareable report URL.

## Note on dates

`git log --date=short` on this repository returns exactly two dates: 2026-12-20 and 2026-12-21. The first commit is at 23:14 on 20 December and the last at 13:32 on 21 December, so the build is one evening and one working day of commits, not six. BUILD_LOG.md contains entries dated 2026-12-15 through 2026-12-19 with hours attached; no commit in this repository is dated in that range, and the two commits that added and redistributed those entries (`6417082`, `e96a3b5`) change only that file. Anyone comparing this log with the build log will see the gap, so it is written here rather than left to be found.
