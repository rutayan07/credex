/**
 * Server-only Supabase access. Imported from src/app/api routes and nowhere
 * else: the service_role key bypasses row level security, so it must never
 * reach a client component or the bundle.
 *
 * Plain fetch, no SDK, so the dependency tree stays at Next + React + zod.
 */

export const TABLES = {
  llmSpend: "llm_spend",
  ipRequests: "ip_requests",
} as const;

export const RPC = {
  reserveBudget: "reserve_llm_budget",
  releaseBudget: "release_llm_budget",
  hitIpLimit: "hit_ip_limit",
} as const;

export interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

export type RpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function readSupabaseConfig(
  env: Record<string, string | undefined> = process.env,
): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;
  return { url: url.replace(/\/+$/, ""), serviceRoleKey };
}

export async function callRpc<T>(
  fn: string,
  args: Record<string, unknown>,
  config: SupabaseConfig | null = readSupabaseConfig(),
): Promise<RpcResult<T>> {
  if (config === null) {
    return { ok: false, error: "supabase-config-missing" };
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: config.serviceRoleKey,
        authorization: `Bearer ${config.serviceRoleKey}`,
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
  } catch {
    return { ok: false, error: "supabase-unreachable" };
  }

  if (!response.ok) {
    return { ok: false, error: `supabase-http-${response.status}` };
  }

  try {
    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false, error: "supabase-bad-json" };
  }
}
