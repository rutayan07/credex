import type { ProviderName } from "../../data/pricing";
import type { QualityRequirement, TaskType } from "../../data/tiers";

export type Provenance = "user" | "inferred";

export interface WorkloadLine {
  id: string;
  provider: ProviderName;
  modelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number; // includes any reasoning/thinking tokens
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixShare: number; // 0-1, shown as percent in the UI
  batchableShare: number; // 0-1, share that can wait up to 24h
  provenance: Record<
    keyof Omit<WorkloadLine, "id" | "provenance">,
    Provenance
  >;
}
