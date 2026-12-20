// Lever order is fixed: downgrade, caching, batch, routing, committed capacity
// (20%) last. No double-counting; each later lever runs on the model chosen by
// the downgrade step.
import type {
  Absent,
  CountFact,
  ModelEntry,
  ModelId,
  Price,
  PriceOrAbsent,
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
import { CACHE_HIT_RATE, CACHE_RETENTION_HOURS } from "./constants";
import type {
  BatchPricingRule,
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

function isPrice(value: PriceOrAbsent | undefined): value is Price {
  return value !== undefined && "usdPer1M" in value;
}

function isCount(
  value: CountFact | Absent | undefined,
): value is CountFact {
  return value !== undefined && "tokens" in value;
}

interface ModelCandidate {
  provider: ProviderName;
  model: ModelEntry;
  tier: Tier;
  listCost: number;
}

interface CachingOutcome {
  afterCaching: number;
  cachingSaving: number;
  cachingReason: string;
  flags: LineFlag[];
}

interface BatchOutcome {
  afterBatch: number;
  batchSaving: number;
  batchReason: string;
  batchPricingRule: BatchPricingRule;
  flags: LineFlag[];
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

function applyCaching(
  line: WorkloadLine,
  chosenModel: ModelEntry,
  afterDowngrade: number,
): CachingOutcome {
  const readPrice = chosenModel.cachedInputRead;

  if (!isPrice(readPrice)) {
    return {
      afterCaching: afterDowngrade,
      cachingSaving: 0,
      cachingReason: `${chosenModel.name} does not offer prompt caching, so caching was skipped.`,
      flags: ["caching-not-supported"],
    };
  }

  const prefixTokens = line.repeatedPrefixShare * line.avgInputTokens;
  const minimumPrefix = chosenModel.minCacheablePrefixTokens;
  const minimumTokens = isCount(minimumPrefix) ? minimumPrefix.tokens : 0;

  if (prefixTokens <= 0) {
    return {
      afterCaching: afterDowngrade,
      cachingSaving: 0,
      cachingReason: `No repeated-prefix tokens were supplied, so caching on ${chosenModel.name} was skipped.`,
      flags: ["caching-prefix-too-short"],
    };
  }

  if (prefixTokens < minimumTokens) {
    return {
      afterCaching: afterDowngrade,
      cachingSaving: 0,
      cachingReason: `Repeated prefix of ${prefixTokens} tokens is below ${chosenModel.name}'s ${minimumTokens}-token minimum cacheable prefix, so caching was skipped.`,
      flags: ["caching-prefix-too-short"],
    };
  }

  const hitTokens = prefixTokens * CACHE_HIT_RATE;
  const missTokens = prefixTokens - hitTokens;
  const uncachedInputTokens = line.avgInputTokens - prefixTokens;
  const missRate = isPrice(chosenModel.cacheWrite)
    ? chosenModel.cacheWrite.usdPer1M
    : chosenModel.input.usdPer1M;
  const storagePrice = chosenModel.cacheStoragePer1MTokenHour;
  const storageCost =
    prefixTokens *
    (isPrice(storagePrice) ? storagePrice.usdPer1M : 0) *
    CACHE_RETENTION_HOURS;

  const monthlyCost =
    (line.requestsPerMonth *
      (uncachedInputTokens * chosenModel.input.usdPer1M +
        hitTokens * readPrice.usdPer1M +
        missTokens * missRate +
        line.avgOutputTokens * chosenModel.output.usdPer1M +
        storageCost)) /
    TOKENS_PER_MILLION;
  const rawSaving = afterDowngrade - monthlyCost;

  if (rawSaving < 0) {
    return {
      afterCaching: afterDowngrade,
      cachingSaving: 0,
      cachingReason: `Caching on ${chosenModel.name} would have raised the monthly cost, so the saving was clamped to $0.`,
      flags: ["caching-saving-clamped"],
    };
  }

  return {
    afterCaching: monthlyCost,
    cachingSaving: rawSaving,
    cachingReason: `Applied prompt caching on ${chosenModel.name} at a ${Math.round(CACHE_HIT_RATE * 100)}% hit rate on the repeated prefix${isPrice(storagePrice) ? `, including ${CACHE_RETENTION_HOURS} hour of storage` : ""}.`,
    flags: ["caching-applied"],
  };
}

function applyBatch(
  line: WorkloadLine,
  chosenModel: ModelEntry,
  afterCaching: number,
): BatchOutcome {
  const batchInput = chosenModel.batchInput;
  const batchOutput = chosenModel.batchOutput;

  if (!isPrice(batchInput) || !isPrice(batchOutput)) {
    return {
      afterBatch: afterCaching,
      batchSaving: 0,
      batchReason: `${chosenModel.name} has no recorded batch input and output prices, so batch is not offered.`,
      batchPricingRule: "batch-not-offered",
      flags: ["batch-not-offered"],
    };
  }

  const batchableShare = line.batchableShare;
  if (batchableShare <= 0) {
    return {
      afterBatch: afterCaching,
      batchSaving: 0,
      batchReason: `Batchable share is 0%, so batch pricing was not applied on ${chosenModel.name}.`,
      batchPricingRule: "no-batchable-share",
      flags: ["batch-no-batchable-share"],
    };
  }

  const batchOnlyCost =
    (line.requestsPerMonth *
      batchableShare *
      (line.avgInputTokens * batchInput.usdPer1M +
        line.avgOutputTokens * batchOutput.usdPer1M)) /
    TOKENS_PER_MILLION;
  const cachingCostOnBatchableShare = afterCaching * batchableShare;

  // NON-STACKING RULE: no catalog entry documents batch and caching discounts
  // stacking with combined recorded rates, so a batchable request takes the
  // cheaper single path (batch-only prices or its step-2 caching price), never
  // both discounts.
  if (batchOnlyCost < cachingCostOnBatchableShare) {
    const nonBatchableCost = afterCaching * (1 - batchableShare);
    const rawAfterBatch = nonBatchableCost + batchOnlyCost;
    const rawSaving = afterCaching - rawAfterBatch;

    if (rawSaving < 0) {
      return {
        afterBatch: afterCaching,
        batchSaving: 0,
        batchReason: `Batch pricing would have raised the cost on the batchable share of ${chosenModel.name}, so the saving was clamped to $0.`,
        batchPricingRule: "batch-saving-clamped",
        flags: ["batch-saving-clamped"],
      };
    }

    return {
      afterBatch: rawAfterBatch,
      batchSaving: rawSaving,
      batchReason: `Applied recorded batch input and output prices to the ${Math.round(batchableShare * 100)}% batchable share of ${chosenModel.name}; the other requests kept their step-2 price.`,
      batchPricingRule: "non-stacking-cheaper-of-batch-or-caching",
      flags: ["batch-applied"],
    };
  }

  return {
    afterBatch: afterCaching,
    batchSaving: 0,
    batchReason: `Kept the step-2 price on the ${Math.round(batchableShare * 100)}% batchable share of ${chosenModel.name} because it was cheaper than or equal to batch-only pricing; batch and caching were not stacked.`,
    batchPricingRule: "non-stacking-cheaper-of-batch-or-caching",
    flags: ["batch-not-cheaper"],
  };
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
  const caching = applyCaching(line, chosenModel, afterDowngrade);
  const afterCaching = caching.afterCaching;
  flags.push(...caching.flags);
  const batch = applyBatch(line, chosenModel, afterCaching);
  const afterBatch = batch.afterBatch;
  flags.push(...batch.flags);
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
      afterCaching,
      afterBatch,
    },
    savingsByLever: {
      downgrade: downgradeSaving,
      caching: caching.cachingSaving,
      batch: batch.batchSaving,
    },
    finalCost: afterBatch,
    chosenModelId,
    chosenProvider,
    flags,
    reason,
    cachingReason: caching.cachingReason,
    batchPricingRule: batch.batchPricingRule,
    batchReason: batch.batchReason,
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
  const afterCaching = lineResults.reduce(
    (sum, line) => sum + line.runningCosts.afterCaching,
    0,
  );
  const afterBatch = lineResults.reduce(
    (sum, line) => sum + line.runningCosts.afterBatch,
    0,
  );
  const downgradeSaving = baseline - afterDowngrade;
  const cachingSaving = afterDowngrade - afterCaching;
  const batchSaving = afterCaching - afterBatch;
  const totalSavings = baseline - afterBatch;

  return {
    lines: lineResults,
    totals: {
      baseline,
      runningCosts: {
        baseline,
        afterDowngrade,
        afterCaching,
        afterBatch,
      },
      savingsByLever: {
        downgrade: downgradeSaving,
        caching: cachingSaving,
        batch: batchSaving,
      },
      totalSavings,
      finalCost: afterBatch,
    },
  };
}
