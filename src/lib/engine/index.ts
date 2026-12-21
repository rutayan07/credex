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
import {
  CACHE_HIT_RATE,
  CACHE_RETENTION_HOURS,
  COMMITTED_DISCOUNT,
  ROUTING_SHARE,
} from "./constants";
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

interface RoutingOutcome {
  afterRouting: number;
  routingSaving: number;
  routedModelId: ModelId | null;
  routedProvider: ProviderName | null;
  routedShare: number;
  primaryShare: number;
  routingReason: string;
  flags: LineFlag[];
}

interface CommittedOutcome {
  afterCommitted: number;
  committedSaving: number;
  committedReason: string;
  flags: LineFlag[];
}

interface Tier3Candidate {
  provider: ProviderName;
  model: ModelEntry;
  afterBatch: number;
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

function costAfterCachingAndBatch(
  line: WorkloadLine,
  model: ModelEntry,
): number {
  const list = listCost(line, model);
  const caching = applyCaching(line, model, list);
  const batch = applyBatch(line, model, caching.afterCaching);
  return batch.afterBatch;
}

function cheapestTier3Candidate(
  line: WorkloadLine,
  catalog: PricingCatalog,
): Tier3Candidate | undefined {
  let best: Tier3Candidate | undefined;

  for (const provider of catalog.providers) {
    for (const model of provider.models) {
      const tier = tierFor(model.id, line.taskType);
      if (tier !== 3) continue;
      const candidate: Tier3Candidate = {
        provider: provider.provider,
        model,
        afterBatch: costAfterCachingAndBatch(line, model),
      };
      if (
        best === undefined ||
        candidate.afterBatch < best.afterBatch ||
        (candidate.afterBatch === best.afterBatch &&
          compareStrings(candidate.model.id, best.model.id) < 0)
      ) {
        best = candidate;
      }
    }
  }

  return best;
}

function applyRouting(
  line: WorkloadLine,
  chosenModel: ModelEntry,
  chosenTier: Tier,
  afterBatch: number,
  catalog: PricingCatalog,
): RoutingOutcome {
  const skip = (
    flag: LineFlag,
    routingReason: string,
  ): RoutingOutcome => ({
    afterRouting: afterBatch,
    routingSaving: 0,
    routedModelId: null,
    routedProvider: null,
    routedShare: 0,
    primaryShare: 1,
    routingReason,
    flags: [flag],
  });

  if (chosenTier === 3) {
    return skip(
      "routing-already-tier3",
      `${chosenModel.name} is already a tier-3 model for ${line.taskType}, so routing was not applied.`,
    );
  }

  const configuredShare = ROUTING_SHARE[line.taskType];
  if (configuredShare <= 0) {
    return skip(
      "routing-share-zero",
      `The routing share for ${line.taskType} is 0%, so routing was not applied.`,
    );
  }

  if (line.qualityRequirement === "must-stay-frontier") {
    return skip(
      "routing-tier3-not-allowed",
      `${chosenModel.name} must stay frontier for this line, so no share was routed to tier 3.`,
    );
  }

  const tier3 = cheapestTier3Candidate(line, catalog);
  if (tier3 === undefined) {
    return skip(
      "routing-no-tier3-model",
      `No tier-3 model is placed as suitable for ${line.taskType}, so routing was not applied.`,
    );
  }

  const routedShare = configuredShare;
  const primaryShare = 1 - routedShare;
  // Split: `primaryShare` of requests stay on the step-1 model at its after-batch
  // cost, while `routedShare` move to the cheapest eligible tier-3 model priced
  // through its own caching and batch levers; the two slices are summed.
  const routedCost =
    afterBatch * primaryShare + tier3.afterBatch * routedShare;

  if (routedCost >= afterBatch) {
    return skip(
      "routing-not-cheaper",
      `Routing ${Math.round(routedShare * 100)}% to ${tier3.model.name} would not be cheaper than keeping all requests on ${chosenModel.name}, so r was set to 0 and routing was skipped.`,
    );
  }

  return {
    afterRouting: routedCost,
    routingSaving: afterBatch - routedCost,
    routedModelId: tier3.model.id as ModelId,
    routedProvider: tier3.provider,
    routedShare,
    primaryShare,
    routingReason: `Routed ${Math.round(routedShare * 100)}% of requests to tier-3 ${tier3.model.name} and kept ${Math.round(primaryShare * 100)}% on ${chosenModel.name}; both sides include their own caching and batch pricing.`,
    flags: ["routing-applied"],
  };
}

function applyCommittedCapacity(afterRouting: number): CommittedOutcome {
  const afterCommitted = Math.max(
    0,
    afterRouting * (1 - COMMITTED_DISCOUNT),
  );
  const committedSaving = Math.max(0, afterRouting - afterCommitted);

  if (committedSaving <= 0) {
    return {
      afterCommitted,
      committedSaving: 0,
      committedReason:
        "Committed capacity did not reduce the cost because the post-routing cost was $0.",
      flags: [],
    };
  }

  return {
    afterCommitted,
    committedSaving,
    committedReason: `Applied Meterline's assumed ${Math.round(COMMITTED_DISCOUNT * 100)}% committed-capacity discount last, saving $${committedSaving}/month.`,
    flags: ["committed-capacity-applied"],
  };
}

function costAfterAllLevers(
  line: WorkloadLine,
  model: ModelEntry,
  catalog: PricingCatalog,
): number {
  const list = listCost(line, model);
  const caching = applyCaching(line, model, list);
  const batch = applyBatch(line, model, caching.afterCaching);
  const routing = applyRouting(
    line,
    model,
    tierFor(model.id, line.taskType),
    batch.afterBatch,
    catalog,
  );
  return applyCommittedCapacity(routing.afterRouting).afterCommitted;
}

function buildTradeOff(
  candidate: ModelCandidate,
  optionFinalCost: number,
  chosenFinalCost: number,
  chosen: boolean,
): string {
  const tierText =
    candidate.tier === null ? "unplaced" : `tier ${candidate.tier}`;

  if (chosen) {
    return `Chosen: ${tierText} at $${candidate.listCost}/month list, $${optionFinalCost}/month after all levers.`;
  }

  const difference = optionFinalCost - chosenFinalCost;
  const comparison =
    difference > 0
      ? `$${difference}/month more`
      : difference < 0
        ? `$${-difference}/month less`
        : "the same cost";

  return `${tierText} at $${candidate.listCost}/month list; after the same levers it costs $${optionFinalCost}/month, ${comparison} than the chosen option.`;
}

function buildLineReason(
  downgradeReason: string,
  baseline: number,
  finalCost: number,
  appliedLevers: string[],
): string {
  const base = downgradeReason.replace(/\.$/, "");
  const saving = baseline - finalCost;

  if (saving <= 0) {
    return `${base}; no lever reduced the cost, so reported savings are $0.`;
  }

  const levers =
    appliedLevers.length > 0 ? appliedLevers.join(", ") : "no levers";
  return `${base}; applied ${levers}, for a final cost of $${finalCost}/month and $${saving}/month saved versus the $${baseline} baseline.`;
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
  let downgradeReason: string;

  if (!currentMeetsRequirement) {
    flags.push("downgrade-current-model-below-requirement");
    downgradeReason = `Kept ${currentModel.name}: it is already below the ${line.qualityRequirement} quality requirement, so no downgrade was applied.`;
  } else {
    const cheapest = eligible[0];
    if (cheapest !== undefined && cheapest.listCost < baseline) {
      chosenModel = cheapest.model;
      chosenProvider = cheapest.provider;
      afterDowngrade = cheapest.listCost;
      flags.push("downgrade-applied");
      downgradeReason = `Downgraded from ${currentModel.name} to ${chosenModel.name} because it is the cheapest eligible model meeting the ${line.qualityRequirement} quality requirement.`;
    } else {
      flags.push("downgrade-no-cheaper-eligible-model");
      downgradeReason = `Kept ${currentModel.name}: no eligible model is cheaper at list price, so no downgrade was applied.`;
    }
  }

  const downgradeSaving = baseline - afterDowngrade;
  const caching = applyCaching(line, chosenModel, afterDowngrade);
  const afterCaching = caching.afterCaching;
  flags.push(...caching.flags);
  const batch = applyBatch(line, chosenModel, afterCaching);
  const afterBatch = batch.afterBatch;
  flags.push(...batch.flags);
  const routing = applyRouting(
    line,
    chosenModel,
    tierFor(chosenModel.id, line.taskType),
    afterBatch,
    catalog,
  );
  const afterRouting = routing.afterRouting;
  flags.push(...routing.flags);
  const committed = applyCommittedCapacity(afterRouting);
  const afterCommitted = committed.afterCommitted;
  flags.push(...committed.flags);
  const finalCost = afterCommitted;
  const totalSaving = baseline - finalCost;

  if (totalSaving <= 0) {
    flags.push("no-savings");
  }

  const appliedLevers: string[] = [];
  if (downgradeSaving > 0) appliedLevers.push("downgrade");
  if (caching.cachingSaving > 0) appliedLevers.push("caching");
  if (batch.batchSaving > 0) appliedLevers.push("batch");
  if (routing.routingSaving > 0) appliedLevers.push("routing");
  if (committed.committedSaving > 0) appliedLevers.push("committed capacity");

  const reason = buildLineReason(
    downgradeReason,
    baseline,
    finalCost,
    appliedLevers,
  );
  const chosenModelId = chosenModel.id as ModelId;

  const topOptions: TopOption[] = eligible
    .slice(0, TOP_OPTIONS_LIMIT)
    .map((candidate) => {
      const chosen =
        candidate.model.id === chosenModelId &&
        candidate.provider === chosenProvider;
      const optionFinalCost = chosen
        ? finalCost
        : costAfterAllLevers(line, candidate.model, catalog);
      return {
        modelId: candidate.model.id,
        provider: candidate.provider,
        tier: candidate.tier,
        listCost: candidate.listCost,
        finalCost: optionFinalCost,
        chosen,
        tradeOff: buildTradeOff(
          candidate,
          optionFinalCost,
          finalCost,
          chosen,
        ),
      };
    });

  return {
    lineId: line.id,
    baseline,
    runningCosts: {
      baseline,
      afterDowngrade,
      afterCaching,
      afterBatch,
      afterRouting,
      afterCommitted,
    },
    savingsByLever: {
      downgrade: downgradeSaving,
      caching: caching.cachingSaving,
      batch: batch.batchSaving,
      routing: routing.routingSaving,
      committedCapacity: committed.committedSaving,
    },
    finalCost,
    chosenModelId,
    chosenProvider,
    flags,
    reason,
    downgradeReason,
    cachingReason: caching.cachingReason,
    batchPricingRule: batch.batchPricingRule,
    batchReason: batch.batchReason,
    routedModelId: routing.routedModelId,
    routedProvider: routing.routedProvider,
    routedShare: routing.routedShare,
    primaryShare: routing.primaryShare,
    routingReason: routing.routingReason,
    committedReason: committed.committedReason,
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
  const afterRouting = lineResults.reduce(
    (sum, line) => sum + line.runningCosts.afterRouting,
    0,
  );
  const afterCommitted = lineResults.reduce(
    (sum, line) => sum + line.runningCosts.afterCommitted,
    0,
  );
  const downgradeSaving = baseline - afterDowngrade;
  const cachingSaving = afterDowngrade - afterCaching;
  const batchSaving = afterCaching - afterBatch;
  const routingSaving = afterBatch - afterRouting;
  const committedSaving = afterRouting - afterCommitted;
  const savingsWithoutCommittedCapacity = baseline - afterRouting;
  const savingsWithCommittedCapacity = baseline - afterCommitted;
  const monthlySavings = savingsWithCommittedCapacity;
  const annualSavings = monthlySavings * 12;
  const totalSavings = monthlySavings;
  const summary =
    monthlySavings > 0
      ? `Optimised monthly cost is $${afterCommitted}, saving $${monthlySavings}/month ($${annualSavings}/year) against the current $${baseline}/month.`
      : `No savings found: the optimised monthly cost equals the current monthly cost of $${baseline}, so reported savings are $0.`;

  return {
    lines: lineResults,
    totals: {
      currentMonthly: baseline,
      optimisedMonthly: afterCommitted,
      monthlySavings,
      annualSavings,
      baseline,
      runningCosts: {
        baseline,
        afterDowngrade,
        afterCaching,
        afterBatch,
        afterRouting,
        afterCommitted,
      },
      savingsByLever: {
        downgrade: downgradeSaving,
        caching: cachingSaving,
        batch: batchSaving,
        routing: routingSaving,
        committedCapacity: committedSaving,
      },
      savingsWithoutCommittedCapacity,
      savingsWithCommittedCapacity,
      totalSavings,
      finalCost: afterCommitted,
      summary,
    },
  };
}
