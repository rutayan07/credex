import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  createIntakeClient,
  hasProviderKey,
  IntakeClientError,
} from "../../../lib/llm/client";
import {
  INTAKE_MAX_DESCRIPTION_CHARS,
  INTAKE_MIN_DESCRIPTION_CHARS,
} from "../../../lib/llm/intake-prompt";
import {
  dailyRequestCap,
  dailyUsdCap,
  estimateRequestCostUsd,
  hitIpLimit,
  releaseBudget,
  reserveBudget,
} from "../../../lib/llm/budget";
import { toWorkloadLines } from "../../../lib/llm/validate";
import type { WorkloadLine } from "../../../lib/workload/types";

type FailureReason =
  | "disabled"
  | "rate-limited"
  | "cap-reached"
  | "timeout"
  | "invalid-output"
  | "provider-error";

type IntakeSuccess = {
  ok: true;
  lines: WorkloadLine[];
  assumptions: string[];
};

type IntakeFailure = {
  ok: false;
  reason: FailureReason;
  message: string;
};

const MESSAGES: Record<FailureReason, string> = {
  disabled:
    "The AI intake is switched off right now. The form below works without it.",
  "rate-limited":
    "That is a lot of attempts from here. Try again in an hour, or use the form below.",
  "cap-reached":
    "The AI intake has used its budget for today. The form below works without it.",
  timeout: "The model took too long to answer. Use the form below.",
  "invalid-output":
    "The model's answer did not fit the form. Use the form below.",
  "provider-error":
    "The model could not be reached. Use the form below.",
};

function fail(reason: FailureReason, status: number, message?: string) {
  return NextResponse.json<IntakeFailure>(
    { ok: false, reason, message: message ?? MESSAGES[reason] },
    { status, headers: { "cache-control": "no-store" } },
  );
}

function isEnabled(env: Record<string, string | undefined>): boolean {
  const flag = env.LLM_INTAKE_ENABLED?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "no") return false;
  return hasProviderKey(env);
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * The bucket is a salted hash plus the window index, so a stored bucket cannot
 * be reversed into an address and one window's rows cannot be joined to the next.
 */
export function ipBucket(ip: string, salt: string, windowSeconds: number): string {
  const windowIndex = Math.floor(Date.now() / 1000 / windowSeconds);
  return createHash("sha256")
    .update(`${ip}:${salt}:${windowIndex}`)
    .digest("hex");
}

export async function POST(request: Request) {
  const env = process.env;

  if (!isEnabled(env)) {
    return fail("disabled", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<IntakeFailure>(
      {
        ok: false,
        reason: "invalid-output",
        message: "That request was not readable. Use the form below.",
      },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const description =
    typeof body === "object" && body !== null && "description" in body
      ? String((body as { description: unknown }).description ?? "")
      : "";

  if (
    description.length < INTAKE_MIN_DESCRIPTION_CHARS ||
    description.length > INTAKE_MAX_DESCRIPTION_CHARS
  ) {
    return NextResponse.json<IntakeFailure>(
      {
        ok: false,
        reason: "invalid-output",
        message: `Describe the workload in ${INTAKE_MIN_DESCRIPTION_CHARS} to ${INTAKE_MAX_DESCRIPTION_CHARS} characters.`,
      },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const salt = env.IP_HASH_SALT?.trim();
  const client = createIntakeClient(env);
  if (!salt || client === null) {
    return fail("disabled", 503);
  }

  const limit = await hitIpLimit(ipBucket(clientIp(request), salt, 3600));
  if (!limit.allowed) {
    return fail("rate-limited", 429);
  }

  const estimate = estimateRequestCostUsd(env);
  const cap = dailyUsdCap(env);
  const requestCap = dailyRequestCap(env);

  const reservation = await reserveBudget(estimate, cap, requestCap);
  if (!reservation.ok) {
    if (reservation.reason === "cap-reached") {
      return fail("cap-reached", 429);
    }
    // Budget storage is unreachable or unconfigured. Fail closed, but say so
    // plainly rather than claiming the feature is switched off.
    return fail(
      "disabled",
      503,
      "The AI intake cannot check its own budget right now. The form below works without it.",
    );
  }

  try {
    const reply = await client.extract(description);
    const validated = toWorkloadLines(reply);

    if (!validated.ok) {
      await releaseBudget(estimate);
      return fail("invalid-output", 422);
    }

    return NextResponse.json<IntakeSuccess>(
      {
        ok: true,
        lines: validated.lines,
        assumptions: validated.assumptions,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    await releaseBudget(estimate);
    if (error instanceof IntakeClientError) {
      const reason: FailureReason =
        error.reason === "timeout"
          ? "timeout"
          : error.reason === "invalid-output"
            ? "invalid-output"
            : "provider-error";
      return fail(reason, reason === "timeout" ? 504 : 502);
    }
    return fail("provider-error", 502);
  }
}
