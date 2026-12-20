import { describe, expect, it } from "vitest";
import { pricingCatalog } from "./pricing";
import { meetsRequirement, tiers } from "./tiers";
import type { TaskType, Tier } from "./tiers";

const TASK_TYPES: TaskType[] = [
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic-multi-step",
];

const TIERS: Tier[] = [1, 2, 3, null];

describe("quality tiers", () => {
  it("covers every catalog model across all six task types exactly once", () => {
    const modelIds = pricingCatalog.providers.flatMap((provider) =>
      provider.models.map((model) => model.id),
    );
    const expected = new Set(
      modelIds.flatMap((modelId) =>
        TASK_TYPES.map((task) => `${modelId}|${task}`),
      ),
    );
    const actual = tiers.map((placement) => `${placement.modelId}|${placement.task}`);

    expect(tiers).toHaveLength(modelIds.length * TASK_TYPES.length);
    expect(new Set(actual).size).toBe(actual.length);
    expect(new Set(actual)).toEqual(expected);
  });

  it("gives every placement either a dated source or a judgment note", () => {
    for (const placement of tiers) {
      if (placement.source) {
        expect(placement.source.url).toMatch(/^https:\/\//);
        expect(placement.source.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(placement.judgment).toBeUndefined();
      } else {
        expect(placement.judgment?.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("implements requirement thresholds and rejects null for every requirement", () => {
    expect(meetsRequirement(1, "must-stay-frontier")).toBe(true);
    expect(meetsRequirement(2, "must-stay-frontier")).toBe(false);
    expect(meetsRequirement(3, "must-stay-frontier")).toBe(false);
    expect(meetsRequirement(null, "must-stay-frontier")).toBe(false);

    expect(meetsRequirement(1, "good-enough-is-fine")).toBe(true);
    expect(meetsRequirement(2, "good-enough-is-fine")).toBe(true);
    expect(meetsRequirement(3, "good-enough-is-fine")).toBe(false);
    expect(meetsRequirement(null, "good-enough-is-fine")).toBe(false);

    for (const tier of [1, 2, 3] as Tier[]) {
      expect(meetsRequirement(tier, "cheapest-that-works")).toBe(true);
    }
    expect(meetsRequirement(null, "cheapest-that-works")).toBe(false);
    expect(TIERS.every((tier) => meetsRequirement(tier, "good-enough-is-fine") === (tier === 1 || tier === 2))).toBe(true);
  });
});
