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
  | "batch-saving-clamped"
  | "routing-applied"
  | "routing-share-zero"
  | "routing-tier3-not-allowed"
  | "routing-no-tier3-model"
  | "routing-already-tier3"
  | "routing-not-cheaper";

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
  afterRouting: number;
}

export interface SavingsByLever {
  downgrade: number;
  caching: number;
  batch: number;
  routing: number;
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
  routedModelId: ModelId | null;
  routedProvider: ProviderName | null;
  routedShare: number;
  primaryShare: number;
  routingReason: string;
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
