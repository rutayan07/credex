import type { QualityRequirement, TaskType } from "../../data/tiers";

export const TASK_TYPE_OPTIONS: ReadonlyArray<{ value: TaskType; label: string }> = [
  { value: "chat", label: "Chat" },
  { value: "classification-extraction", label: "Classification / extraction" },
  { value: "summarisation", label: "Summarisation" },
  { value: "code-generation", label: "Code generation" },
  { value: "rag-qa", label: "RAG / Q&A" },
  { value: "agentic-multi-step", label: "Agentic multi-step" },
];

export const QUALITY_REQUIREMENT_OPTIONS: ReadonlyArray<{
  value: QualityRequirement;
  label: string;
}> = [
  { value: "must-stay-frontier", label: "must stay frontier" },
  { value: "good-enough-is-fine", label: "good enough is fine" },
  { value: "cheapest-that-works", label: "cheapest that works" },
];

export function taskTypeLabel(taskType: TaskType): string {
  return (
    TASK_TYPE_OPTIONS.find((option) => option.value === taskType)?.label ??
    taskType
  );
}

export function qualityRequirementLabel(
  requirement: QualityRequirement,
): string {
  return (
    QUALITY_REQUIREMENT_OPTIONS.find(
      (option) => option.value === requirement,
    )?.label ?? requirement
  );
}

export function shareToPercentInput(share: number): string {
  return String(Number((share * 100).toPrecision(12)));
}

export function formatSharePercent(share: number): string {
  return `${shareToPercentInput(share)}%`;
}
