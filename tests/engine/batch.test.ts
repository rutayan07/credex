import { describe, expect, it } from "vitest";
import { calculate, calculateLine } from "../../src/lib/engine";
import { COMMITTED_DISCOUNT } from "../../src/lib/engine/constants";
import type { WorkloadLine } from "../../src/lib/workload/types";
import { fixtureCatalog, withFixtureModel } from "../fixtures/catalog";

const FIXTURE_URL = "https://example.com/fixture-pricing";

function makeFixturePrice(usdPer1M: number) {
  return {
    usdPer1M,
    sourceUrl: FIXTURE_URL,
    checkedOn: "2026-01-01",
    note: "Fake batch test override price; not a real provider price.",
  };
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "batch-fixture-line",
    provider: "OpenAI",
    modelId: "openai-gpt-6-2-sol",
    requestsPerMonth: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    // Zero routing share isolates the batch lever.
    taskType: "agentic-multi-step",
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

function batchOnlyCost(
  requestsPerMonth: number,
  batchableShare: number,
  inputPrice: number,
  outputPrice: number,
): number {
  return (
    (requestsPerMonth *
      batchableShare *
      (1_000 * inputPrice + 500 * outputPrice)) /
    1_000_000
  );
}

describe("batch lever", () => {
  it("applies batch prices only to the batchable share and keeps step-2 pricing elsewhere", () => {
    const line = makeLine({ batchableShare: 0.4 });
    const result = calculateLine(line, fixtureCatalog);
    const afterCaching = result.runningCosts.afterCaching;
    const batchCost = batchOnlyCost(100_000, 0.4, 8, 16);
    const expectedAfterBatch = afterCaching * (1 - 0.4) + batchCost;

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterBatch).toBeCloseTo(expectedAfterBatch, 10);
    expect(result.runningCosts.afterBatch - batchCost).toBeCloseTo(
      afterCaching * 0.6,
      10,
    );
    expect(result.savingsByLever.batch).toBe(
      result.runningCosts.afterCaching - result.runningCosts.afterBatch,
    );
    expect(result.savingsByLever.batch).toBeGreaterThan(0);
    expect(result.finalCost).toBe(
      result.runningCosts.afterBatch * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.flags).toContain("batch-applied");
    expect(result.batchPricingRule).toBe(
      "non-stacking-cheaper-of-batch-or-caching",
    );
    expect(result.batchReason).toContain("40%");
  });

  it("takes the cheaper batch-only path and never stacks batch with caching", () => {
    const line = makeLine({ batchableShare: 0.5 });
    const result = calculateLine(line, fixtureCatalog);
    const afterCaching = result.runningCosts.afterCaching;
    const batchCost = batchOnlyCost(100_000, 0.5, 8, 16);
    const cachingCostForBatchShare = afterCaching * 0.5;
    const cheaperSinglePathCost =
      afterCaching * 0.5 + Math.min(batchCost, cachingCostForBatchShare);

    expect(batchCost).toBeLessThan(cachingCostForBatchShare);
    expect(result.runningCosts.afterBatch).toBeCloseTo(
      cheaperSinglePathCost,
      10,
    );
    expect(result.runningCosts.afterBatch - batchCost).toBeCloseTo(
      afterCaching * 0.5,
      10,
    );

    // Applying both discounts would be cheaper than the cheaper single path.
    const batchInputRatio = 8 / 20;
    const batchOutputRatio = 16 / 40;
    const naiveBothDiscounts =
      afterCaching * 0.5 * ((batchInputRatio + batchOutputRatio) / 2);
    expect(result.runningCosts.afterBatch).not.toBeCloseTo(
      afterCaching * 0.5 + naiveBothDiscounts,
      6,
    );
    expect(result.flags).toContain("batch-applied");
    expect(result.batchPricingRule).toBe(
      "non-stacking-cheaper-of-batch-or-caching",
    );
  });

  it("keeps caching when caching is the cheaper single discount and does not stack", () => {
    const expensiveBatchCatalog = withFixtureModel("openai-gpt-6-2-sol", {
      batchInput: makeFixturePrice(30),
      batchOutput: makeFixturePrice(100),
    });
    const line = makeLine({ batchableShare: 0.5 });
    const result = calculateLine(line, expensiveBatchCatalog);
    const afterCaching = result.runningCosts.afterCaching;
    const batchCost = batchOnlyCost(100_000, 0.5, 30, 100);

    expect(batchCost).toBeGreaterThan(afterCaching * 0.5);
    expect(result.runningCosts.afterBatch).toBe(afterCaching);
    expect(result.savingsByLever.batch).toBe(0);
    expect(result.finalCost).toBe(afterCaching * (1 - COMMITTED_DISCOUNT));
    expect(result.flags).toContain("caching-applied");
    expect(result.flags).toContain("batch-not-cheaper");
    expect(result.flags).not.toContain("batch-applied");
    expect(result.batchPricingRule).toBe(
      "non-stacking-cheaper-of-batch-or-caching",
    );
    expect(result.batchReason).toContain("not stacked");
  });

  it("yields zero saving and the batch-not-offered flag when batch prices are absent", () => {
    const line = makeLine({
      provider: "Google (Gemini)",
      modelId: "google-gemini-helium",
      qualityRequirement: "must-stay-frontier",
      repeatedPrefixShare: 0.5,
      batchableShare: 0.5,
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("google-gemini-helium");
    expect(result.flags).toContain("caching-applied");
    expect(result.flags).toContain("batch-not-offered");
    expect(result.flags).not.toContain("batch-applied");
    expect(result.batchPricingRule).toBe("batch-not-offered");
    expect(result.savingsByLever.batch).toBe(0);
    expect(result.runningCosts.afterBatch).toBe(
      result.runningCosts.afterCaching,
    );
    expect(result.finalCost).toBe(
      result.runningCosts.afterCaching * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.batchReason).toContain("not offered");
  });

  it("keeps totals and consecutive-drop savings consistent", () => {
    const batchable = makeLine({ id: "batchable-line", batchableShare: 0.5 });
    const ineligible = makeLine({
      id: "not-batchable-line",
      batchableShare: 0,
    });
    const engine = calculate([batchable, ineligible], fixtureCatalog);

    expect(engine.totals.runningCosts.afterBatch).toBe(
      engine.lines.reduce(
        (sum, line) => sum + line.runningCosts.afterBatch,
        0,
      ),
    );
    expect(engine.totals.savingsByLever.batch).toBe(
      engine.totals.runningCosts.afterCaching -
        engine.totals.runningCosts.afterBatch,
    );
    expect(engine.totals.savingsByLever.batch).toBeGreaterThan(0);
    expect(engine.totals.finalCost).toBe(
      engine.totals.runningCosts.afterBatch * (1 - COMMITTED_DISCOUNT),
    );
    expect(engine.totals.totalSavings).toBe(
      engine.totals.baseline - engine.totals.finalCost,
    );
  });
});
