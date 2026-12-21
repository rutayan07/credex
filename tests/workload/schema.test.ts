import { describe, expect, it } from "vitest";
import { defaultWorkloadLine } from "../../src/lib/workload/defaults";
import {
  parseResult,
  workloadLineSchema,
} from "../../src/lib/workload/schema";
import type { WorkloadLine } from "../../src/lib/workload/types";

function validLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    ...defaultWorkloadLine,
    provenance: { ...defaultWorkloadLine.provenance },
    ...overrides,
  };
}

describe("workload line schema", () => {
  it("parses a valid line with provenance", () => {
    const parsed = workloadLineSchema.safeParse(validLine());

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.provider).toBe("OpenAI");
      expect(parsed.data.modelId).toBe("openai-gpt-6-2-sol");
      expect(parsed.data.provenance).toEqual(defaultWorkloadLine.provenance);
    }

    const result = parseResult(validLine());
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects an unknown model id", () => {
    const result = parseResult({
      ...validLine(),
      modelId: "openai-not-a-real-model",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: "modelId" }),
        ]),
      );
    }
  });

  it("rejects out-of-range, NaN, Infinity and negative numbers", () => {
    const cases: Array<[keyof WorkloadLine, number]> = [
      ["requestsPerMonth", 0],
      ["requestsPerMonth", -1],
      ["requestsPerMonth", Number.NaN],
      ["requestsPerMonth", Number.POSITIVE_INFINITY],
      ["avgInputTokens", 0],
      ["avgInputTokens", 2_000_001],
      ["avgInputTokens", Number.NaN],
      ["avgOutputTokens", -5],
      ["avgOutputTokens", Number.POSITIVE_INFINITY],
    ];

    for (const [field, value] of cases) {
      const result = parseResult({ ...validLine(), [field]: value });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((error) => error.path === field)).toBe(true);
      }
    }
  });

  it("rejects shares outside 0-1", () => {
    const cases: Array<[keyof WorkloadLine, number]> = [
      ["repeatedPrefixShare", -0.01],
      ["repeatedPrefixShare", 1.01],
      ["batchableShare", -0.5],
      ["batchableShare", 1.5],
      ["batchableShare", Number.NaN],
      ["repeatedPrefixShare", Number.POSITIVE_INFINITY],
    ];

    for (const [field, value] of cases) {
      const result = parseResult({ ...validLine(), [field]: value });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((error) => error.path === field)).toBe(true);
      }
    }
  });

  it("rejects a model that belongs to a different provider", () => {
    const result = parseResult({
      ...validLine(),
      provider: "Anthropic",
      modelId: "openai-gpt-6-3-astra",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "modelId",
            message: "modelId must belong to the selected provider",
          }),
        ]),
      );
    }
  });

  it("rejects a provider that is not in the catalog", () => {
    const result = parseResult({
      ...validLine(),
      provider: "Not A Provider",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.path === "provider")).toBe(
        true,
      );
    }
  });
});
