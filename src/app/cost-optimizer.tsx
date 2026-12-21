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
import { modelDisplayName } from "../lib/display";
import type { WorkloadLine } from "../lib/workload/types";
import { IntakeBox } from "./intake-box";
import { ResultsView } from "./results-view";
import { WorkloadForm } from "./workload-form";

type FlowStep = "editing" | "reviewing" | "results";

type FlowState =
  | { step: "editing" }
  | { step: "reviewing"; lines: WorkloadLine[]; assumptions: string[] }
  | { step: "results"; lines: WorkloadLine[]; result: EngineResult };

interface Extraction {
  lines: WorkloadLine[];
  assumptions: string[];
}

const BUTTON_FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

const PRIMARY_BUTTON = `shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400 ${BUTTON_FOCUS}`;

const SECONDARY_BUTTON = `shrink-0 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 ${BUTTON_FOCUS}`;

interface ReviewStepProps {
  lines: WorkloadLine[];
  assumptions: string[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  onConfirm: () => void;
  onBack: () => void;
}

function ReviewStep({
  lines,
  assumptions,
  headingRef,
  onConfirm,
  onBack,
}: ReviewStepProps) {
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

      {assumptions.length > 0 ? (
        <section
          aria-labelledby="assumptions-heading"
          className="mt-5 rounded-xl border border-blue-300 bg-blue-50 p-4 dark:border-blue-700 dark:bg-blue-950/40"
        >
          <h3
            id="assumptions-heading"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            What the AI guessed
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-200">
            {assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </section>
      ) : null}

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
                {modelDisplayName(line.modelId)}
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

function countInferred(lines: WorkloadLine[]): number {
  return lines.reduce(
    (total, line) =>
      total +
      Object.values(line.provenance).filter((value) => value === "inferred")
        .length,
    0,
  );
}

interface CostOptimizerProps {
  intakeEnabled: boolean;
}

export function CostOptimizer({ intakeEnabled }: CostOptimizerProps) {
  const [flow, setFlow] = useState<FlowState>({ step: "editing" });
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [formKey, setFormKey] = useState(0);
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

  function handleExtracted(lines: WorkloadLine[], assumptions: string[]) {
    setExtraction({ lines, assumptions });
    setFormKey((current) => current + 1);
  }

  function handleStartBlank() {
    setExtraction(null);
    setFormKey((current) => current + 1);
  }

  function handleReview(lines: WorkloadLine[]) {
    const assumptions = extraction?.assumptions ?? [];
    setFlow((current) =>
      current.step === "editing"
        ? { step: "reviewing", lines, assumptions }
        : current,
    );
    // Cleared here so Back to edit never re-injects the AI values.
    setExtraction(null);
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

      <div hidden={flow.step !== "editing"} className="space-y-6">
        <IntakeBox enabled={intakeEnabled} onExtracted={handleExtracted} />

        {extraction !== null ? (
          <aside
            aria-label="Values filled from your description"
            className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm text-blue-950 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100"
          >
            <p>
              Filled from your description.{" "}
              {countInferred(extraction.lines)} values were inferred; check them
              before calculating.
            </p>
            <button
              type="button"
              onClick={handleStartBlank}
              className={`mt-2 rounded-lg border border-blue-400 bg-white px-3 py-1.5 text-sm font-semibold text-blue-900 transition-colors hover:bg-blue-100 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-100 dark:hover:bg-slate-800 ${BUTTON_FOCUS}`}
            >
              Start blank
            </button>
          </aside>
        ) : null}

        <WorkloadForm
          onReview={handleReview}
          initialLines={extraction?.lines}
          draftKey={formKey}
        />
      </div>

      {flow.step === "reviewing" ? (
        <ReviewStep
          lines={flow.lines}
          assumptions={flow.assumptions}
          headingRef={reviewHeadingRef}
          onConfirm={handleConfirm}
          onBack={handleBackToEdit}
        />
      ) : null}

      {flow.step === "results" ? (
        <ResultsView
          result={flow.result}
          headingRef={resultsHeadingRef}
          onEdit={handleEditFromResults}
        />
      ) : null}
    </div>
  );
}
