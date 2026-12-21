import { describe, expect, it } from "vitest";
import { calculate, calculateLine } from "../../src/lib/engine";
import {
  CACHE_HIT_RATE,
  CACHE_RETENTION_HOURS,
  COMMITTED_DISCOUNT,
} from "../../src/lib/engine/constants";
import type { ModelEntry } from "../../src/data/pricing";
import type { WorkloadLine } from "../../src/lib/workload/types";
import { fixtureCatalog, withFixtureModel } from "../fixtures/catalog";

const FIXTURE_URL = "https://example.com/fixture-pricing";

function makeFixturePrice(usdPer1M: number) {
  return {
    usdPer1M,
    sourceUrl: FIXTURE_URL,
    checkedOn: "2026-01-01",
    note: "Fake test override price; not a real provider price.",
  };
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "caching-fixture-line",
    provider: "OpenAI",
    modelId: "openai-gpt-6-3-astra",
    requestsPerMonth: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    // Zero routing share isolates the caching lever.
    taskType: "agentic-multi-step",
    qualityRequirement: "good-enough-is-fine",
    repeatedPrefixShare: 0.6,
    batchableShare: 0,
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

describe("caching lever", () => {
  it("caches only the downgrade-chosen model and uses its cache prices", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      qualityRequirement: "good-enough-is-fine",
      repeatedPrefixShare: 0.6,
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterDowngrade).toBe(4_000);

    const prefix = 600;
    const expectedCachedCost =
      (100_000 *
        (400 * 20 +
          prefix * CACHE_HIT_RATE * 1.11 +
          prefix * (1 - CACHE_HIT_RATE) * 2.22 +
          500 * 40)) /
      1_000_000;
    expect(result.runningCosts.afterCaching).toBeCloseTo(
      expectedCachedCost,
      10,
    );
    expect(result.runningCosts.afterCaching).toBeLessThan(
      result.runningCosts.afterDowngrade,
    );
    expect(result.savingsByLever.caching).toBe(
      result.runningCosts.afterDowngrade - result.runningCosts.afterCaching,
    );
    expect(result.finalCost).toBe(
      result.runningCosts.afterCaching * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("caching-applied");
    expect(result.cachingReason).toContain("GPT-6.2 Sol");

    // Using the replaced Astra's fake cache prices would give a different cost.
    const replacedModelCacheCost =
      (100_000 *
        (400 * 20 +
          prefix * CACHE_HIT_RATE * 11.11 +
          prefix * (1 - CACHE_HIT_RATE) * 17.77 +
          500 * 40)) /
      1_000_000;
    expect(result.runningCosts.afterCaching).not.toBeCloseTo(
      replacedModelCacheCost,
      6,
    );
  });

  it("does not cache when the repeated prefix is below the model minimum", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      qualityRequirement: "must-stay-frontier",
      repeatedPrefixShare: 0.05,
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-3-astra");
    expect(result.runningCosts.afterCaching).toBe(
      result.runningCosts.afterDowngrade,
    );
    expect(result.savingsByLever.caching).toBe(0);
    expect(result.finalCost).toBe(
      result.baseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("caching-prefix-too-short");
    expect(result.flags).not.toContain("caching-applied");
    expect(result.cachingReason).toContain("50");
    expect(result.cachingReason).toContain("100");
  });

  it("does not cache when the chosen model has no caching support", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-luna",
      qualityRequirement: "cheapest-that-works",
      repeatedPrefixShare: 0.5,
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-luna");
    expect(result.runningCosts.afterCaching).toBe(
      result.runningCosts.afterDowngrade,
    );
    expect(result.savingsByLever.caching).toBe(0);
    expect(result.flags).toContain("caching-not-supported");
    expect(result.flags).not.toContain("caching-applied");
    expect(result.cachingReason).toContain("does not offer prompt caching");
  });

  it("clamps at zero and flags when caching arithmetic would raise cost", () => {
    const expensiveWriteCatalog = withFixtureModel(
      "openai-gpt-6-2-sol",
      {
        cacheWrite: makeFixturePrice(500),
      } satisfies Partial<ModelEntry>,
    );
    const line = makeLine();
    const result = calculateLine(line, expensiveWriteCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterCaching).toBe(
      result.runningCosts.afterDowngrade,
    );
    expect(result.savingsByLever.caching).toBe(0);
    expect(result.finalCost).toBe(
      result.runningCosts.afterDowngrade * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("caching-saving-clamped");
    expect(result.flags).not.toContain("caching-applied");
    expect(result.cachingReason).toContain("clamped");
  });

  it("adds the hourly storage fee using the recorded unit and retention assumption", () => {
    const storageCatalog = withFixtureModel("openai-gpt-6-2-sol", {
      cacheStoragePer1MTokenHour: makeFixturePrice(7.77),
    });
    const line = makeLine();
    const withoutStorage = calculateLine(line, fixtureCatalog);
    const withStorage = calculateLine(line, storageCatalog);
    const expectedStorageFee =
      (100_000 * 600 * 7.77 * CACHE_RETENTION_HOURS) / 1_000_000;

    expect(withStorage.runningCosts.afterCaching).toBeCloseTo(
      withoutStorage.runningCosts.afterCaching + expectedStorageFee,
      10,
    );
    expect(withStorage.savingsByLever.caching).toBe(
      withStorage.runningCosts.afterDowngrade -
        withStorage.runningCosts.afterCaching,
    );
    expect(withStorage.savingsByLever.caching).toBeGreaterThanOrEqual(0);
  });

  it("keeps line and total savings consistent across consecutive running costs", () => {
    const line = makeLine();
    const engine = calculate([line], fixtureCatalog);
    const [result] = engine.lines;

    expect(result.savingsByLever.caching).toBeGreaterThan(0);
    expect(engine.totals.runningCosts.afterCaching).toBe(
      result.runningCosts.afterCaching,
    );
    expect(engine.totals.savingsByLever.caching).toBe(
      engine.totals.runningCosts.afterDowngrade -
        engine.totals.runningCosts.afterCaching,
    );
    expect(engine.totals.savingsByLever.caching).toBeGreaterThanOrEqual(0);
    expect(engine.totals.finalCost).toBe(
      engine.totals.runningCosts.afterCaching * (1 - COMMITTED_DISCOUNT),
    );
    expect(engine.totals.totalSavings).toBe(
      engine.totals.baseline - engine.totals.finalCost,
    );
  });
});
