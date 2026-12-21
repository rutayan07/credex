import { describe, expect, it } from "vitest";
import { calculate, calculateLine } from "../../src/lib/engine";
import { COMMITTED_DISCOUNT } from "../../src/lib/engine/constants";
import type { WorkloadLine } from "../../src/lib/workload/types";
import { fixtureCatalog } from "../fixtures/catalog";

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "fixture-line",
    provider: "OpenAI",
    modelId: "openai-gpt-6-2-sol",
    requestsPerMonth: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    // Zero routing share isolates the downgrade and baseline levers.
    taskType: "agentic-multi-step",
    qualityRequirement: "good-enough-is-fine",
    repeatedPrefixShare: 0,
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

describe("baseline", () => {
  it("calculates R * (I * input + O * output) / 1e6 at full precision", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      requestsPerMonth: 12_345,
      avgInputTokens: 678,
      avgOutputTokens: 90,
      qualityRequirement: "must-stay-frontier",
    });
    const result = calculateLine(line, fixtureCatalog);
    const expectedBaseline =
      (12_345 * (678 * 100 + 90 * 200)) / 1_000_000;

    expect(result.baseline).toBe(expectedBaseline);
    expect(result.runningCosts.baseline).toBe(expectedBaseline);
    expect(result.runningCosts.afterDowngrade).toBe(expectedBaseline);
    expect(result.runningCosts.afterCommitted).toBe(
      expectedBaseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.finalCost).toBe(
      expectedBaseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.savingsByLever.downgrade).toBe(0);
    expect(result.chosenModelId).toBe("openai-gpt-6-3-astra");
    expect(result.flags).toContain("baseline-assumes-no-caching-or-batching");
    expect(result.baselineNote).toContain("not already caching or batching");
  });
});

describe("downgrade lever", () => {
  it("picks the cheaper eligible model and saving equals the price difference", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      qualityRequirement: "good-enough-is-fine",
    });
    const result = calculateLine(line, fixtureCatalog);
    const solCost = (100_000 * (1_000 * 20 + 500 * 40)) / 1_000_000;

    expect(result.baseline).toBe(20_000);
    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.runningCosts.afterDowngrade).toBe(solCost);
    expect(result.savingsByLever.downgrade).toBe(20_000 - solCost);
    expect(result.savingsByLever.downgrade).toBeGreaterThan(0);
    expect(result.finalCost).toBe(solCost * (1 - COMMITTED_DISCOUNT));
    expect(result.flags).toContain("downgrade-applied");
    expect(result.topOptions[0]).toMatchObject({
      modelId: "openai-gpt-6-2-sol",
      chosen: true,
    });
    expect(
      result.topOptions.some((option) => option.modelId === "openai-gpt-6-luna"),
    ).toBe(false);
  });

  it("keeps the current model when it is already below the quality requirement", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-luna",
      qualityRequirement: "must-stay-frontier",
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-luna");
    expect(result.finalCost).toBe(
      result.baseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.savingsByLever.downgrade).toBe(0);
    expect(result.flags).toContain(
      "downgrade-current-model-below-requirement",
    );
    expect(result.flags).not.toContain("downgrade-applied");
    expect(result.reason).toContain("already below");
  });

  it("keeps the current model and flags it when no eligible model is cheaper", () => {
    const line = makeLine({
      provider: "OpenAI",
      modelId: "openai-gpt-6-2-sol",
      qualityRequirement: "good-enough-is-fine",
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.finalCost).toBe(
      result.baseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.savingsByLever.downgrade).toBe(0);
    expect(result.flags).toContain("downgrade-no-cheaper-eligible-model");
  });
});

describe("calculate totals", () => {
  it("returns per-line results and sums totals consistently", () => {
    const kept = makeLine({
      id: "line-1",
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      qualityRequirement: "must-stay-frontier",
    });
    const downgraded = makeLine({
      id: "line-2",
      provider: "OpenAI",
      modelId: "openai-gpt-6-3-astra",
      qualityRequirement: "good-enough-is-fine",
    });
    const result = calculate([kept, downgraded], fixtureCatalog);

    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].lineId).toBe("line-1");
    expect(result.lines[1].lineId).toBe("line-2");
    expect(result.totals.baseline).toBe(
      result.lines.reduce((sum, line) => sum + line.baseline, 0),
    );
    expect(result.totals.finalCost).toBe(
      result.lines.reduce((sum, line) => sum + line.finalCost, 0),
    );
    expect(result.totals.runningCosts.afterCommitted).toBe(
      result.totals.finalCost,
    );
    expect(result.totals.savingsByLever.downgrade).toBe(
      result.totals.baseline - result.totals.runningCosts.afterDowngrade,
    );
    expect(result.totals.totalSavings).toBeGreaterThanOrEqual(0);
  });
});
