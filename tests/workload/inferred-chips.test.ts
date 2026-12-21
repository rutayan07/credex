import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WorkloadForm } from "../../src/app/workload-form";
import type { Provenance, WorkloadLine } from "../../src/lib/workload/types";

function makeLine(overrides: Partial<Record<string, Provenance>> = {}): WorkloadLine {
  const provenance: WorkloadLine["provenance"] = {
    provider: "user",
    modelId: "user",
    requestsPerMonth: "user",
    avgInputTokens: "user",
    avgOutputTokens: "user",
    taskType: "user",
    qualityRequirement: "user",
    repeatedPrefixShare: "user",
    batchableShare: "user",
  };
  for (const [field, value] of Object.entries(overrides)) {
    provenance[field as keyof WorkloadLine["provenance"]] = value as Provenance;
  }
  return {
    id: "workload-line-1",
    provider: "OpenAI",
    modelId: "openai-gpt-6-2-sol",
    requestsPerMonth: 40_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 400,
    taskType: "chat",
    qualityRequirement: "good-enough-is-fine",
    repeatedPrefixShare: 0.6,
    batchableShare: 0,
    provenance,
  };
}

function render(line: WorkloadLine): string {
  return renderToStaticMarkup(
    createElement(WorkloadForm, {
      onReview: () => {},
      initialLines: [line],
    }),
  );
}

function chipIds(html: string): string[] {
  return [...html.matchAll(/id="(workload-line-\d+-[A-Za-z]+-inferred)"/g)].map(
    (match) => match[1],
  );
}

describe("inferred provenance chips", () => {
  it("renders the word inferred beside exactly the inferred fields", () => {
    const html = render(
      makeLine({ modelId: "inferred", avgInputTokens: "inferred" }),
    );

    expect(chipIds(html).sort()).toEqual([
      "workload-line-0-avgInputTokens-inferred",
      "workload-line-0-modelId-inferred",
    ]);
    expect(html).toContain(">inferred<");
  });

  it("ties the chip to its input so a screen reader hears it", () => {
    const html = render(makeLine({ modelId: "inferred" }));

    expect(html).toMatch(
      /id="workload-line-0-modelId"[^>]*aria-describedby="workload-line-0-modelId-inferred"/,
    );
  });

  it("drops one chip when that field becomes the user's own value", () => {
    const before = render(
      makeLine({ modelId: "inferred", avgInputTokens: "inferred" }),
    );
    const after = render(makeLine({ avgInputTokens: "inferred" }));

    expect(chipIds(before)).toHaveLength(2);
    expect(chipIds(after)).toEqual(["workload-line-0-avgInputTokens-inferred"]);
    expect(after).not.toContain("workload-line-0-modelId-inferred");
  });

  it("renders no chip at all when every field came from the user", () => {
    const html = render(makeLine());

    expect(chipIds(html)).toEqual([]);
    expect(html).not.toContain(">inferred<");
  });
});
