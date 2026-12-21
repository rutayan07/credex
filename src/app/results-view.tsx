import type { RefObject } from "react";
import {
  formatCurrency,
  formatEngineMoneyText,
  formatPercent,
  formatTier,
  modelDisplayName,
  sumLeverSavings,
} from "../lib/display";
import type {
  EngineResult,
  LineFlag,
  LineResult,
  TopOption,
} from "../lib/engine/types";

const SECTION_CARD =
  "rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6";
const TABLE_WRAP =
  "mt-4 overflow-x-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-700 dark:focus-visible:outline-blue-300";
const TABLE = "min-w-full border-collapse text-left text-sm";
const HEAD_CELL =
  "border-b border-slate-300 bg-slate-100 px-3 py-2 text-left align-bottom font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const HEAD_CELL_NUMERIC =
  "border-b border-slate-300 bg-slate-100 px-3 py-2 text-right align-bottom font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const ROW_HEADER =
  "border-b border-slate-200 px-3 py-2 text-left align-top font-medium text-slate-900 dark:border-slate-700 dark:text-slate-100";
const CELL =
  "border-b border-slate-200 px-3 py-2 align-top text-slate-800 dark:border-slate-700 dark:text-slate-200";
const CELL_NUMERIC =
  "border-b border-slate-200 px-3 py-2 text-right align-top whitespace-nowrap tabular-nums text-slate-800 dark:border-slate-700 dark:text-slate-200";
const BUTTON_FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const SECONDARY_BUTTON = `shrink-0 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 ${BUTTON_FOCUS}`;

const FLAG_LABELS: Record<LineFlag, string> = {
  "baseline-assumes-no-caching-or-batching":
    "The baseline assumes you are not already caching or batching requests.",
  "downgrade-applied": "The downgrade lever moved the line to a cheaper model.",
  "downgrade-no-cheaper-eligible-model":
    "No eligible model was cheaper at list price, so downgrade was skipped.",
  "downgrade-current-model-below-requirement":
    "The current model is already below the stated quality requirement and was kept.",
  "caching-applied": "Prompt caching was applied.",
  "caching-not-supported": "The chosen model does not offer prompt caching.",
  "caching-prefix-too-short":
    "The repeated prefix was missing or below the model's cacheable minimum.",
  "caching-saving-clamped":
    "Caching would have raised the cost, so the saving was clamped to zero.",
  "batch-applied": "Batch pricing was applied to the batchable share.",
  "batch-not-offered":
    "The chosen model has no recorded batch input and output prices.",
  "batch-no-batchable-share": "No share of requests was marked batchable.",
  "batch-not-cheaper":
    "Batch pricing was not cheaper than the cached price, so it was not stacked.",
  "batch-saving-clamped":
    "Batch pricing would have raised the cost, so the saving was clamped to zero.",
  "routing-applied": "A share of requests was routed to a cheaper tier-3 model.",
  "routing-share-zero": "The routing share for this task type is zero.",
  "routing-tier3-not-allowed":
    "Routing was skipped because the line must stay frontier.",
  "routing-no-tier3-model":
    "No tier-3 model is placed as suitable for this task type.",
  "routing-already-tier3": "The chosen model is already tier 3.",
  "routing-not-cheaper":
    "Routing would not have been cheaper, so it was skipped.",
  "committed-capacity-applied":
    "The committed-capacity discount was applied last.",
  "no-savings": "No lever reduced the cost of this line.",
};

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40">
      <dt className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {value}
      </dd>
    </div>
  );
}

function lineSavingText(line: LineResult): string {
  return line.flags.includes("no-savings")
    ? "No savings on this line"
    : formatCurrency(sumLeverSavings(line.savingsByLever));
}

interface OptionTableProps {
  lineIndex: number;
  options: TopOption[];
}

