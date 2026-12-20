import type {
  CountFact,
  ModelEntry,
  Price,
  PricingCatalog,
} from "../../src/data/pricing";

// Tiny fixture catalog for engine tests. Every model below is a fixture with
// deliberately fake prices, not real provider prices.
const FIXTURE_CHECKED_ON = "2026-01-01";
const FIXTURE_URL = "https://example.com/fixture-pricing";

function fixturePrice(usdPer1M: number): Price {
  return {
    usdPer1M,
    sourceUrl: FIXTURE_URL,
    checkedOn: FIXTURE_CHECKED_ON,
    note: "Fixture price for tests; not a real provider price.",
  };
}

function fixtureCount(tokens: number): CountFact {
  return {
    tokens,
    sourceUrl: FIXTURE_URL,
    checkedOn: FIXTURE_CHECKED_ON,
    note: "Fixture count for tests; not a real provider limit.",
  };
}

function fixtureModel(
  id: ModelEntry["id"],
  name: string,
  input: number,
  output: number,
  cache?: {
    read: number;
    write?: number;
    minTokens: number;
  },
  batch?: {
    input: number;
    output: number;
  },
): ModelEntry {
  return {
    id,
    name,
    contextWindow: fixtureCount(1_000_000),
    input: fixturePrice(input),
    output: fixturePrice(output),
    ...(cache === undefined
      ? {}
      : {
          cachedInputRead: fixturePrice(cache.read),
          ...(cache.write === undefined
            ? {}
            : { cacheWrite: fixturePrice(cache.write) }),
          minCacheablePrefixTokens: fixtureCount(cache.minTokens),
        }),
    ...(batch === undefined
      ? {}
      : {
          batchInput: fixturePrice(batch.input),
          batchOutput: fixturePrice(batch.output),
        }),
  };
}

// Fixture model: GPT-6.3 Astra with fake input/output prices ($100 / $200),
// deliberately fake cache prices ($11.11 read / $17.77 write, 100-token min)
// and fake batch prices ($44 / $88).
const fixtureAstra = fixtureModel(
  "openai-gpt-6-3-astra",
  "GPT-6.3 Astra",
  100,
  200,
  { read: 11.11, write: 17.77, minTokens: 100 },
  { input: 44, output: 88 },
);

// Fixture model: GPT-6.2 Sol with fake input/output prices ($20 / $40),
// deliberately fake cache prices ($1.11 read / $2.22 write, 100-token min)
// and fake batch prices ($8 / $16).
const fixtureSol = fixtureModel(
  "openai-gpt-6-2-sol",
  "GPT-6.2 Sol",
  20,
  40,
  {
    read: 1.11,
    write: 2.22,
    minTokens: 100,
  },
  { input: 8, output: 16 },
);

// Fixture model: GPT-6 Luna with fake input/output prices ($2 / $4) and no
// prompt-caching fields so tests can exercise the unsupported-caching path.
const fixtureLuna = fixtureModel("openai-gpt-6-luna", "GPT-6 Luna", 2, 4);

// Fixture model: Gemini Helium with fake input/output prices ($30 / $60) and a
// fake cache-read price ($0.33, 50-token min) with no separate cache-write fee.
const fixtureHelium = fixtureModel(
  "google-gemini-helium",
  "Gemini Helium",
  30,
  60,
  { read: 0.33, minTokens: 50 },
);

export const fixtureCatalog: PricingCatalog = {
  checkedOn: FIXTURE_CHECKED_ON,
  providers: [
    {
      provider: "OpenAI",
      models: [fixtureAstra, fixtureSol, fixtureLuna],
    },
    {
      provider: "Google (Gemini)",
      models: [fixtureHelium],
    },
  ],
};

export function withFixtureModel(
  modelId: ModelEntry["id"],
  overrides: Partial<ModelEntry>,
): PricingCatalog {
  return {
    ...fixtureCatalog,
    providers: fixtureCatalog.providers.map((provider) => ({
      ...provider,
      models: provider.models.map((model) =>
        model.id === modelId ? { ...model, ...overrides } : model,
      ),
    })),
  };
}

export default fixtureCatalog;
