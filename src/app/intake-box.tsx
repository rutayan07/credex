"use client";

import { useId, useState } from "react";
import type { WorkloadLine } from "../lib/workload/types";

const MIN_CHARS = 20;
const MAX_CHARS = 2000;

const BUTTON_FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

const PRIMARY_BUTTON = `rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400 dark:bg-blue-500 dark:text-slate-950 dark:hover:bg-blue-400 dark:disabled:bg-slate-600 ${BUTTON_FOCUS}`;

interface IntakeBoxProps {
  enabled: boolean;
  onExtracted: (lines: WorkloadLine[], assumptions: string[]) => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "error"; message: string };

export function IntakeBox({ enabled, onExtracted }: IntakeBoxProps) {
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const fieldId = useId();
  const statusId = `${fieldId}-status`;
  const errorId = `${fieldId}-error`;
  const countId = `${fieldId}-count`;

  const trimmed = description.trim();
  const tooShort = trimmed.length < MIN_CHARS;
  const tooLong = description.length > MAX_CHARS;
  const working = status.kind === "working";

  if (!enabled) {
    return (
      <section
        aria-labelledby={`${fieldId}-heading`}
        className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6"
      >
        <h2
          id={`${fieldId}-heading`}
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Describe your workload
        </h2>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          The plain-English intake is switched off right now. The form below
          works without it and calculates exactly the same numbers.
        </p>
      </section>
    );
  }

  async function handleExtract() {
    setStatus({ kind: "working" });
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ description: trimmed }),
      });

      const payload = (await response.json()) as
        | { ok: true; lines: WorkloadLine[]; assumptions: string[] }
        | { ok: false; reason: string; message: string };

      if (!payload.ok) {
        setStatus({ kind: "error", message: payload.message });
        return;
      }

      if (payload.lines.length === 0) {
        setStatus({
          kind: "error",
          message:
            payload.assumptions[0] ??
            "That description did not contain a workload. Try naming the task, the model and the monthly volume.",
        });
        return;
      }

      setStatus({ kind: "idle" });
      onExtracted(payload.lines, payload.assumptions);
    } catch {
      setStatus({
        kind: "error",
        message:
          "The request did not go through. The form below still works without AI.",
      });
    }
  }

  return (
    <section
      aria-labelledby={`${fieldId}-heading`}
      className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:p-6"
    >
      <h2
        id={`${fieldId}-heading`}
        className="text-lg font-semibold text-slate-900 dark:text-slate-100"
      >
        Describe your workload
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-slate-300">
        Write what you run in plain English. The model fills the form below and
        marks every value it had to guess, so you can check it before
        calculating.
      </p>

      <div className="mt-4">
        <label
          htmlFor={fieldId}
          className="text-sm font-medium text-slate-800 dark:text-slate-200"
        >
          What does your product run?
        </label>
        <textarea
          id={fieldId}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            if (status.kind === "error") setStatus({ kind: "idle" });
          }}
          rows={4}
          maxLength={MAX_CHARS + 200}
          aria-describedby={`${countId} ${statusId}`}
          placeholder="We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."
          className="mt-1.5 w-full resize-y rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-blue-300"
        />
        <p
          id={countId}
          className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400"
        >
          {description.length} of {MAX_CHARS} characters
          {tooLong ? " (too long)" : tooShort ? " (a little more detail)" : ""}
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handleExtract}
          disabled={working || tooShort || tooLong}
          className={PRIMARY_BUTTON}
        >
          {working ? "Reading your description..." : "Extract with AI"}
        </button>
        {/* Reserved so the status text never shifts the layout. */}
        <p
          id={statusId}
          aria-live="polite"
          className="min-h-5 text-sm text-slate-700 dark:text-slate-300"
        >
          {working ? "Working on it." : ""}
        </p>
      </div>

      {status.kind === "error" ? (
        <p
          id={errorId}
          role="alert"
          className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-100"
        >
          {status.message} The manual form below still works.
        </p>
      ) : null}
    </section>
  );
}
