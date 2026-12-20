// These bounds reject NaN, Infinity, negatives, out-of-range shares and
// absurd magnitudes. They are the same bounds the later LLM intake path
// validates against.
export const LIMITS = {
  requestsPerMonth: { min: 1, max: 100_000_000 },
  tokens: { min: 1, max: 2_000_000 },
  share: { min: 0, max: 1 },
  maxLines: 10,
} as const;

export const MAX_WORKLOAD_LINES = LIMITS.maxLines;
