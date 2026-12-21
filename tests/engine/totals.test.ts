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
    note: "Fake totals test override price; not a real provider price.",
  };
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "totals-fixture-line",
    provider: "OpenAI",
    modelId: "openai-gpt-6-3-astra",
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

describe("totals and per-line output", () => {
  it("matches the hand-checked worked example through all five levers", () => {
    // Hand calculation for the fixture line:
    // baseline: 100,000 * (1,000 * $100 + 500 * $200) / 1M = $20,000.
    // downgrade: cheapest eligible model is Sol at
    //   100,000 * (1,000 * $20 + 500 * $40) / 1M = $4,000.
    // caching on Sol (600-token prefix, 70% hits, $1.11 read, $2.22 write):
    //   100,000 * (400 * $20 + 420 * $1.11 + 180 * $2.22 + 500 * $40) / 1M
    //   = $2,886.58.
    // batch on 50% of requests at $8 input / $16 output:
    //   batch-only = 100,000 * 0.5 * (1,000 * $8 + 500 * $16) / 1M = $800.
    //   $800 is cheaper than 50% of the caching cost ($1,443.29), so
    //   afterBatch = $1,443.29 + $800 = $2,243.29.
    // routing 35% to tier-3 Luna at $400/month list (no cache or batch):
    //   $2,243.29 * 0.65 + $400 * 0.35 = $1,598.1385.
    // committed capacity last: $1,598.1385 * (1 - 0.20) = $1,278.5108.
    const line = makeLine();
    const result = calculateLine(line, fixtureCatalog);

    expect(result.baseline).toBe(20_000);
    expect(result.runningCosts.afterDowngrade).toBe(4_000);
    expect(result.runningCosts.afterCaching).toBeCloseTo(2_886.58, 6);
    expect(result.runningCosts.afterBatch).toBeCloseTo(2_243.29, 6);
    expect(result.runningCosts.afterRouting).toBeCloseTo(1_598.1385, 6);
    expect(result.runningCosts.afterCommitted).toBeCloseTo(1_278.5108, 6);
    expect(result.finalCost).toBeCloseTo(1_278.5108, 6);

    expect(result.savingsByLever.downgrade).toBe(16_000);
    expect(result.savingsByLever.caching).toBeCloseTo(1_113.42, 6);
    expect(result.savingsByLever.batch).toBeCloseTo(643.29, 6);
    expect(result.savingsByLever.routing).toBeCloseTo(645.1515, 6);
    expect(result.savingsByLever.committedCapacity).toBeCloseTo(319.6277, 6);

    const totalSaving =
      result.savingsByLever.downgrade +
      result.savingsByLever.caching +
      result.savingsByLever.batch +
      result.savingsByLever.routing +
      result.savingsByLever.committedCapacity;
    expect(totalSaving).toBeCloseTo(18_721.4892, 6);
    expect(totalSaving).toBeCloseTo(result.baseline - result.finalCost, 10);

    expect(result.chosenModelId).toBe("openai-gpt-6-2-sol");
    expect(result.flags).toContain("committed-capacity-applied");
    expect(result.reason).toContain("final cost");
    expect(result.topOptions).toHaveLength(3);
    for (const option of result.topOptions) {
      expect(option.finalCost).toBeGreaterThanOrEqual(0);
      expect(option.tradeOff.length).toBeGreaterThan(0);
    }
    const chosenOption = result.topOptions.find((option) => option.chosen);
    expect(chosenOption?.modelId).toBe("openai-gpt-6-2-sol");
    expect(chosenOption?.finalCost).toBe(result.finalCost);
  });

  it("does not double count levers and keeps every drop non-negative", () => {
    const engine = calculate(
      [
        makeLine({ id: "chat-line", taskType: "chat" }),
        makeLine({ id: "agentic-line", taskType: "agentic-multi-step" }),
      ],
      fixtureCatalog,
    );

    for (const line of engine.lines) {
      const drops = [
        line.runningCosts.baseline - line.runningCosts.afterDowngrade,
        line.runningCosts.afterDowngrade - line.runningCosts.afterCaching,
        line.runningCosts.afterCaching - line.runningCosts.afterBatch,
        line.runningCosts.afterBatch - line.runningCosts.afterRouting,
        line.runningCosts.afterRouting - line.runningCosts.afterCommitted,
      ];
      const leverSavings = [
        line.savingsByLever.downgrade,
        line.savingsByLever.caching,
        line.savingsByLever.batch,
        line.savingsByLever.routing,
        line.savingsByLever.committedCapacity,
      ];

      expect(drops).toEqual(leverSavings);
      for (const saving of leverSavings) {
        expect(saving).toBeGreaterThanOrEqual(0);
      }
      expect(leverSavings.reduce((sum, value) => sum + value, 0)).toBeCloseTo(
        line.baseline - line.finalCost,
        10,
      );
      expect(line.finalCost).toBeLessThanOrEqual(line.baseline);
      expect(line.finalCost).toBe(line.runningCosts.afterCommitted);
    }

    const totalsLeverSavings = [
      engine.totals.savingsByLever.downgrade,
      engine.totals.savingsByLever.caching,
      engine.totals.savingsByLever.batch,
      engine.totals.savingsByLever.routing,
      engine.totals.savingsByLever.committedCapacity,
    ];

    expect(engine.totals.currentMonthly).toBe(engine.totals.baseline);
    expect(engine.totals.optimisedMonthly).toBe(engine.totals.finalCost);
    expect(engine.totals.monthlySavings).toBe(
      engine.totals.savingsWithCommittedCapacity,
    );
    expect(engine.totals.annualSavings).toBe(
      engine.totals.monthlySavings * 12,
    );
    expect(engine.totals.savingsWithoutCommittedCapacity).toBe(
      engine.totals.baseline - engine.totals.runningCosts.afterRouting,
    );
    expect(engine.totals.savingsWithCommittedCapacity).toBe(
      engine.totals.baseline - engine.totals.finalCost,
    );
    expect(engine.totals.totalSavings).toBe(engine.totals.monthlySavings);
    expect(engine.totals.optimisedMonthly).toBeLessThanOrEqual(
      engine.totals.currentMonthly,
    );
    expect(
      totalsLeverSavings.reduce((sum, value) => sum + value, 0),
    ).toBeCloseTo(engine.totals.monthlySavings, 10);
    expect(engine.totals.summary).toContain("saving");
  });

  it("applies the committed-capacity discount last, after routing", () => {
    const result = calculateLine(makeLine(), fixtureCatalog);

    expect(result.runningCosts.afterCommitted).toBe(
      result.runningCosts.afterRouting * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.finalCost).toBe(result.runningCosts.afterCommitted);
    expect(result.finalCost).toBeLessThan(result.runningCosts.afterRouting);
    expect(result.savingsByLever.committedCapacity).toBe(
      result.runningCosts.afterRouting - result.finalCost,
    );
    expect(result.flags).toContain("committed-capacity-applied");
  });

  it("keeps a below-requirement current model and never recommends a costlier line", () => {
    const line = makeLine({
      modelId: "openai-gpt-6-luna",
      qualityRequirement: "must-stay-frontier",
      taskType: "chat",
      repeatedPrefixShare: 0,
      batchableShare: 0,
    });
    const result = calculateLine(line, fixtureCatalog);

    expect(result.chosenModelId).toBe("openai-gpt-6-luna");
    expect(result.flags).toContain(
      "downgrade-current-model-below-requirement",
    );
    expect(result.finalCost).toBeLessThanOrEqual(result.baseline);
    expect(result.finalCost).toBe(
      result.baseline * (1 - COMMITTED_DISCOUNT),
    );
    expect(result.savingsByLever.downgrade).toBe(0);
    expect(result.reason).toContain("already below");
    expect(result.downgradeReason).toContain("already below");

    const downgraded = calculateLine(
      makeLine({ modelId: "openai-gpt-6-3-astra" }),
      fixtureCatalog,
    );
    expect(downgraded.finalCost).toBeLessThanOrEqual(downgraded.baseline);
  });

  it("reports zero honestly when no lever can reduce a zero-cost line", () => {
    const zeroCostCatalog = withFixtureModel("openai-gpt-6-luna", {
      input: makeFixturePrice(0),
      output: makeFixturePrice(0),
    });
    const line = makeLine({
      modelId: "openai-gpt-6-luna",
      qualityRequirement: "cheapest-that-works",
      taskType: "chat",
      repeatedPrefixShare: 0,
      batchableShare: 0,
    });
    const result = calculateLine(line, zeroCostCatalog);

    expect(result.baseline).toBe(0);
    expect(result.finalCost).toBe(0);
    expect(result.flags).toContain("no-savings");
    expect(result.flags).not.toContain("committed-capacity-applied");
    expect(result.reason).toContain("reported savings are $0");
    expect(
      Object.values(result.savingsByLever).every((value) => value === 0),
    ).toBe(true);

    const engine = calculate([line], zeroCostCatalog);
    expect(engine.totals.monthlySavings).toBe(0);
    expect(engine.totals.annualSavings).toBe(0);
    expect(engine.totals.summary).toContain("No savings");
  });
});
