import { describe, expect, it } from "vitest";
import { toWorkloadLines } from "../../src/lib/llm/validate";

function line(overrides: Record<string, unknown> = {}) {
  return {
    label: "Support bot",
    provider: "OpenAI",
    modelId: "openai-gpt-6-2-sol",
    requests: { count: 40_000, period: "month" },
    avgInputTokens: 1_200,
    avgOutputTokens: 400,
    taskType: "chat",
    qualityRequirement: "good-enough-is-fine",
    repeatedPrefixShare: 0.6,
    batchableShare: 0,
    provenance: {
      provider: "user",
      modelId: "inferred",
      requests: "user",
      avgInputTokens: "inferred",
      avgOutputTokens: "inferred",
      taskType: "inferred",
      qualityRequirement: "inferred",
      repeatedPrefixShare: "inferred",
      batchableShare: "inferred",
    },
    note: "Assumed a long system prompt for the input tokens.",
    ...overrides,
  };
}

function response(lines: unknown[], questions: string[] = []) {
  return { lines, questions };
}

describe("intake validation", () => {
  it("maps a valid reply to workload lines and keeps inferred provenance", () => {
    const result = toWorkloadLines(response([line()]));

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.lines).toHaveLength(1);
    const [mapped] = result.lines;
    expect(mapped.id).toBe("workload-line-1");
    expect(mapped.provider).toBe("OpenAI");
    expect(mapped.modelId).toBe("openai-gpt-6-2-sol");
    expect(mapped.requestsPerMonth).toBe(40_000);
    expect(mapped.provenance.modelId).toBe("inferred");
    expect(mapped.provenance.provider).toBe("user");
    expect(result.assumptions[0]).toContain("long system prompt");
  });

  it("converts a stated period to a monthly figure", () => {
    const result = toWorkloadLines(
      response([line({ requests: { count: 1_000, period: "day" } })]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0].requestsPerMonth).toBe(30_000);
  });

  it("fills a null number from the form default and marks it inferred", () => {
    const result = toWorkloadLines(
      response([line({ avgInputTokens: null, avgOutputTokens: null })]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0].avgInputTokens).toBeGreaterThan(0);
    expect(result.lines[0].provenance.avgInputTokens).toBe("inferred");
    expect(result.lines[0].provenance.avgOutputTokens).toBe("inferred");
  });

  it("rejects a model id outside the catalog", () => {
    const result = toWorkloadLines(
      response([line({ modelId: "openai-gpt-4-turbo" })]),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path.includes("modelId"))).toBe(
      true,
    );
  });

  it("rejects requests above the engine's monthly ceiling", () => {
    const result = toWorkloadLines(
      response([line({ requests: { count: 500_000_000, period: "month" } })]),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rejects an unknown task type", () => {
    const result = toWorkloadLines(response([line({ taskType: "vision" })]));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path.includes("taskType"))).toBe(
      true,
    );
  });

  it("rejects a provider and model from different vendors", () => {
    const result = toWorkloadLines(
      response([line({ provider: "Anthropic", modelId: "openai-gpt-6-2-sol" })]),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path.includes("modelId"))).toBe(
      true,
    );
  });

  it("rejects more than ten lines", () => {
    const result = toWorkloadLines(response(Array.from({ length: 11 }, () => line())));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.path.startsWith("lines"))).toBe(
      true,
    );
  });

  it("accepts an empty lines array and carries the question as an assumption", () => {
    const result = toWorkloadLines(
      response([], ["What do you run today?"]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines).toEqual([]);
    expect(result.assumptions[0]).toContain("What do you run today?");
  });

  it("rejects a reply that is not an object with lines", () => {
    expect(toWorkloadLines({ nope: true }).ok).toBe(false);
    expect(toWorkloadLines("hello").ok).toBe(false);
  });
});
