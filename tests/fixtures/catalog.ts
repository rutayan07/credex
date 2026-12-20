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

function fixtureContextWindow(): CountFact {
  return {
    tokens: 1_000_000,
    sourceUrl: FIXTURE_URL,
    checkedOn: FIXTURE_CHECKED_ON,
    note: "Fixture context window for tests.",
  };
}

function fixtureModel(
  id: ModelEntry["id"],
  name: string,
  input: number,
  output: number,
): ModelEntry {
  return {
    id,
    name,
    contextWindow: fixtureContextWindow(),
    input: fixturePrice(input),
    output: fixturePrice(output),
  };
}

// Fixture model: GPT-6.3 Astra with fake input/output prices ($100 / $200).
const fixtureAstra = fixtureModel(
  "openai-gpt-6-3-astra",
  "GPT-6.3 Astra",
  100,
  200,
);

// Fixture model: GPT-6.2 Sol with fake input/output prices ($20 / $40).
const fixtureSol = fixtureModel("openai-gpt-6-2-sol", "GPT-6.2 Sol", 20, 40);

// Fixture model: GPT-6 Luna with fake input/output prices ($2 / $4).
const fixtureLuna = fixtureModel("openai-gpt-6-luna", "GPT-6 Luna", 2, 4);

// Fixture model: Gemini Helium with fake input/output prices ($30 / $60).
const fixtureHelium = fixtureModel(
  "google-gemini-helium",
  "Gemini Helium",
  30,
  60,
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

export default fixtureCatalog;
