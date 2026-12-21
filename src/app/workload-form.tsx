"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { pricingCatalog, type ProviderName } from "../data/pricing";
import type { QualityRequirement, TaskType } from "../data/tiers";
import { LIMITS, MAX_WORKLOAD_LINES } from "../lib/workload/constants";
import { defaultWorkloadLine } from "../lib/workload/defaults";
import {
  QUALITY_REQUIREMENT_OPTIONS,
  shareToPercentInput,
  TASK_TYPE_OPTIONS,
} from "../lib/workload/format";
import { workloadLineSchema, workloadSchema } from "../lib/workload/schema";
import type { WorkloadLine } from "../lib/workload/types";

const STORAGE_KEY = "meterline.workload.v1";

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

interface SubmissionErrors {
  summary: string;
  fields: Record<string, string>;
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
    repeatedPrefixShare: shareToPercentInput(line.repeatedPrefixShare),
    batchableShare: shareToPercentInput(line.batchableShare),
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
  inferred?: boolean;
  children: (describedBy: string | undefined) => ReactNode;
}

function FormField({
  id,
  label,
  error,
  hint,
  inferred = false,
  children,
}: FormFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const inferredId = `${id}-inferred`;
  const describedBy =
    [
      inferred ? inferredId : null,
      hint ? hintId : null,
      error ? errorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className="text-sm font-medium text-slate-800 dark:text-slate-200"
        >
          {label}
        </label>
        {inferred ? (
          <span
            id={inferredId}
            className="rounded-full border border-amber-600 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950 dark:border-amber-400 dark:bg-amber-900/70 dark:text-amber-50"
          >
            inferred
          </span>
        ) : null}
      </div>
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
          inferred={draft.provenance.provider === "inferred"}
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
          inferred={draft.provenance.modelId === "inferred"}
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
          inferred={draft.provenance.requestsPerMonth === "inferred"}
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
          inferred={draft.provenance.avgInputTokens === "inferred"}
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
          inferred={draft.provenance.avgOutputTokens === "inferred"}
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
          inferred={draft.provenance.taskType === "inferred"}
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
              {TASK_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("qualityRequirement")}
          inferred={draft.provenance.qualityRequirement === "inferred"}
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
              {QUALITY_REQUIREMENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={fieldId("repeatedPrefixShare")}
          inferred={draft.provenance.repeatedPrefixShare === "inferred"}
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
          inferred={draft.provenance.batchableShare === "inferred"}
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

interface WorkloadFormProps {
  onReview: (lines: WorkloadLine[]) => void;
  /** Lines extracted by the AI intake. They replace the stored draft on mount. */
  initialLines?: WorkloadLine[];
  /** Changes when the parent wants a fresh draft, which remounts the editor. */
  draftKey?: number;
}

export function WorkloadForm({
  onReview,
  initialLines,
  draftKey = 0,
}: WorkloadFormProps) {
  const hydrated = useIsHydrated();
  return (
    <WorkloadFormEditor
      key={`${hydrated ? "hydrated" : "defaults"}-${draftKey}`}
      hydrated={hydrated}
      initialLines={initialLines}
      onReview={onReview}
    />
  );
}

function WorkloadFormEditor({
  hydrated,
  initialLines,
  onReview,
}: {
  hydrated: boolean;
  initialLines?: WorkloadLine[];
  onReview: (lines: WorkloadLine[]) => void;
}) {
  const hasInitialLines = Boolean(initialLines && initialLines.length > 0);
  const [drafts, setDrafts] = useState<LineDraft[]>(() => {
    if (initialLines && initialLines.length > 0) {
      return initialLines.map(lineToDraft);
    }
    return hydrated ? loadInitialDrafts() : [lineToDraft(defaultWorkloadLine)];
  });
  const [hasUserEdited, setHasUserEdited] = useState(hasInitialLines);
  const [submission, setSubmission] = useState<SubmissionErrors | null>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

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
    setSubmission(null);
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

    setSubmission(null);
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
    setSubmission(null);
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
    setSubmission(null);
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
    setSubmission(null);
    setHasUserEdited(false);
    setDrafts([lineToDraft(defaultWorkloadLine)]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = workloadSchema.safeParse(
      validations.map((validation) => validation.line),
    );

    if (result.success) {
      setSubmission(null);
      onReview(result.data);
      return;
    }

    const fields: Record<string, string> = {};
    let firstInvalidField: { lineIndex: number; field: ValidationField } | null =
      null;

    for (const issue of result.error.issues) {
      const [lineIndex, field] = issue.path;
      if (typeof lineIndex === "number" && isValidationField(field)) {
        const key = `${lineIndex}:${field}`;
        if (fields[key] === undefined) {
          fields[key] = describeFieldError(field);
          if (firstInvalidField === null) {
            firstInvalidField = { lineIndex, field };
          }
        }
      }
    }

    const issueCount = result.error.issues.length;
    setSubmission({
      summary: `We could not review this workload: ${issueCount} ${
        issueCount === 1 ? "field needs" : "fields need"
      } attention. Fix the highlighted ${
        issueCount === 1 ? "field" : "fields"
      } and try again.`,
      fields,
    });

    if (firstInvalidField !== null) {
      window.requestAnimationFrame(() => {
        document
          .getElementById(
            `workload-line-${firstInvalidField.lineIndex}-${firstInvalidField.field}`,
          )
          ?.focus();
      });
    } else {
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
    }
  }

  function errorsForLine(index: number, liveErrors: FieldErrors): FieldErrors {
    if (submission === null) return liveErrors;

    const merged: FieldErrors = { ...liveErrors };
    for (const field of EDITABLE_FIELDS) {
      const submitted = submission.fields[`${index}:${field}`];
      if (submitted !== undefined && merged[field] === undefined) {
        merged[field] = submitted;
      }
    }
    return merged;
  }

  const atMax = drafts.length >= MAX_WORKLOAD_LINES;
  const atMin = drafts.length <= 1;
  const lineCountNote = atMax
    ? "Maximum reached."
    : atMin
      ? "At least one line is required."
      : "Add or remove lines as needed.";

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
      {submission ? (
        <div
          ref={errorSummaryRef}
          role="alert"
          tabIndex={-1}
          className="rounded-2xl border border-red-700 bg-red-50 p-4 text-sm font-semibold text-red-900 dark:border-red-400 dark:bg-red-950/50 dark:text-red-100"
        >
          {submission.summary}
        </div>
      ) : null}

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2
            id="workload-lines-heading"
            tabIndex={-1}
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
            errors={errorsForLine(index, validations[index]?.errors ?? {})}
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

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <p className="max-w-xl text-sm text-slate-700 dark:text-slate-300">
          Fields are validated as you type and workload lines are saved in this
          browser only. No costs are calculated until you confirm on the review
          step.
        </p>
        <button
          type="submit"
          className={`shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400 ${BUTTON_FOCUS}`}
        >
          Review and calculate
        </button>
      </div>
    </form>
  );
}
