import type { ModelId, ProviderName } from "../../data/pricing";
import type { Tier } from "../../data/tiers";

export type LineFlag =
  | "baseline-assumes-no-caching-or-batching"
  | "downgrade-applied"
  | "downgrade-no-cheaper-eligible-model"
  | "downgrade-current-model-below-requirement"
  | "caching-applied"
  | "caching-not-supported"
  | "caching-prefix-too-short"
  | "caching-saving-clamped"
  | "batch-applied"
  | "batch-not-offered"
  | "batch-no-batchable-share"
  | "batch-not-cheaper"
  | "batch-saving-clamped";

export type BatchPricingRule =
  | "batch-not-offered"
  | "no-batchable-share"
  | "non-stacking-cheaper-of-batch-or-caching"
  | "batch-saving-clamped";

export interface RunningCosts {
  baseline: number;
  afterDowngrade: number;
  afterCaching: number;
  afterBatch: number;
}

export interface SavingsByLever {
  downgrade: number;
  caching: number;
  batch: number;
}

export interface TopOption {
  modelId: ModelId;
  provider: ProviderName;
  tier: Tier;
  listCost: number;
  chosen: boolean;
}

export interface LineResult {
  lineId: string;
  baseline: number;
  runningCosts: RunningCosts;
  savingsByLever: SavingsByLever;
  finalCost: number;
  chosenModelId: ModelId;
  chosenProvider: ProviderName;
  flags: LineFlag[];
  reason: string;
  cachingReason: string;
  batchPricingRule: BatchPricingRule;
  batchReason: string;
  baselineNote: string;
  topOptions: TopOption[];
}

export interface EngineTotals {
  baseline: number;
  runningCosts: RunningCosts;
  savingsByLever: SavingsByLever;
  totalSavings: number;
  finalCost: number;
}

export interface EngineResult {
  lines: LineResult[];
  totals: EngineTotals;
}
