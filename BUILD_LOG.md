## Day 1 — 2026-12-21
**Hours worked:** TODO
**Shipped today:** Scaffolded the Next.js App Router + TypeScript + Tailwind app with zod, vitest and tsx, exact npm scripts, agent rules, README, environment example, CI workflow and this build log. Added pricing types, source helpers and sourced OpenAI pricing for GPT-6.3 Astra, GPT-6.2 Sol and GPT-6 Luna.
**Learned:** create-next-app@latest generated its own AGENTS.md and README.md, and next dev regenerated AGENTS.md; those generated files did not match this slice's docs.
**Stuck on:** Nothing.
**Tomorrow:** Add the source helper, pricing data types and OpenAI model prices.

# Assumptions

A1. OpenAI's models page names GPT-6.3 Astra as its flagship, GPT-6.2 Sol for price-performance balance, and GPT-6 Luna as its most efficient high-volume model; those are catalogued as flagship, mid-tier and smallest, with GPT-6.1 Terra left out as a second option in the mid range.
A2. OpenAI lists higher long-context rates above 272,000 input tokens (for example $16.00 input / $60.00 output on GPT-6.3 Astra); this slice stores the Standard short-context base prices and records the surcharge in longContextNote without modelling it.
A3. OpenAI's 30-minute cache-write rate is stored as cacheWrite, with the 12-hour write rate recorded in the note; no separate prompt-cache storage fee is listed, so it is recorded with absent().
