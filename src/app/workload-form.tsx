"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { pricingCatalog, type ProviderName } from "../data/pricing";
import type { QualityRequirement, TaskType } from "../data/tiers";
import { LIMITS, MAX_WORKLOAD_LINES } from "../lib/workload/constants";
import { defaultWorkloadLine } from "../lib/workload/defaults";
import { workloadLineSchema, workloadSchema } from "../lib/workload/schema";
import type { WorkloadLine } from "../lib/workload/types";

const STORAGE_KEY = "meterline.workload.v1";

const TASK_OPTIONS: ReadonlyArray<{ value: TaskType; label: string }> = [
  { value: "chat", label: "Chat" },
  { value: "classification-extraction", label: "Classification / extraction" },
  { value: "summarisation", label: "Summarisation" },
  { value: "code-generation", label: "Code generation" },
  { value: "rag-qa", label: "RAG / Q&A" },
  { value: "agentic-multi-step", label: "Agentic multi-step" },
];

const QUALITY_OPTIONS: ReadonlyArray<{
  value: QualityRequirement;
  label: string;
}> = [
  { value: "must-stay-frontier", label: "must stay frontier" },
  { value: "good-enough-is-fine", label: "good enough is fine" },
  { value: "cheapest-that-works", label: "cheapest that works" },
];

type ValidationField = keyof Omit<WorkloadLine, "id" | "provenance">;
type FieldErrors = Partial<Record<ValidationField, string>>;

const EDITABLE_FIELDS: readonly ValidationField[] = [
  "provider",
  "modelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixShare",
  "batchableShare",
];

interface LineDraft {
  id: string;
  provider: ProviderName;
  modelId: string;
  requestsPerMonth: string;
  avgInputTokens: string;
  avgOutputTokens: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixShare: string;
  batchableShare: string;
  provenance: WorkloadLine["provenance"];
}

interface DraftValidation {
  line: WorkloadLine;
  errors: FieldErrors;
  valid: boolean;
}

const CONTROL_BASE =
  "w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100 dark:focus-visible:outline-blue-300";

const BUTTON_FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

function controlClass(hasError: boolean): string {
  return `${CONTROL_BASE} ${
    hasError
      ? "border-red-600 dark:border-red-400"
      : "border-slate-400 dark:border-slate-600"
  }`;
}

function formatSharePercent(share: number): string {
  return String(Number((share * 100).toPrecision(12)));
}

function lineToDraft(line: WorkloadLine): LineDraft {
  return {
    id: line.id,
    provider: line.provider,
    modelId: line.modelId,
    requestsPerMonth: String(line.requestsPerMonth),
    avgInputTokens: String(line.avgInputTokens),
    avgOutputTokens: String(line.avgOutputTokens),
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    repeatedPrefixShare: formatSharePercent(line.repeatedPrefixShare),
    batchableShare: formatSharePercent(line.batchableShare),
    provenance: { ...line.provenance },
  };
}

function parseNumericInput(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed);
}

function draftToLine(draft: LineDraft): WorkloadLine {
  return {
    id: draft.id,
    provider: draft.provider,
    modelId: draft.modelId,
    requestsPerMonth: parseNumericInput(draft.requestsPerMonth),
    avgInputTokens: parseNumericInput(draft.avgInputTokens),
    avgOutputTokens: parseNumericInput(draft.avgOutputTokens),
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixShare: parseNumericInput(draft.repeatedPrefixShare) / 100,
    batchableShare: parseNumericInput(draft.batchableShare) / 100,
    provenance: draft.provenance,
  };
}

function isValidationField(value: unknown): value is ValidationField {
  return (
    typeof value === "string" &&
    (EDITABLE_FIELDS as readonly string[]).includes(value)
  );
}

function describeFieldError(field: ValidationField): string {
  if (field === "provider") {
    return "Choose a provider from the catalog.";
  }
  if (field === "modelId") {
    return "Choose a model from the selected provider's catalog.";
  }
  if (field === "requestsPerMonth") {
    return `Enter a number from ${LIMITS.requestsPerMonth.min} to ${LIMITS.requestsPerMonth.max}.`;
  }
  if (field === "avgInputTokens" || field === "avgOutputTokens") {
    return `Enter a number from ${LIMITS.tokens.min} to ${LIMITS.tokens.max}.`;
  }
  if (field === "taskType") {
    return "Choose a task type from the list.";
  }
  if (field === "qualityRequirement") {
    return "Choose a quality requirement from the list.";
  }
  if (field === "repeatedPrefixShare" || field === "batchableShare") {
    return `Enter a percentage from ${LIMITS.share.min * 100} to ${LIMITS.share.max * 100}.`;
  }
  return "Enter a valid value.";
}

