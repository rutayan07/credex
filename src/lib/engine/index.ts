// Lever order is fixed: downgrade, caching, batch, routing, committed capacity
// (20%) last. No double-counting; each later lever runs on the model chosen by
// the downgrade step.
import type {
  ModelEntry,
  ModelId,
  PricingCatalog,
  ProviderName,
} from "../../data/pricing";
import {
  meetsRequirement,
  tiers,
  type TaskType,
  type Tier,
} from "../../data/tiers";
import type { WorkloadLine } from "../workload/types";
import type {
  EngineResult,
  LineFlag,
  LineResult,
  TopOption,
} from "./types";

export const BASELINE_ASSUMPTION_NOTE =
  "Baseline assumes you are not already caching or batching requests; it uses list prices only.";

const TOKENS_PER_MILLION = 1_000_000;
const TOP_OPTIONS_LIMIT = 3;

const tierByModelAndTask = new Map<string, Tier>();
for (const placement of tiers) {
  tierByModelAndTask.set(
    `${placement.modelId}|${placement.task}`,
    placement.tier,
  );
}

interface ModelCandidate {
  provider: ProviderName;
  model: ModelEntry;
  tier: Tier;
  listCost: number;
}

function tierFor(modelId: string, taskType: TaskType): Tier {
  return tierByModelAndTask.get(`${modelId}|${taskType}`) ?? null;
}

function tierRank(tier: Tier): number {
  return tier === null ? 4 : tier;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareCandidates(a: ModelCandidate, b: ModelCandidate): number {
  return (
    a.listCost - b.listCost ||
    tierRank(a.tier) - tierRank(b.tier) ||
    compareStrings(a.model.id, b.model.id)
  );
}

function listCost(line: WorkloadLine, model: ModelEntry): number {
  return (
    (line.requestsPerMonth *
      (line.avgInputTokens * model.input.usdPer1M +
        line.avgOutputTokens * model.output.usdPer1M)) /
    TOKENS_PER_MILLION
  );
}

function findCurrentModel(
  line: WorkloadLine,
  catalog: PricingCatalog,
): ModelEntry {
  for (const provider of catalog.providers) {
    if (provider.provider !== line.provider) continue;
    const match = provider.models.find((model) => model.id === line.modelId);
    if (match) return match;
  }
  throw new Error(
    `Model "${line.modelId}" was not found under provider "${line.provider}" in the pricing catalog.`,
  );
}

function eligibleCandidates(
  line: WorkloadLine,
  catalog: PricingCatalog,
): ModelCandidate[] {
  const candidates: ModelCandidate[] = [];
  for (const provider of catalog.providers) {
    for (const model of provider.models) {
      const tier = tierFor(model.id, line.taskType);
      if (!meetsRequirement(tier, line.qualityRequirement)) continue;
      candidates.push({
        provider: provider.provider,
        model,
        tier,
        listCost: listCost(line, model),
      });
    }
  }
  return candidates.sort(compareCandidates);
}

export function calculateLine(
  line: WorkloadLine,
  catalog: PricingCatalog,
): LineResult {
  const currentModel = findCurrentModel(line, catalog);
  const baseline = listCost(line, currentModel);
  const currentTier = tierFor(currentModel.id, line.taskType);
  const currentMeetsRequirement = meetsRequirement(
    currentTier,
    line.qualityRequirement,
  );
  const eligible = eligibleCandidates(line, catalog);

  const flags: LineFlag[] = ["baseline-assumes-no-caching-or-batching"];
  let chosenModel = currentModel;
  let chosenProvider: ProviderName = line.provider;
  let afterDowngrade = baseline;
  let reason: string;

  if (!currentMeetsRequirement) {
    flags.push("downgrade-current-model-below-requirement");
    reason = `Kept ${currentModel.name}: it is already below the ${line.qualityRequirement} quality requirement, so no downgrade was applied.`;
  } else {
    const cheapest = eligible[0];
    if (cheapest !== undefined && cheapest.listCost < baseline) {
      chosenModel = cheapest.model;
      chosenProvider = cheapest.provider;
      afterDowngrade = cheapest.listCost;
      flags.push("downgrade-applied");
      reason = `Downgraded from ${currentModel.name} to ${chosenModel.name} because it is the cheapest eligible model meeting the ${line.qualityRequirement} quality requirement.`;
    } else {
      flags.push("downgrade-no-cheaper-eligible-model");
      reason = `Kept ${currentModel.name}: no eligible model is cheaper at list price, so no downgrade was applied.`;
    }
  }

  const downgradeSaving = baseline - afterDowngrade;
  const chosenModelId = chosenModel.id as ModelId;

  const topOptions: TopOption[] = eligible
    .slice(0, TOP_OPTIONS_LIMIT)
    .map((candidate) => ({
      modelId: candidate.model.id,
      provider: candidate.provider,
      tier: candidate.tier,
      listCost: candidate.listCost,
      chosen:
        candidate.model.id === chosenModelId &&
        candidate.provider === chosenProvider,
    }));

  return {
    lineId: line.id,
    baseline,
    runningCosts: {
      baseline,
      afterDowngrade,
    },
    savingsByLever: {
      downgrade: downgradeSaving,
    },
    finalCost: afterDowngrade,
    chosenModelId,
    chosenProvider,
    flags,
    reason,
    baselineNote: BASELINE_ASSUMPTION_NOTE,
    topOptions,
  };
}

export function calculate(
  lines: WorkloadLine[],
  catalog: PricingCatalog,
): EngineResult {
  const lineResults = lines.map((line) => calculateLine(line, catalog));
  const baseline = lineResults.reduce((sum, line) => sum + line.baseline, 0);
  const afterDowngrade = lineResults.reduce(
    (sum, line) => sum + line.runningCosts.afterDowngrade,
    0,
  );
  const totalSavings = baseline - afterDowngrade;

  return {
    lines: lineResults,
    totals: {
      baseline,
      runningCosts: {
        baseline,
        afterDowngrade,
      },
      savingsByLever: {
        downgrade: totalSavings,
      },
      totalSavings,
      finalCost: afterDowngrade,
    },
  };
}