function OptionTable({ lineIndex, options }: OptionTableProps) {
  return (
    <div
      className={TABLE_WRAP}
      role="region"
      aria-label={`Top eligible options for workload line ${lineIndex + 1}`}
      tabIndex={0}
    >
      <table className={`${TABLE} min-w-[960px]`}>
        <caption className="sr-only">
          Top eligible options for workload line {lineIndex + 1}, with monthly
          list price, final cost and trade-off.
        </caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              Option
            </th>
            <th scope="col" className={HEAD_CELL}>
              Recommendation
            </th>
            <th scope="col" className={HEAD_CELL}>
              Provider
            </th>
            <th scope="col" className={HEAD_CELL}>
              Tier
            </th>
            <th scope="col" className={HEAD_CELL_NUMERIC}>
              List price (USD/month)
            </th>
            <th scope="col" className={HEAD_CELL_NUMERIC}>
              Final cost (USD/month)
            </th>
            <th scope="col" className={HEAD_CELL}>
              Trade-off
            </th>
          </tr>
        </thead>
        <tbody>
          {options.map((option) => (
            <tr key={`${option.provider}:${option.modelId}`}>
              <th scope="row" className={ROW_HEADER}>
                {modelDisplayName(option.modelId)}
              </th>
              <td className={CELL}>
                {option.chosen ? <strong>Recommendation</strong> : "Alternative"}
              </td>
              <td className={CELL}>{option.provider}</td>
              <td className={CELL}>{formatTier(option.tier)}</td>
              <td className={CELL_NUMERIC}>
                {formatCurrency(option.listCost)}
              </td>
              <td className={CELL_NUMERIC}>
                {formatCurrency(option.finalCost)}
              </td>
              <td className={CELL}>{formatEngineMoneyText(option.tradeOff)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface ResultsViewProps {
  result: EngineResult;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  onEdit: () => void;
}

export function ResultsView({ result, headingRef, onEdit }: ResultsViewProps) {
  const { totals, lines } = result;

  return (
    <section aria-labelledby="results-heading" className="space-y-6">
      <div className={SECTION_CARD}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2
              id="results-heading"
              ref={headingRef}
              tabIndex={-1}
              className="text-xl font-semibold text-slate-900 dark:text-slate-100"
            >
              Results
            </h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-slate-300">
              Calculated from the confirmed workload. Costs are in US dollars
              per month unless marked as annual.
            </p>
          </div>
          <button
            type="button"
            onClick={onEdit}
            className={SECONDARY_BUTTON}
          >
            Edit workload
          </button>
        </div>
      </div>

      <section aria-labelledby="headline-heading" className={SECTION_CARD}>
        <h3
          id="headline-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Headline numbers
        </h3>
        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Metric
            label="Current monthly cost"
            value={formatCurrency(totals.currentMonthly)}
          />
          <Metric
            label="Optimised monthly cost"
            value={formatCurrency(totals.optimisedMonthly)}
          />
          <Metric
            label="Monthly savings"
            value={formatCurrency(totals.monthlySavings)}
          />
          <Metric
            label="Annual savings"
            value={formatCurrency(totals.annualSavings)}
          />
          <Metric
            label="Savings without committed capacity"
            value={formatCurrency(totals.savingsWithoutCommittedCapacity)}
          />
          <Metric
            label="Savings with committed capacity"
            value={formatCurrency(totals.savingsWithCommittedCapacity)}
          />
        </dl>
      </section>

      <section aria-labelledby="lever-totals-heading" className={SECTION_CARD}>
        <h3
          id="lever-totals-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Savings by lever across all lines
        </h3>
        <p className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-slate-300">
          Total monthly savings for each lever across every line in this
          workload.
        </p>
        <div className={TABLE_WRAP}>
          <table className={TABLE}>
            <caption className="sr-only">
              Total monthly savings by lever across all workload lines, in US
              dollars.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL}>
                  Lever
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Savings across all lines (USD/month)
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  Downgrade
                </th>
                <td className={CELL_NUMERIC}>
                  {formatCurrency(totals.savingsByLever.downgrade)}
                </td>
              </tr>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  Caching
                </th>
                <td className={CELL_NUMERIC}>
                  {formatCurrency(totals.savingsByLever.caching)}
                </td>
              </tr>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  Batch
                </th>
                <td className={CELL_NUMERIC}>
                  {formatCurrency(totals.savingsByLever.batch)}
                </td>
              </tr>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  Routing
                </th>
                <td className={CELL_NUMERIC}>
                  {formatCurrency(totals.savingsByLever.routing)}
                </td>
              </tr>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  Committed capacity
                </th>
                <td className={CELL_NUMERIC}>
                  {formatCurrency(totals.savingsByLever.committedCapacity)}
                </td>
              </tr>
              <tr>
                <th scope="row" className={ROW_HEADER}>
                  <strong>Total savings</strong>
                </th>
                <td className={CELL_NUMERIC}>
                  <strong>{formatCurrency(totals.totalSavings)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
          Baseline cost <strong>{formatCurrency(totals.currentMonthly)}</strong>{" "}
          minus final cost <strong>{formatCurrency(totals.finalCost)}</strong>{" "}
          equals total monthly savings{" "}
          <strong>{formatCurrency(totals.totalSavings)}</strong>.
        </p>
      </section>

      <section aria-labelledby="line-breakdown-heading" className={SECTION_CARD}>
        <h3
          id="line-breakdown-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Per-line breakdown
        </h3>
        <p className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-slate-300">
          Running cost after each lever in order, plus each lever&apos;s saving.
          All amounts are USD per month.
        </p>
        <div
          className={TABLE_WRAP}
          role="region"
          aria-label="Per-line breakdown table"
          tabIndex={0}
        >
          <table className={`${TABLE} min-w-[1180px]`}>
            <caption className="sr-only">
              Per-line monthly running costs after each lever and savings for
              each lever.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL}>
                  Line
                </th>
                <th scope="col" className={HEAD_CELL}>
                  Chosen model
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Baseline
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  After downgrade
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  After caching
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  After batch
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  After routing
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Final cost (after committed)
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Downgrade saving
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Caching saving
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Batch saving
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Routing saving
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Committed saving
                </th>
                <th scope="col" className={HEAD_CELL_NUMERIC}>
                  Line saving
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={line.lineId}>
                  <th scope="row" className={ROW_HEADER}>
                    Line {index + 1}
                  </th>
                  <td className={CELL}>
                    {modelDisplayName(line.chosenModelId)} (
                    {line.chosenProvider})
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.baseline)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.runningCosts.afterDowngrade)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.runningCosts.afterCaching)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.runningCosts.afterBatch)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.runningCosts.afterRouting)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.finalCost)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.savingsByLever.downgrade)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.savingsByLever.caching)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.savingsByLever.batch)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.savingsByLever.routing)}
                  </td>
                  <td className={CELL_NUMERIC}>
                    {formatCurrency(line.savingsByLever.committedCapacity)}
                  </td>
                  <td className={CELL_NUMERIC}>{lineSavingText(line)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="line-details-heading" className={SECTION_CARD}>
        <h3
          id="line-details-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Line details and eligible options
        </h3>
        <div className="mt-5 space-y-6">
          {lines.map((line, index) => {
            const noSavings = line.flags.includes("no-savings");
            const hasChosenOption = line.topOptions.some(
              (option) => option.chosen,
            );

            return (
              <section
                key={line.lineId}
                aria-labelledby={`line-detail-heading-${index}`}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40"
              >
                <h4
                  id={`line-detail-heading-${index}`}
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Workload line {index + 1}:{" "}
                  {modelDisplayName(line.chosenModelId)}
                </h4>

                <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                  <dt className="font-medium text-slate-700 dark:text-slate-300">
                    Chosen model
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {modelDisplayName(line.chosenModelId)} (
                    {line.chosenProvider})
                  </dd>
                  <dt className="font-medium text-slate-700 dark:text-slate-300">
                    Final monthly cost
                  </dt>
                  <dd className="tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(line.finalCost)}
                  </dd>
                  <dt className="font-medium text-slate-700 dark:text-slate-300">
                    Line saving
                  </dt>
                  <dd className="tabular-nums text-slate-900 dark:text-slate-100">
                    {lineSavingText(line)}
                  </dd>
                </dl>

                {noSavings ? (
                  <p className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    No savings on this line: no lever reduced its cost, so its
                    savings are zero.
                  </p>
                ) : null}

                <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">
                  <strong>Reason:</strong>{" "}
                  {formatEngineMoneyText(line.reason)}
                </p>

                {line.routedModelId !== null && line.routedShare > 0 ? (
                  <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">
                    <strong>Routing split:</strong>{" "}
                    {formatPercent(line.routedShare)} of requests routed to{" "}
                    {modelDisplayName(line.routedModelId)};{" "}
                    {formatPercent(line.primaryShare)} kept on{" "}
                    {modelDisplayName(line.chosenModelId)}.
                  </p>
                ) : null}

                <h5 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Flags
                </h5>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-200">
                  {line.flags.map((flag) => (
                    <li key={flag}>
                      <code className="rounded bg-slate-200 px-1 py-0.5 text-xs text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                        {flag}
                      </code>
                      : {FLAG_LABELS[flag]}
                    </li>
                  ))}
                </ul>

                <h5 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Top eligible options
                </h5>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  Up to the three eligible models with the lowest list prices
                  for this line, each priced through the same levers.
                </p>

                {line.topOptions.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">
                    No eligible models were found in the catalog for this
                    line&apos;s task type and quality requirement.
                  </p>
                ) : (
                  <>
                    {!hasChosenOption ? (
                      <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">
                        <strong>Recommendation:</strong>{" "}
                        {modelDisplayName(line.chosenModelId)} is kept for this
                        line and is not among the top three eligible options
                        listed below.
                      </p>
                    ) : null}
                    <OptionTable lineIndex={index} options={line.topOptions} />
                  </>
                )}
              </section>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="results-notes-heading" className={SECTION_CARD}>
        <h3
          id="results-notes-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Notes about these results
        </h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-800 dark:text-slate-200">
          <li>Output token counts should include any reasoning/thinking tokens.</li>
          <li>
            Token counts are assumed equal across models even though tokenizers
            differ.
          </li>
          <li>
            Models not in the catalog are unsupported, and there are no custom
            prices.
          </li>
          <li>
            The committed-capacity step is an assumption about Meterline
            pricing.
          </li>
        </ul>
      </section>
    </section>
  );
}
