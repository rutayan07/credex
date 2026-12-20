import { z } from "zod";
import {
  pricingCatalog,
  type ModelId,
  type ProviderName,
} from "../../data/pricing";
import type {
  QualityRequirement,
  TaskType,
} from "../../data/tiers";
import { LIMITS, MAX_WORKLOAD_LINES } from "./constants";
import type { Provenance, WorkloadLine } from "./types";

export const providerNamesFromCatalog: readonly ProviderName[] =
  pricingCatalog.providers.map((entry) => entry.provider);

export const modelIdsFromCatalog: readonly ModelId[] =
  pricingCatalog.providers.flatMap((entry) =>
    entry.models.map((model) => model.id),
  );

const TASK_TYPES = [
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic-multi-step",
] as const satisfies readonly TaskType[];

const QUALITY_REQUIREMENTS = [
  "must-stay-frontier",
  "good-enough-is-fine",
  "cheapest-that-works",
] as const satisfies readonly QualityRequirement[];

const PROVENANCE_VALUES = [
  "user",
  "inferred",
] as const satisfies readonly Provenance[];

const modelProviderById = new Map<string, ProviderName>();
for (const provider of pricingCatalog.providers) {
  for (const model of provider.models) {
    modelProviderById.set(model.id, provider.provider);
  }
}

const provenanceSchema = z.object({
  provider: z.enum(PROVENANCE_VALUES),
  modelId: z.enum(PROVENANCE_VALUES),
  requestsPerMonth: z.enum(PROVENANCE_VALUES),
  avgInputTokens: z.enum(PROVENANCE_VALUES),
  avgOutputTokens: z.enum(PROVENANCE_VALUES),
  taskType: z.enum(PROVENANCE_VALUES),
  qualityRequirement: z.enum(PROVENANCE_VALUES),
  repeatedPrefixShare: z.enum(PROVENANCE_VALUES),
  batchableShare: z.enum(PROVENANCE_VALUES),
});

export const workloadLineSchema = z
  .object({
    id: z.string(),
    provider: z.enum(
      providerNamesFromCatalog as readonly [ProviderName, ...ProviderName[]],
    ),
    modelId: z.enum(
      modelIdsFromCatalog as readonly [ModelId, ...ModelId[]],
    ),
    requestsPerMonth: z
      .number()
      .finite()
      .min(LIMITS.requestsPerMonth.min)
      .max(LIMITS.requestsPerMonth.max),
    avgInputTokens: z
      .number()
      .finite()
      .min(LIMITS.tokens.min)
      .max(LIMITS.tokens.max),
    avgOutputTokens: z
      .number()
      .finite()
      .min(LIMITS.tokens.min)
      .max(LIMITS.tokens.max),
    taskType: z.enum(TASK_TYPES),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
    repeatedPrefixShare: z
      .number()
      .finite()
      .min(LIMITS.share.min)
      .max(LIMITS.share.max),
    batchableShare: z
      .number()
      .finite()
      .min(LIMITS.share.min)
      .max(LIMITS.share.max),
    provenance: provenanceSchema,
  })
  .refine(
    (line) => modelProviderById.get(line.modelId) === line.provider,
    {
      message: "modelId must belong to the selected provider",
      path: ["modelId"],
    },
  );

export const workloadSchema = z
  .array(workloadLineSchema)
  .min(1)
  .max(MAX_WORKLOAD_LINES);

export type WorkloadLineInput = z.infer<typeof workloadLineSchema>;
export type WorkloadInput = z.infer<typeof workloadSchema>;
export type ParsedWorkloadLine = WorkloadLineInput;
export type ParsedWorkload = WorkloadInput;

export interface ParseError {
  path: string;
  message: string;
}

export type ParseResult<T> =
  | { success: true; ok: true; data: T; errors: [] }
  | { success: false; ok: false; errors: ParseError[] };

function toParseErrors(error: z.ZodError): ParseError[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)",
    message: issue.message,
  }));
}

function parseWithSchema<T>(schema: z.ZodType<T>, value: unknown): ParseResult<T> {
  const result = schema.safeParse(value);
  if (result.success) {
    return { success: true, ok: true, data: result.data, errors: [] };
  }
  return { success: false, ok: false, errors: toParseErrors(result.error) };
}

function isZodSchema(value: unknown): value is z.ZodType<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "safeParse" in value &&
    typeof value.safeParse === "function"
  );
}

export function parseResult<T>(
  schema: z.ZodType<T>,
  value: unknown,
): ParseResult<T>;
export function parseResult(
  value: unknown,
): ParseResult<WorkloadLineInput | WorkloadInput>;
export function parseResult<T>(
  schemaOrValue: z.ZodType<T> | unknown,
  value?: unknown,
): ParseResult<T> | ParseResult<WorkloadLineInput | WorkloadInput> {
  if (isZodSchema(schemaOrValue)) {
    return parseWithSchema(schemaOrValue as z.ZodType<T>, value);
  }
  const schema = Array.isArray(schemaOrValue)
    ? workloadSchema
    : workloadLineSchema;
  return parseWithSchema(
    schema as z.ZodType<WorkloadLineInput | WorkloadInput>,
    schemaOrValue,
  );
}

// Keep the schema output assignable to the shared interface.
const _workloadLineTypeCheck: WorkloadLineInput extends WorkloadLine
  ? true
  : never = true;
void _workloadLineTypeCheck;
