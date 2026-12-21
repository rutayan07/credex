import { z } from "zod";
import {
  modelIdsFromCatalog,
  providerNamesFromCatalog,
  workloadSchema,
  type ParseError,
} from "../workload/schema";
import { LIMITS } from "../workload/constants";
import { defaultWorkloadLine } from "../workload/defaults";
import type { Provenance, WorkloadLine } from "../workload/types";
import { INTAKE_MAX_QUESTIONS } from "./intake-prompt";

const provenanceValue = z.enum(["user", "inferred"]);

const provenanceSchema = z.object({
  provider: provenanceValue,
  modelId: provenanceValue,
  requests: provenanceValue,
  avgInputTokens: provenanceValue,
  avgOutputTokens: provenanceValue,
  taskType: provenanceValue,
  qualityRequirement: provenanceValue,
  repeatedPrefixShare: provenanceValue,
  batchableShare: provenanceValue,
});

const taskTypeSchema = z.enum([
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic-multi-step",
]);

const qualityRequirementSchema = z.enum([
  "must-stay-frontier",
  "good-enough-is-fine",
  "cheapest-that-works",
]);

const countSchema = z.number().finite().min(1).nullable();

const tokenSchema = z
  .number()
  .int()
  .min(LIMITS.tokens.min)
  .max(LIMITS.tokens.max)
  .nullable();

const shareSchema = z
  .number()
  .finite()
  .min(LIMITS.share.min)
  .max(LIMITS.share.max)
  .nullable();

export const intakeLineSchema = z.object({
  label: z.string().max(60),
  provider: z.enum(
    providerNamesFromCatalog as readonly [string, ...string[]],
  ),
  modelId: z.enum(modelIdsFromCatalog as readonly [string, ...string[]]),
  requests: z.object({
    count: countSchema,
    period: z.enum(["month", "week", "day", "year"]).nullable(),
  }),
  avgInputTokens: tokenSchema,
  avgOutputTokens: tokenSchema,
  taskType: taskTypeSchema,
  qualityRequirement: qualityRequirementSchema,
  repeatedPrefixShare: shareSchema,
  batchableShare: shareSchema,
  provenance: provenanceSchema,
  note: z.string().max(200),
});

export const intakeResponseSchema = z.object({
  lines: z.array(intakeLineSchema).max(LIMITS.maxLines),
  questions: z.array(z.string().max(160)).max(INTAKE_MAX_QUESTIONS),
});

export type IntakeLine = z.infer<typeof intakeLineSchema>;
export type IntakeResponse = z.infer<typeof intakeResponseSchema>;

export type IntakeValidation =
  | { ok: true; lines: WorkloadLine[]; assumptions: string[] }
  | { ok: false; errors: ParseError[] };

const PERIOD_FACTOR = {
  month: 1,
  week: 4.33,
  day: 30,
  year: 1 / 12,
} as const;

function toParseErrors(error: z.ZodError): ParseError[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)",
    message: issue.message,
  }));
}

function monthlyRequests(line: IntakeLine): number {
  if (line.requests.count === null) return defaultWorkloadLine.requestsPerMonth;
  const period = line.requests.period ?? "month";
  return Math.round(line.requests.count * PERIOD_FACTOR[period]);
}

/** A null number takes the form default and is always marked inferred. */
function pick<T>(
  value: T | null,
  fallback: T,
  claimed: Provenance,
): { value: T; provenance: Provenance } {
  if (value === null) return { value: fallback, provenance: "inferred" };
  return { value, provenance: claimed };
}

/**
 * Pure: no env, no network, no clock. Maps a validated model reply onto the
 * same WorkloadLine the manual form produces, then runs it through
 * workloadSchema, which is the final gate (ranges, enum membership and the
 * provider/model pairing rule the model cannot be trusted with).
 */
export function toWorkloadLines(input: unknown): IntakeValidation {
  const parsed = intakeResponseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: toParseErrors(parsed.error) };
  }

  const response = parsed.data;
  const lines: WorkloadLine[] = [];

  for (const [index, line] of response.lines.entries()) {
    const requests = pick(
      line.requests.count === null ? null : monthlyRequests(line),
      defaultWorkloadLine.requestsPerMonth,
      line.provenance.requests,
    );
    const inputTokens = pick(
      line.avgInputTokens,
      defaultWorkloadLine.avgInputTokens,
      line.provenance.avgInputTokens,
    );
    const outputTokens = pick(
      line.avgOutputTokens,
      defaultWorkloadLine.avgOutputTokens,
      line.provenance.avgOutputTokens,
    );
    const prefixShare = pick(
      line.repeatedPrefixShare,
      defaultWorkloadLine.repeatedPrefixShare,
      line.provenance.repeatedPrefixShare,
    );
    const batchShare = pick(
      line.batchableShare,
      defaultWorkloadLine.batchableShare,
      line.provenance.batchableShare,
    );

    lines.push({
      id: `workload-line-${index + 1}`,
      provider: line.provider as WorkloadLine["provider"],
      modelId: line.modelId,
      requestsPerMonth: requests.value,
      avgInputTokens: inputTokens.value,
      avgOutputTokens: outputTokens.value,
      taskType: line.taskType,
      qualityRequirement: line.qualityRequirement,
      repeatedPrefixShare: prefixShare.value,
      batchableShare: batchShare.value,
      provenance: {
        provider: line.provenance.provider,
        modelId: line.provenance.modelId,
        requestsPerMonth: requests.provenance,
        avgInputTokens: inputTokens.provenance,
        avgOutputTokens: outputTokens.provenance,
        taskType: line.provenance.taskType,
        qualityRequirement: line.provenance.qualityRequirement,
        repeatedPrefixShare: prefixShare.provenance,
        batchableShare: batchShare.provenance,
      },
    });
  }

  // An empty lines array is a valid answer (rule 11): nothing is prefilled.
  if (lines.length === 0) {
    return { ok: true, lines: [], assumptions: buildAssumptions(response) };
  }

  const gate = workloadSchema.safeParse(lines);
  if (!gate.success) {
    return { ok: false, errors: toParseErrors(gate.error) };
  }

  return {
    ok: true,
    lines: gate.data as WorkloadLine[],
    assumptions: buildAssumptions(response),
  };
}

function buildAssumptions(response: IntakeResponse): string[] {
  const notes = response.lines
    .map((line) => line.note.trim())
    .filter((note) => note.length > 0);
  const questions = response.questions
    .map((question) => question.trim())
    .filter((question) => question.length > 0)
    .map((question) => `Open question: ${question}`);
  return [...notes, ...questions];
}
