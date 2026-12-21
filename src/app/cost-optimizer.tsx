"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { pricingCatalog } from "../data/pricing";
import { BASELINE_ASSUMPTION_NOTE, calculate } from "../lib/engine";
import type { EngineResult } from "../lib/engine/types";
import {
  formatSharePercent,
  qualityRequirementLabel,
  taskTypeLabel,
} from "../lib/workload/format";
import type { WorkloadLine } from "../lib/workload/types";
import { WorkloadForm } from "./workload-form";

type FlowStep = "editing" | "reviewing" | "results";

type FlowState =
  | { step: "editing" }
  | { step: "reviewing"; lines: WorkloadLine[] }
  | { step: "results"; lines: WorkloadLine[]; result: EngineResult };

const modelNamesById = new Map<string, string>();
for (const provider of pricingCatalog.providers) {
  for (const model of provider.models) {
    modelNamesById.set(model.id, model.name);
  }
}

function modelName(modelId: string): string {
  return modelNamesById.get(modelId) ?? modelId;
}

const BUTTON_FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

const PRIMARY_BUTTON = `shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400 ${BUTTON_FOCUS}`;

const SECONDARY_BUTTON = `shrink-0 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 ${BUTTON_FOCUS}`;

interface ReviewStepProps {
  lines: WorkloadLine[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  onConfirm: () => void;
  onBack: () => void;
}

function ReviewStep({ lines, headingRef, onConfirm, onBack }: ReviewStepProps) {
  return (
    <section
      aria-labelledby="review-heading"
      className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6"
    >
      <h2
        id="review-heading"
        ref={headingRef}
        tabIndex={-1}
        className="text-xl font-semibold text-slate-900 dark:text-slate-100"
      >
        Review your workload
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-slate-300">
        Check every line below. No cost has been calculated yet; choose
        &ldquo;Confirm and calculate&rdquo; to run the calculation, or go back
        to edit.
      </p>

      <ol className="mt-5 space-y-4">
        {lines.map((line, index) => (
          <li
            key={line.id}
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Workload line {index + 1}
            </h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Model
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {modelName(line.modelId)}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Provider
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {line.provider}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Requests per month
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {line.requestsPerMonth}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Average input tokens per request
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {line.avgInputTokens}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Average output tokens per request (includes reasoning/thinking
                tokens)
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {line.avgOutputTokens}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Task type
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {taskTypeLabel(line.taskType)}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Quality requirement
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {qualityRequirementLabel(line.qualityRequirement)}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Repeated-prefix share
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {formatSharePercent(line.repeatedPrefixShare)}
              </dd>

              <dt className="font-medium text-slate-700 dark:text-slate-300">
                Share that can wait up to 24h
              </dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {formatSharePercent(line.batchableShare)}
              </dd>
            </dl>
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onConfirm} className={PRIMARY_BUTTON}>
          Confirm and calculate
        </button>
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
          Back to edit
        </button>
      </div>
    </section>
  );
}

interface ResultsStepProps {
  result: EngineResult;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onEdit: () => void;
}

function ResultsStep({ result, headingRef, onEdit }: ResultsStepProps) {
  return (
    <section
      aria-labelledby="results-heading"
      className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6"
    >
      <h2
        id="results-heading"
        ref={headingRef}
        tabIndex={-1}
        className="text-xl font-semibold text-slate-900 dark:text-slate-100"
      >
        Results
      </h2>
      <p className="mt-3 text-base text-slate-800 dark:text-slate-200">
        {result.totals.summary}
      </p>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
        Editing the workload returns to the form and clears this result.
      </p>
      <div className="mt-6">
        <button type="button" onClick={onEdit} className={SECONDARY_BUTTON}>
          Edit workload
        </button>
      </div>
    </section>
  );
}

export function CostOptimizer() {
  const [flow, setFlow] = useState<FlowState>({ step: "editing" });
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef<FlowStep>(flow.step);

  useEffect(() => {
    if (previousStep.current === flow.step) return;
    previousStep.current = flow.step;

    if (flow.step === "reviewing") {
      reviewHeadingRef.current?.focus();
    } else if (flow.step === "results") {
      resultsHeadingRef.current?.focus();
    } else {
      document.getElementById("workload-lines-heading")?.focus();
    }
  }, [flow.step]);

  function handleReview(lines: WorkloadLine[]) {
    setFlow((current) =>
      current.step === "editing" ? { step: "reviewing", lines } : current,
    );
  }

  function handleBackToEdit() {
    setFlow((current) =>
      current.step === "reviewing" ? { step: "editing" } : current,
    );
  }

  function handleConfirm() {
    if (flow.step !== "reviewing") return;
    const result = calculate(flow.lines, pricingCatalog);
    setFlow({ step: "results", lines: flow.lines, result });
  }

  function handleEditFromResults() {
    setFlow((current) =>
      current.step === "results" ? { step: "editing" } : current,
    );
  }

  return (
    <div className="space-y-6">
      <aside
        aria-label="Calculation assumption"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <p>
          <strong>Assumption:</strong> {BASELINE_ASSUMPTION_NOTE}
        </p>
      </aside>

      <div hidden={flow.step !== "editing"}>
        <WorkloadForm onReview={handleReview} />
      </div>

      {flow.step === "reviewing" ? (
        <ReviewStep
          lines={flow.lines}
          headingRef={reviewHeadingRef}
          onConfirm={handleConfirm}
          onBack={handleBackToEdit}
        />
      ) : null}

      {flow.step === "results" ? (
        <ResultsStep
          result={flow.result}
          headingRef={resultsHeadingRef}
          onEdit={handleEditFromResults}
        />
      ) : null}
    </div>
  );
}
