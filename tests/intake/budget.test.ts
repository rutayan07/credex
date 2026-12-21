import { describe, expect, it } from "vitest";
import {
  decideBudget,
  dailyRequestCap,
  dailyUsdCap,
  estimateRequestCostUsd,
  DEFAULT_DAILY_REQUEST_CAP,
  DEFAULT_DAILY_USD_CAP,
  DEFAULT_ESTIMATED_COST_USD,
} from "../../src/lib/llm/budget";

const base = {
  spentUsd: 0,
  requests: 0,
  capUsd: 1,
  maxRequests: 200,
  estimateUsd: 0.002,
};

describe("decideBudget", () => {
  it("allows a request that lands exactly on the cap", () => {
    const decision = decideBudget({
      ...base,
      spentUsd: 0.998,
      estimateUsd: 0.002,
    });

    expect(decision).toEqual({ allow: true });
  });

  it("denies a request one cent past the cap", () => {
    const decision = decideBudget({
      ...base,
      spentUsd: 0.999,
      estimateUsd: 0.002,
    });

    expect(decision).toEqual({ allow: false, reason: "cap-reached" });
  });

  it("denies once the daily request cap is reached", () => {
    const decision = decideBudget({
      ...base,
      requests: DEFAULT_DAILY_REQUEST_CAP,
    });

    expect(decision).toEqual({ allow: false, reason: "cap-reached" });
  });

  it("allows the last request under the daily request cap", () => {
    const decision = decideBudget({
      ...base,
      requests: DEFAULT_DAILY_REQUEST_CAP - 1,
    });

    expect(decision).toEqual({ allow: true });
  });

  it("denies when the configuration is missing or unusable", () => {
    expect(
      decideBudget({ ...base, capUsd: Number.NaN }).allow,
    ).toBe(false);
    expect(
      decideBudget({ ...base, maxRequests: Number.NaN }),
    ).toEqual({ allow: false, reason: "config-missing" });
    expect(decideBudget({ ...base, capUsd: 0 })).toEqual({
      allow: false,
      reason: "cap-reached",
    });
  });

  it("reads the caps from the environment with safe defaults", () => {
    expect(estimateRequestCostUsd({})).toBe(DEFAULT_ESTIMATED_COST_USD);
    expect(dailyUsdCap({})).toBe(DEFAULT_DAILY_USD_CAP);
    expect(dailyRequestCap({})).toBe(DEFAULT_DAILY_REQUEST_CAP);

    expect(
      estimateRequestCostUsd({ LLM_ESTIMATED_COST_USD: "0.01" }),
    ).toBe(0.01);
    expect(dailyUsdCap({ LLM_DAILY_USD_CAP: "5" })).toBe(5);
    expect(dailyRequestCap({ LLM_DAILY_REQUEST_CAP: "50" })).toBe(50);
    expect(dailyRequestCap({ LLM_DAILY_REQUEST_CAP: "abc" })).toBeNaN();
  });
});
