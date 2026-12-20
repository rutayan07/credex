import type { ModelId, ProviderName } from "../../data/pricing";
import type { Tier } from "../../data/tiers";

export type LineFlag =
  | "baseline-assumes-no-caching-or-batching"
  | "downgrade-applied"
  | "downgrade-no-cheaper-eligible-model"
  | "downgrade-current-model-below-requirement";

export interface RunningCosts {
  baseline: number;
  afterDowngrade: number;
}

export interface SavingsByLever {
  downgrade: number;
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
