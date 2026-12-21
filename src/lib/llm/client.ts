import {
  INTAKE_MAX_OUTPUT_TOKENS,
  INTAKE_SYSTEM_PROMPT,
  INTAKE_TEMPERATURE,
  INTAKE_TIMEOUT_MS,
} from "./intake-prompt";

export type IntakeClientErrorReason =
  | "timeout"
  | "provider-error"
  | "invalid-output";

export class IntakeClientError extends Error {
  readonly reason: IntakeClientErrorReason;

  constructor(reason: IntakeClientErrorReason, message: string) {
    super(message);
    this.name = "IntakeClientError";
    this.reason = reason;
  }
}

export interface IntakeClient {
  /** Returns parsed JSON. Throws IntakeClientError on any failure. */
  extract(description: string): Promise<unknown>;
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

type Env = Record<string, string | undefined>;

function parseJsonReply(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new IntakeClientError(
      "invalid-output",
      "The model reply was not valid JSON.",
    );
  }
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(INTAKE_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new IntakeClientError("timeout", "The model took too long.");
    }
    throw new IntakeClientError("provider-error", "The model could not be reached.");
  }

  if (!response.ok) {
    // The provider's body is never surfaced to the user: it can echo request
    // content. The status and the provider's own error code go to the server
    // log, because a 400 from a schema mistake and a 400 from a bad key are
    // otherwise indistinguishable from the outside.
    let detail = "";
    try {
      const body = (await response.json()) as {
        error?: { status?: string; message?: string; code?: number };
      };
      const status = body.error?.status ?? "";
      const message = (body.error?.message ?? "").slice(0, 200);
      detail = ` ${status} ${message}`.trimEnd();
    } catch {
      detail = "";
    }
    console.error(
      `intake provider rejected the call ${response.status}${detail ? `:${detail}` : ""}`,
    );
    throw new IntakeClientError(
      "provider-error",
      `The model provider returned HTTP ${response.status}.`,
    );
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new IntakeClientError(
      "invalid-output",
      "The model provider returned an unreadable response.",
    );
  }
}

function createGeminiClient(apiKey: string, model: string): IntakeClient {
  return {
    async extract(description: string) {
      const payload = (await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model,
        )}:generateContent`,
        { "content-type": "application/json", "x-goog-api-key": apiKey },
        {
          systemInstruction: { parts: [{ text: INTAKE_SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: description }] }],
          generationConfig: {
            temperature: INTAKE_TEMPERATURE,
            maxOutputTokens: INTAKE_MAX_OUTPUT_TOKENS,
            // JSON mode only, no responseSchema. Gemini rejected the full
            // schema with 400 INVALID_ARGUMENT: too many nullable fields make
            // the constraint state space too large to serve. The prompt states
            // the exact shape and zod is the gate, so a reply that ignores it
            // is rejected before it reaches the form.
            responseMimeType: "application/json",
          },
        },
      )) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };

      const text = (payload.candidates?.[0]?.content?.parts ?? [])
        .map((part) => part.text ?? "")
        .join("")
        .trim();

      if (text.length === 0) {
        throw new IntakeClientError(
          "invalid-output",
          "The model returned an empty reply.",
        );
      }
      return parseJsonReply(text);
    },
  };
}

function createGroqClient(apiKey: string, model: string): IntakeClient {
  return {
    async extract(description: string) {
      const payload = (await postJson(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        {
          model,
          temperature: INTAKE_TEMPERATURE,
          max_tokens: INTAKE_MAX_OUTPUT_TOKENS,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: INTAKE_SYSTEM_PROMPT },
            { role: "user", content: description },
          ],
        },
      )) as { choices?: Array<{ message?: { content?: string } }> };

      const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
      if (text.length === 0) {
        throw new IntakeClientError(
          "invalid-output",
          "The model returned an empty reply.",
        );
      }
      return parseJsonReply(text);
    },
  };
}

export function providerName(env: Env = process.env): "gemini" | "groq" {
  return env.LLM_PROVIDER?.trim().toLowerCase() === "groq" ? "groq" : "gemini";
}

/** True when the selected provider has a key. Used for the AI-off path. */
export function hasProviderKey(env: Env = process.env): boolean {
  return providerName(env) === "groq"
    ? Boolean(env.GROQ_API_KEY?.trim())
    : Boolean(env.GEMINI_API_KEY?.trim());
}

export function createIntakeClient(env: Env = process.env): IntakeClient | null {
  const provider = providerName(env);

  if (provider === "groq") {
    const apiKey = env.GROQ_API_KEY?.trim();
    if (!apiKey) return null;
    return createGroqClient(apiKey, env.LLM_MODEL?.trim() || DEFAULT_GROQ_MODEL);
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return createGeminiClient(apiKey, env.LLM_MODEL?.trim() || DEFAULT_GEMINI_MODEL);
}
