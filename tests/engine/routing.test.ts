import { describe, expect, it } from "vitest";
import { ROUTING_SHARE, COMMITTED_DISCOUNT } from "../../src/lib/engine/constants";
import { calculate, calculateLine } from "../../src/lib/engine";
import type { PricingCatalog } from "../../src/data/pricing";
import type { WorkloadLine } from "../../src/lib/workload/types";
import { fixtureCatalog, withFixtureModel } from "../fixtures/catalog";

const FIXTURE_URL = "https://example.com/fixture-pricing";

function makeFixturePrice(usdPer1M: number) {
  return {
    usdPer1M,
    sourceUrl: FIXTURE_URL,
    checkedOn: "2026-01-01",
    note: "Fake routing test override price; not a real provider price.",
  };
}

function makeFixtureCount(tokens: number) {
  return {
    tokens,
    sourceUrl: FIXTURE_URL,
    checkedOn: "2026-01-01",
    note: "Fake routing test override count; not a real provider limit.",
  };
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "routing-fixture-line",
    provider: "OpenAI",
    modelId: "openai-gpt-6-2-sol",
    requestsPerMonth: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    taskType: "chat",
    qualityRequirement: "good-enough-is-fine",
    repeatedPrefixShare: 0.6,
    batchableShare: 0.5,
    provenance: {
      provider: "user",
      modelId: "user",
      requestsPerMonth: "user",
      avgInputTokens: "user",
      avgOutputTokens: "user",
      taskType: "user",
      qualityRequirement: "user",
      repeatedPrefixShare: "user",
      batchableShare: "user",
    },
    ...overrides,
  };
}

function catalogWithoutTier3(): PricingCatalog {
  return {
    ...fixtureCatalog,
    providers: fixtureCatalog.providers.map((provider) => ({
      ...provider,
      models: provider.models.filter(
        (model) => model.id !== "openai-gpt-6-luna",
      ),
    })),
  };
}

