import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultsView } from "../../src/app/results-view";
import {
  formatCurrency,
  formatEngineMoneyText,
  formatPercent,
} from "../../src/lib/display";
import { calculate } from "../../src/lib/engine";
import type { WorkloadLine } from "../../src/lib/workload/types";
import { fixtureCatalog, withFixtureModel } from "../fixtures/catalog";

const FIXTURE_URL = "https://example.com/fixture-pricing";

function makeFixturePrice(usdPer1M: number) {
  return {
    usdPer1M,
    sourceUrl: FIXTURE_URL,
    checkedOn: "2026-01-01",
    note: "Fake results-view test override price; not a real provider price.",
  };
}

function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "results-view-line",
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

describe("display formatting", () => {
  it("rounds money for display with two decimals and thousands separators", () => {
    expect(formatCurrency(20_000)).toBe("$20,000.00");
    expect(formatCurrency(1_278.5108)).toBe("$1,278.51");
    expect(formatCurrency(0)).toBe("$0.00");
    expect(formatEngineMoneyText("Final cost $1,278.5108/month vs $20,000.")).toBe(
      "Final cost $1,278.51/month vs $20,000.00.",
    );
  });

  it("formats ratios as whole-number percents", () => {
    expect(formatPercent(0.35)).toBe("35%");
    expect(formatPercent(0.07)).toBe("7%");
    expect(formatPercent(0)).toBe("0%");
  });
});

describe("results view", () => {
  it("renders the worked-example hand calculation with formatted money and options", () => {
    const result = calculate([makeLine()], fixtureCatalog);
    const fullPrecisionSnapshot = JSON.stringify(result);

    const html = renderToStaticMarkup(
      createElement(ResultsView, { result, onEdit: () => {} }),
    );

    expect(JSON.stringify(result)).toBe(fullPrecisionSnapshot);
    expect(html).not.toMatch(/\$\d[\d,]*\.\d{3,}/);

    // Headline totals from the hand-checked worked example.
    for (const amount of [
      "$20,000.00",
      "$1,278.51",
      "$18,721.49",
      "$224,657.87",
      "$18,401.86",
    ]) {
      expect(html).toContain(amount);
    }

    // Per-line running costs after each lever and each lever saving.
    for (const amount of [
      "$4,000.00",
      "$2,886.58",
      "$2,243.29",
      "$1,598.14",
      "$16,000.00",
      "$1,113.42",
      "$643.29",
      "$645.15",
      "$319.63",
    ]) {
      expect(html).toContain(amount);
    }

    expect(html).toContain("GPT-6.2 Sol (OpenAI)");
    expect(html).toContain("final cost of $1,278.51/month");
    expect(html).toContain("$18,721.49/month saved versus the $20,000.00 baseline");
    expect(html).toContain("baseline-assumes-no-caching-or-batching");
    expect(html).toContain("committed-capacity-applied");

    // Three eligible options, with the chosen one clearly marked.
    expect(html).toContain("Chosen: tier 2 at $4,000.00/month list, $1,278.51/month after all levers.");
    expect(html).toContain("Gemini Helium");
    expect(html).toContain("GPT-6.3 Astra");
    expect(html.match(/<strong>Recommendation<\/strong>/g)).toHaveLength(1);
    expect(html.match(/>Alternative</g)).toHaveLength(2);

    // Semantic table headers and document heading order.
    expect(html).toMatch(/<th scope="col"[^>]*>Lever<\/th>/);
    expect(html).toMatch(/<th scope="col"[^>]*>Baseline<\/th>/);
    expect(html).toMatch(/<th scope="col"[^>]*>List price \(USD\/month\)<\/th>/);
    expect(html).toMatch(/<th scope="row"[^>]*>Line 1<\/th>/);
    expect(html.indexOf(">Results</h2>")).toBeLessThan(
      html.indexOf(">Headline numbers</h3>"),
    );
    expect(html.indexOf(">Headline numbers</h3>")).toBeLessThan(
      html.indexOf(">Savings by lever across all lines</h3>"),
    );
    expect(html.indexOf(">Savings by lever across all lines</h3>")).toBeLessThan(
      html.indexOf(">Per-line breakdown</h3>"),
    );
    expect(html.indexOf(">Per-line breakdown</h3>")).toBeLessThan(
      html.indexOf(">Line details and eligible options</h3>"),
    );
    expect(html.indexOf(">Line details and eligible options</h3>")).toBeLessThan(
      html.indexOf(">Notes about these results</h3>"),
    );

    // Visible notes.
    expect(html).toContain(
      "Output token counts should include any reasoning/thinking tokens.",
    );
    expect(html).toContain(
      "Token counts are assumed equal across models even though tokenizers differ.",
    );
    expect(html).toContain(
      "Models not in the catalog are unsupported, and there are no custom prices.",
    );
    expect(html).toContain(
      "The committed-capacity step is an assumption about Meterline pricing.",
    );
  });

  it("says zero savings in words rather than a dash", () => {
    const zeroCostCatalog = withFixtureModel("openai-gpt-6-luna", {
      input: makeFixturePrice(0),
      output: makeFixturePrice(0),
    });
    const line = makeLine({
      modelId: "openai-gpt-6-luna",
      qualityRequirement: "cheapest-that-works",
      repeatedPrefixShare: 0,
      batchableShare: 0,
    });
    const result = calculate([line], zeroCostCatalog);
    const html = renderToStaticMarkup(
      createElement(ResultsView, { result, onEdit: () => {} }),
    );

    expect(html).toContain("No savings on this line");
    expect(html).not.toMatch(/<td[^>]*>\s*[-—–]\s*<\/td>/);
  });
});
