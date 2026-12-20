## Day 1 — 2026-12-21
**Hours worked:** TODO
**Shipped today:** Scaffolded the Next.js App Router + TypeScript + Tailwind app with zod, vitest and tsx, exact npm scripts, agent rules, README, environment example, CI workflow and this build log. Added pricing types, source helpers and sourced OpenAI pricing for GPT-6.3 Astra, GPT-6.2 Sol and GPT-6 Luna. Added sourced Anthropic pricing for Claude Fable 5.2, Claude Sonnet 5.5 and Claude Haiku 5.5, plus Google (Gemini) pricing for Gemini Carbon, Gemini Helium and Gemini 3.5 Flash-Lite.
**Learned:** create-next-app@latest generated its own AGENTS.md and README.md, and next dev regenerated AGENTS.md; those generated files did not match this slice's docs. Anthropic lists 512-token minimum cacheable prefixes for the current lineup, while Google's Gemini 4 models use implicit caching only and bill explicit cache storage on Gemini 3.5 Flash-Lite at $1.00 per 1,000,000 tokens per hour.
**Stuck on:** Nothing.
**Tomorrow:** Add the source helper, pricing data types and OpenAI model prices.

# Assumptions

A1. OpenAI's models page names GPT-6.3 Astra as its flagship, GPT-6.2 Sol for price-performance balance, and GPT-6 Luna as its most efficient high-volume model; those are catalogued as flagship, mid-tier and smallest, with GPT-6.1 Terra left out as a second option in the mid range.
A2. OpenAI lists higher long-context rates above 272,000 input tokens (for example $16.00 input / $60.00 output on GPT-6.3 Astra); this slice stores the Standard short-context base prices and records the surcharge in longContextNote without modelling it.
A3. OpenAI's 30-minute cache-write rate is stored as cacheWrite, with the 12-hour write rate recorded in the note; no separate prompt-cache storage fee is listed, so it is recorded with absent().
A4. Anthropic's models overview positions Claude Fable 5.2 for demanding reasoning and long-horizon agentic work, Claude Opus 5.5 for most workloads, Claude Sonnet 5.5 for the best speed/intelligence balance, and Claude Haiku 5.5 for high-volume latency-sensitive tasks; this slice catalogues Fable 5.2 as flagship, Sonnet 5.5 as mid-tier and Haiku 5.5 as smallest, leaving Opus 5.5 out as a second premium option.
A5. Claude Haiku 5.5 is priced by prompt length, so its up-to-100,000-token base rates are stored and the higher rates for prompts over 100,000 tokens are recorded in longContextNote without modelling them.
A6. Anthropic prompt caching lists 5-minute and 1-hour cache writes plus cache hits; the 5-minute write rate is stored as cacheWrite with the 1-hour rate in the note, and no separate prompt-cache storage fee is listed, so cacheStoragePer1MTokenHour is absent().
A7. Google's model comparison lists Gemini Carbon (deliberate), Gemini Neon (moderate), Gemini Helium (fast), Gemini Hydrogen and Gemini 3.5 Flash-Lite (fastest); this slice catalogues Carbon as flagship, Helium as mid-tier and 3.5 Flash-Lite as smallest, leaving Neon and Hydrogen out as additional or superseded tiers.
A8. Gemini 4 models support implicit caching only; cache writes have no surcharge today, so cacheWrite is absent() with the January 12, 2027 1.25x write rate recorded in the note, and cacheStoragePer1MTokenHour is absent() because implicit caching has no storage fee. Gemini 3.5 Flash-Lite supports explicit caching with storage billed at $1.00 per 1,000,000 tokens per hour, stored in cacheStoragePer1MTokenHour, and the pricing page lists no separate cache-write price, so cacheWrite is absent() with the storage and cached-input rates in the note.

# Pricing gaps

None. All requested pricing, caching, batch and context-window facts for the catalogued Anthropic and Google (Gemini) models were readable on official pages checked 2026-12-21; models omitted from the three-tier slice are recorded as assumptions above.
