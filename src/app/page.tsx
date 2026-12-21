import { connection } from "next/server";
import { hasProviderKey } from "../lib/llm/client";
import { CostOptimizer } from "./cost-optimizer";

// The intake flag is read per request, so this route is rendered on demand
// rather than prerendered at build time.
export const instant = false;

function intakeEnabled(): boolean {
  const flag = process.env.LLM_INTAKE_ENABLED?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "no") return false;
  return hasProviderKey(process.env);
}

export default async function Home() {
  // The intake flag is read per request, not baked in at build time.
  await connection();

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 sm:text-3xl">
          Meterline LLM Cost Optimizer
        </h1>
        <p className="mt-2 max-w-2xl text-base text-slate-700 dark:text-slate-300">
          Describe your LLM workload to get a deterministic cost breakdown.
        </p>
      </header>
      <CostOptimizer intakeEnabled={intakeEnabled()} />
    </main>
  );
}