describe("routing lever", () => {
  it("splits the configured chat share to the cheapest tier-3 model and lowers cost", () => {
    const line = makeLine({ taskType: "chat" });
    const result = calculateLine(line, fixtureCatalog);
    const routedShare = ROUTING_SHARE.chat;
    const primaryShare = 1 - routedShare;
    const lunaFullCost = 400;
    const expectedAfterRouting =
      result.runningCosts.afterBatch * primaryShare +
      lunaFullCost * routedShare;

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.routedModelId).toBe("openai-gpt-6-luna");
    expect(result.routedProvider).toBe("OpenAI");
    expect(result.routedShare).toBe(routedShare);
    expect(result.primaryShare).toBe(primaryShare);
    expect(result.runningCosts.afterRouting).toBeCloseTo(
      expectedAfterRouting,
      10,
    );
    expect(result.runningCosts.afterRouting).toBeLessThan(
      result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.routing).toBe(
      result.runningCosts.afterBatch - result.runningCosts.afterRouting,
    );
    expect(result.savingsByLever.routing).toBeGreaterThan(0);
    expect(result.finalCost).toBe(
      result.runningCosts.afterRouting * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("routing-applied");
    expect(result.routingReason).toContain("35%");
    expect(result.routingReason).toContain("GPT-6 Luna");
    expect(result.routingReason).toContain("GPT-6.2 Sol");
  });

  it("prices the routed model through its own caching and batch steps", () => {
    const cacheAndBatchLunaCatalog = withFixtureModel(
      "openai-gpt-6-luna",
      {
        cachedInputRead: makeFixturePrice(0.11),
        cacheWrite: makeFixturePrice(0.22),
        minCacheablePrefixTokens: makeFixtureCount(100),
        batchInput: makeFixturePrice(0.04),
        batchOutput: makeFixturePrice(0.09),
      },
    );
    const line = makeLine({ taskType: "chat" });
    const result = calculateLine(line, cacheAndBatchLunaCatalog);
    const routedShare = ROUTING_SHARE.chat;
    const primaryShare = 1 - routedShare;

    // Luna list cost is $400: input 1000*2 + output 500*4, scaled by 100k/1e6.
    const lunaListCost = 400;
    const lunaPrefix = 600;
    const lunaAfterCaching =
      (100_000 *
        (400 * 2 +
          lunaPrefix * 0.7 * 0.11 +
          lunaPrefix * 0.3 * 0.22 +
          500 * 4)) /
      1_000_000;
    const lunaBatchOnlyCost =
      (100_000 * 0.5 * (1_000 * 0.04 + 500 * 0.09)) / 1_000_000;
    const lunaBatchShareCachingCost = lunaAfterCaching * 0.5;
    const lunaAfterBatch =
      lunaAfterCaching * 0.5 +
      Math.min(lunaBatchOnlyCost, lunaBatchShareCachingCost);

    expect(lunaAfterBatch).toBeLessThan(lunaListCost);
    expect(result.runningCosts.afterCaching).toBeCloseTo(
      (100_000 * (400 * 20 + 600 * 0.7 * 1.11 + 600 * 0.3 * 2.22 + 500 * 40)) /
        1_000_000,
      10,
    );
    expect(result.runningCosts.afterBatch).toBeCloseTo(
      result.runningCosts.afterCaching * 0.5 +
        Math.min(
          (100_000 * 0.5 * (1_000 * 8 + 500 * 16)) / 1_000_000,
          result.runningCosts.afterCaching * 0.5,
        ),
      10,
    );
    expect(result.runningCosts.afterRouting).toBeCloseTo(
      result.runningCosts.afterBatch * primaryShare +
        lunaAfterBatch * routedShare,
      10,
    );
    expect(result.routedModelId).toBe("openai-gpt-6-luna");
    expect(result.savingsByLever.routing).toBe(
      result.runningCosts.afterBatch - result.runningCosts.afterRouting,
    );
  });

  it("skips routing when the split would not be cheaper", () => {
    const expensiveTier3Catalog = withFixtureModel("openai-gpt-6-luna", {
      input: makeFixturePrice(200),
      output: makeFixturePrice(400),
    });
    const result = calculateLine(
      makeLine({ taskType: "chat" }),
      expensiveTier3Catalog,
    );

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterRouting).toBe(
      result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.routing).toBe(0);
    expect(result.routedShare).toBe(0);
    expect(result.primaryShare).toBe(1);
    expect(result.routedModelId).toBeNull();
    expect(result.routedProvider).toBeNull();
    expect(result.finalCost).toBe(
      result.runningCosts.afterBatch * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("routing-not-cheaper");
    expect(result.flags).not.toContain("routing-applied");
    expect(result.routingReason).toContain("GPT-6 Luna");
    expect(result.routingReason).toContain("r was set to 0");
  });

  it("skips routing when the task has no eligible tier-3 model", () => {
    const result = calculateLine(
      makeLine({ taskType: "chat" }),
      catalogWithoutTier3(),
    );

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterRouting).toBe(
      result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.routing).toBe(0);
    expect(result.routedShare).toBe(0);
    expect(result.primaryShare).toBe(1);
    expect(result.routedModelId).toBeNull();
    expect(result.routedProvider).toBeNull();
    expect(result.flags).toContain("routing-no-tier3-model");
    expect(result.flags).not.toContain("routing-applied");
    expect(result.routingReason).toContain("No tier-3 model");
  });

  it("skips routing when the step-1 chosen model is already tier 3", () => {
    const line = makeLine({
      modelId: "openai-gpt-6-luna",
      taskType: "chat",
      qualityRequirement: "good-enough-is-fine",
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-luna");
    expect(result.runningCosts.afterRouting).toBe(
      result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.routing).toBe(0);
    expect(result.routedShare).toBe(0);
    expect(result.primaryShare).toBe(1);
    expect(result.routedModelId).toBeNull();
    expect(result.flags).toContain("routing-already-tier3");
    expect(result.flags).not.toContain("routing-applied");
    expect(result.routingReason).toContain("already a tier-3 model");
  });

  it("skips routing for must-stay-frontier lines", () => {
    const result = calculateLine(
      makeLine({
        modelId: "openai-gpt-6-3-astra",
        taskType: "chat",
        qualityRequirement: "must-stay-frontier",
      }),
      fixtureCatalog,
    );

    expect(result.chosenModelId).toBe("openai-gpt-6-3-astra");
    expect(result.runningCosts.afterRouting).toBe(
      result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.routing).toBe(0);
    expect(result.routedShare).toBe(0);
    expect(result.flags).toContain("routing-tier3-not-allowed");
    expect(result.flags).not.toContain("routing-applied");
  });

  it("keeps totals consistent through the routing running cost", () => {
    const engine = calculate(
      [makeLine({ id: "routed-chat", taskType: "chat" })],
      fixtureCatalog,
    );
    const result = engine.lines[0];

    expect(engine.totals.runningCosts.afterRouting).toBe(
      result.runningCosts.afterRouting,
    );
    expect(engine.totals.savingsByLever.routing).toBe(
      engine.totals.runningCosts.afterBatch -
        engine.totals.runningCosts.afterRouting,
    );
    expect(engine.totals.savingsByLever.routing).toBeGreaterThan(0);
    expect(engine.totals.finalCost).toBe(
      engine.totals.runningCosts.afterRouting * (1 - COMMITTED_DISCOUNT),
    );
    expect(engine.totals.totalSavings).toBe(
      engine.totals.baseline - engine.totals.finalCost,
    );
  });
});
