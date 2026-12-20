import type { WorkloadLine } from "./types";

export const defaultWorkloadLine: WorkloadLine = {
  id: "workload-line-1",
  provider: "OpenAI",
  modelId: "openai-gpt-6-2-sol",
  requestsPerMonth: 20_000,
  avgInputTokens: 1_000,
  avgOutputTokens: 400,
  taskType: "chat",
  qualityRequirement: "good-enough-is-fine",
  repeatedPrefixShare: 0.2,
  batchableShare: 0.1,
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
};