function validateDraft(draft: LineDraft): DraftValidation {
  const candidate = draftToLine(draft);
  const result = workloadLineSchema.safeParse(candidate);

  if (result.success) {
    return { line: result.data, errors: {}, valid: true };
  }

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isValidationField(field) && errors[field] === undefined) {
      errors[field] = describeFieldError(field);
    }
  }
  return { line: candidate, errors, valid: false };
}

function modelsForProvider(provider: ProviderName) {
  return (
    pricingCatalog.providers.find((entry) => entry.provider === provider)
      ?.models ?? []
  );
}

function nextLineId(existing: LineDraft[]): string {
  const used = new Set(existing.map((line) => line.id));
  let index = existing.length + 1;
  while (used.has(`workload-line-${index}`)) {
    index += 1;
  }
  return `workload-line-${index}`;
}

function hasUniqueIds(lines: WorkloadLine[]): boolean {
  return new Set(lines.map((line) => line.id)).size === lines.length;
}

function applyFieldValue(
  draft: LineDraft,
  field: ValidationField,
  value: string,
): LineDraft {
  const provenance: WorkloadLine["provenance"] = {
    ...draft.provenance,
    [field]: "user",
  };

  switch (field) {
    case "provider":
      return { ...draft, provider: value as ProviderName, provenance };
    case "modelId":
      return { ...draft, modelId: value, provenance };
    case "requestsPerMonth":
      return { ...draft, requestsPerMonth: value, provenance };
    case "avgInputTokens":
      return { ...draft, avgInputTokens: value, provenance };
    case "avgOutputTokens":
      return { ...draft, avgOutputTokens: value, provenance };
    case "taskType":
      return { ...draft, taskType: value as TaskType, provenance };
    case "qualityRequirement":
      return {
        ...draft,
        qualityRequirement: value as QualityRequirement,
        provenance,
      };
    case "repeatedPrefixShare":
      return { ...draft, repeatedPrefixShare: value, provenance };
    case "batchableShare":
      return { ...draft, batchableShare: value, provenance };
  }
}

interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: (describedBy: string | undefined) => ReactNode;
}

