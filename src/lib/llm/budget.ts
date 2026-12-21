import { callRpc, RPC, readSupabaseConfig, type SupabaseConfig } from "../db/server";

export const DEFAULT_ESTIMATED_COST_USD = 0.002;
export const DEFAULT_DAILY_USD_CAP = 1;
export const DEFAULT_DAILY_REQUEST_CAP = 200;
export const DEFAULT_IP_LIMIT = 10;
export const DEFAULT_IP_WINDOW_SECONDS = 3600;

export interface BudgetInputs {
  spentUsd: number;
  requests: number;
  capUsd: number;
  maxRequests: number;
  estimateUsd: number;
}

export type BudgetDenial = "cap-reached" | "config-missing";

export type BudgetDecision =
  | { allow: true }
  | { allow: false; reason: BudgetDenial };

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Pure decision used by the route and by the tests. Missing or non-finite
 * configuration denies: a spend cap that cannot be evaluated is not a cap.
 * The boundary is inclusive, so a request that lands exactly on the cap is
 * allowed and one cent past it is not.
 */
export function decideBudget(inputs: BudgetInputs): BudgetDecision {
  const { spentUsd, requests, capUsd, maxRequests, estimateUsd } = inputs;

  if (
    !isFiniteNumber(spentUsd) ||
    !isFiniteNumber(requests) ||
    !isFiniteNumber(capUsd) ||
    !isFiniteNumber(maxRequests) ||
    !isFiniteNumber(estimateUsd)
  ) {
    return { allow: false, reason: "config-missing" };
  }

  if (capUsd <= 0 || maxRequests <= 0) {
    return { allow: false, reason: "cap-reached" };
  }

  if (requests >= maxRequests) {
    return { allow: false, reason: "cap-reached" };
  }

  if (spentUsd + estimateUsd > capUsd) {
    return { allow: false, reason: "cap-reached" };
  }

  return { allow: true };
}

function readNumber(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : Number.NaN;
}

export function estimateRequestCostUsd(
  env: Record<string, string | undefined> = process.env,
): number {
  return readNumber(env, "LLM_ESTIMATED_COST_USD", DEFAULT_ESTIMATED_COST_USD);
}

export function dailyUsdCap(
  env: Record<string, string | undefined> = process.env,
): number {
  return readNumber(env, "LLM_DAILY_USD_CAP", DEFAULT_DAILY_USD_CAP);
}

export function dailyRequestCap(
  env: Record<string, string | undefined> = process.env,
): number {
  return readNumber(env, "LLM_DAILY_REQUEST_CAP", DEFAULT_DAILY_REQUEST_CAP);
}

export type Reservation =
  | { ok: true }
  | { ok: false; reason: "cap-reached" | "config-missing" };

interface SpendRow {
  spent_usd?: number;
  requests?: number;
}

/**
 * Reserves one request's estimated cost atomically in Postgres. The SQL does
 * the check and the increment in a single INSERT ... ON CONFLICT statement, so
 * two concurrent requests cannot both read the same spent total and both pass.
 * No row returned means the cap was hit. Any error denies.
 */
export async function reserveBudget(
  estimateUsd: number,
  capUsd: number,
  maxRequests: number,
  config: SupabaseConfig | null = readSupabaseConfig(),
): Promise<Reservation> {
  if (config === null) return { ok: false, reason: "config-missing" };

  const result = await callRpc<SpendRow[]>(
    RPC.reserveBudget,
    {
      p_estimate: estimateUsd,
      p_cap: capUsd,
      p_max_requests: maxRequests,
    },
    config,
  );

  if (!result.ok) return { ok: false, reason: "config-missing" };
  if (!Array.isArray(result.data) || result.data.length === 0) {
    return { ok: false, reason: "cap-reached" };
  }
  return { ok: true };
}

/** Gives the estimate back when the call failed, so a broken key does not eat the day. */
export async function releaseBudget(
  estimateUsd: number,
  config: SupabaseConfig | null = readSupabaseConfig(),
): Promise<boolean> {
  if (config === null) return false;
  const result = await callRpc<unknown>(
    RPC.releaseBudget,
    { p_estimate: estimateUsd },
    config,
  );
  return result.ok;
}

export interface IpLimitResult {
  allowed: boolean;
  configMissing: boolean;
}

/**
 * Per-IP sliding window. The bucket is a salted hash of the address, never the
 * address itself. A missing Supabase config denies, because an unlimited
 * public endpoint that spends money is worse than a closed one.
 */
export async function hitIpLimit(
  bucket: string,
  limit: number = DEFAULT_IP_LIMIT,
  windowSeconds: number = DEFAULT_IP_WINDOW_SECONDS,
  config: SupabaseConfig | null = readSupabaseConfig(),
): Promise<IpLimitResult> {
  if (config === null) return { allowed: false, configMissing: true };

  const result = await callRpc<Array<{ allowed?: boolean }>>(
    RPC.hitIpLimit,
    { p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds },
    config,
  );

  if (!result.ok) return { allowed: false, configMissing: true };
  if (!Array.isArray(result.data) || result.data.length === 0) {
    return { allowed: false, configMissing: false };
  }
  return { allowed: result.data[0]?.allowed === true, configMissing: false };
}