function FormField({ id, label, error, hint, children }: FormFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-sm font-medium text-slate-800 dark:text-slate-200"
      >
        {label}
      </label>
      {children(describedBy)}
      {hint ? (
        <p
          id={hintId}
          className="text-xs leading-5 text-slate-600 dark:text-slate-400"
        >
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          className="text-sm font-medium leading-5 text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface WorkloadLineFieldsProps {
  draft: LineDraft;
  index: number;
  errors: FieldErrors;
  canRemove: boolean;
  onFieldChange: (field: ValidationField, value: string) => void;
  onProviderChange: (provider: string) => void;
  onRemove: () => void;
}

function WorkloadLineFields({
  draft,
  index,
  errors,
  canRemove,
  onFieldChange,
  onProviderChange,
  onRemove,
}: WorkloadLineFieldsProps) {
  const prefix = `workload-line-${index}`;
  const fieldId = (field: ValidationField) => `${prefix}-${field}`;
  const providerModels = modelsForProvider(draft.provider);

  return (
    <fieldset className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6">
      <legend className="px-1 text-base font-semibold text-slate-900 dark:text-slate-100">
        Workload line {index + 1}
      </legend>

      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField
          id={fieldId("provider")}
          label="Provider"
          error={errors.provider}
        >
          {(describedBy) => (
            <select
              id={fieldId("provider")}
              value={draft.provider}
              onChange={(event) => onProviderChange(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={errors.provider ? true : undefined}
              className={controlClass(Boolean(errors.provider))}
            >
              {pricingCatalog.providers.map((entry) => (
                <option key={entry.provider} value={entry.provider}>
                  {entry.provider}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("modelId")}
          label="Model"
          error={errors.modelId}
        >
          {(describedBy) => (
            <select
              id={fieldId("modelId")}
              value={draft.modelId}
              onChange={(event) => onFieldChange("modelId", event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={errors.modelId ? true : undefined}
              className={controlClass(Boolean(errors.modelId))}
            >
              {providerModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("requestsPerMonth")}
          label="Requests per month"
          error={errors.requestsPerMonth}
        >
          {(describedBy) => (
            <input
              id={fieldId("requestsPerMonth")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={draft.requestsPerMonth}
              onChange={(event) =>
                onFieldChange("requestsPerMonth", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.requestsPerMonth ? true : undefined}
              className={controlClass(Boolean(errors.requestsPerMonth))}
            />
          )}
        </FormField>

        <FormField
          id={fieldId("avgInputTokens")}
          label="Average input tokens per request"
          error={errors.avgInputTokens}
        >
          {(describedBy) => (
            <input
              id={fieldId("avgInputTokens")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={draft.avgInputTokens}
              onChange={(event) =>
                onFieldChange("avgInputTokens", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.avgInputTokens ? true : undefined}
              className={controlClass(Boolean(errors.avgInputTokens))}
            />
          )}
        </FormField>

        <FormField
          id={fieldId("avgOutputTokens")}
          label="Average output tokens per request (includes reasoning/thinking tokens)"
          error={errors.avgOutputTokens}
        >
          {(describedBy) => (
            <input
              id={fieldId("avgOutputTokens")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={draft.avgOutputTokens}
              onChange={(event) =>
                onFieldChange("avgOutputTokens", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.avgOutputTokens ? true : undefined}
              className={controlClass(Boolean(errors.avgOutputTokens))}
            />
          )}
        </FormField>

        <FormField
          id={fieldId("taskType")}
          label="Task type"
          error={errors.taskType}
        >
          {(describedBy) => (
            <select
              id={fieldId("taskType")}
              value={draft.taskType}
              onChange={(event) => onFieldChange("taskType", event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={errors.taskType ? true : undefined}
              className={controlClass(Boolean(errors.taskType))}
            >
              {TASK_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("qualityRequirement")}
          label="Quality requirement"
          error={errors.qualityRequirement}
        >
          {(describedBy) => (
            <select
              id={fieldId("qualityRequirement")}
              value={draft.qualityRequirement}
              onChange={(event) =>
                onFieldChange("qualityRequirement", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.qualityRequirement ? true : undefined}
              className={controlClass(Boolean(errors.qualityRequirement))}
            >
              {QUALITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("repeatedPrefixShare")}
          label="Repeated-prefix share (%)"
          hint="Percentage of input tokens reused as a repeated prefix. Enter 0 to 100."
          error={errors.repeatedPrefixShare}
        >
          {(describedBy) => (
            <input
              id={fieldId("repeatedPrefixShare")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={draft.repeatedPrefixShare}
              onChange={(event) =>
                onFieldChange("repeatedPrefixShare", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.repeatedPrefixShare ? true : undefined}
              className={controlClass(Boolean(errors.repeatedPrefixShare))}
            />
          )}
        </FormField>

        <FormField
          id={fieldId("batchableShare")}
          label="Share that can wait up to 24h (%)"
          hint="Percentage of requests that can wait up to 24 hours. Enter 0 to 100."
          error={errors.batchableShare}
        >
          {(describedBy) => (
            <input
              id={fieldId("batchableShare")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={draft.batchableShare}
              onChange={(event) =>
                onFieldChange("batchableShare", event.target.value)
              }
              aria-describedby={describedBy}
              aria-invalid={errors.batchableShare ? true : undefined}
              className={controlClass(Boolean(errors.batchableShare))}
            />
          )}
        </FormField>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={`Remove workload line ${index + 1}`}
          title={
            canRemove ? undefined : "At least one workload line is required."
          }
          className={`rounded-lg border border-red-700 px-3 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-400 dark:text-red-300 dark:hover:bg-red-950 ${BUTTON_FOCUS}`}
        >
          Remove line
        </button>
      </div>
    </fieldset>
  );
}

function loadInitialDrafts(): LineDraft[] {
  const defaults = [lineToDraft(defaultWorkloadLine)];
  if (typeof window === "undefined") return defaults;

  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return defaults;
  }
  if (stored === null) return defaults;

  let parsed: unknown = null;
  let parsedOk = false;
  try {
    parsed = JSON.parse(stored);
    parsedOk = true;
  } catch {
    parsedOk = false;
  }

  const result = parsedOk ? workloadSchema.safeParse(parsed) : null;
  if (result?.success && hasUniqueIds(result.data)) {
    return result.data.map(lineToDraft);
  }

  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors; the form still works in memory.
  }
  return defaults;
}

const subscribeToNothing = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    getClientHydrated,
    getServerHydrated,
  );
}

export function WorkloadForm() {
  const hydrated = useIsHydrated();
  return (
    <WorkloadFormEditor
      key={hydrated ? "hydrated" : "defaults"}
      hydrated={hydrated}
    />
  );
}

function WorkloadFormEditor({ hydrated }: { hydrated: boolean }) {
  const [drafts, setDrafts] = useState<LineDraft[]>(() =>
    hydrated ? loadInitialDrafts() : [lineToDraft(defaultWorkloadLine)],
  );
  const [hasUserEdited, setHasUserEdited] = useState(false);

  const validations = drafts.map(validateDraft);
  const allValid = validations.every((validation) => validation.valid);
  const validPayload = allValid
    ? JSON.stringify(validations.map((validation) => validation.line))
    : null;

  useEffect(() => {
    if (!hydrated || !hasUserEdited || validPayload === null) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, validPayload);
    } catch {
      // Ignore storage errors; the form still works in memory.
    }
  }, [hydrated, hasUserEdited, validPayload]);

  function handleFieldChange(
    lineId: string,
    field: ValidationField,
    value: string,
  ) {
    setDrafts((current) =>
      current.map((draft) =>
        draft.id === lineId ? applyFieldValue(draft, field, value) : draft,
      ),
    );
    setHasUserEdited(true);
  }

  function handleProviderChange(lineId: string, providerValue: string) {
    const providerEntry = pricingCatalog.providers.find(
      (entry) => entry.provider === providerValue,
    );
    if (!providerEntry) return;

    const firstModelId = providerEntry.models[0]?.id ?? "";
    setDrafts((current) =>
      current.map((draft) => {
        if (draft.id !== lineId) return draft;
        return {
          ...draft,
          provider: providerEntry.provider,
          modelId: firstModelId,
          provenance: {
            ...draft.provenance,
            provider: "user",
            modelId: "user",
          },
        };
      }),
    );
    setHasUserEdited(true);
  }

  function handleAdd() {
    setDrafts((current) => {
      if (current.length >= MAX_WORKLOAD_LINES) return current;
      const base = lineToDraft(defaultWorkloadLine);
      return [
        ...current,
        {
          ...base,
          id: nextLineId(current),
          provenance: { ...base.provenance },
        },
      ];
    });
    setHasUserEdited(true);
  }

  function handleRemove(lineId: string) {
    setDrafts((current) =>
      current.length <= 1
        ? current
        : current.filter((draft) => draft.id !== lineId),
    );
    setHasUserEdited(true);
  }

  function handleReset() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors; the form still works in memory.
    }
    setHasUserEdited(false);
    setDrafts([lineToDraft(defaultWorkloadLine)]);
  }

  const atMax = drafts.length >= MAX_WORKLOAD_LINES;
  const atMin = drafts.length <= 1;
  const lineCountNote = atMax
    ? "Maximum reached."
    : atMin
      ? "At least one line is required."
      : "Add or remove lines as needed.";

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2
            id="workload-lines-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            Workload lines
          </h2>
          <p
            aria-live="polite"
            className="mt-1 text-sm text-slate-600 dark:text-slate-400"
          >
            {drafts.length} of {MAX_WORKLOAD_LINES} lines. {lineCountNote}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleAdd}
            disabled={atMax}
            className={`rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400 dark:disabled:bg-slate-700 dark:disabled:text-slate-300 ${BUTTON_FOCUS}`}
          >
            Add line
          </button>
          <button
            type="button"
            onClick={handleReset}
            className={`rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 ${BUTTON_FOCUS}`}
          >
            Reset
          </button>
        </div>
      </div>

      <section aria-labelledby="workload-lines-heading" className="space-y-5">
        {drafts.map((draft, index) => (
          <WorkloadLineFields
            key={draft.id}
            draft={draft}
            index={index}
            errors={validations[index]?.errors ?? {}}
            canRemove={!atMin}
            onFieldChange={(field, value) =>
              handleFieldChange(draft.id, field, value)
            }
            onProviderChange={(provider) =>
              handleProviderChange(draft.id, provider)
            }
            onRemove={() => handleRemove(draft.id)}
          />
        ))}
      </section>

      <p className="text-sm text-slate-600 dark:text-slate-400">
        Fields are validated as you type. Workload lines are saved in this
        browser only.
      </p>
    </form>
  );
}
