import type { IsoDate, ModelId } from "./pricing";

export type TaskType =
  | "chat"
  | "classification-extraction"
  | "summarisation"
  | "code-generation"
  | "rag-qa"
  | "agentic-multi-step";

export type Tier = 1 | 2 | 3 | null;

export interface SourcedPlacement {
  modelId: ModelId;
  task: TaskType;
  tier: Tier;
  source: { url: string; checkedOn: IsoDate };
  judgment?: never;
}

export interface JudgmentPlacement {
  modelId: ModelId;
  task: TaskType;
  tier: Tier;
  judgment: string;
  source?: never;
}

export type Placement = SourcedPlacement | JudgmentPlacement;

export type QualityRequirement =
  | "must-stay-frontier"
  | "good-enough-is-fine"
  | "cheapest-that-works";

export function meetsRequirement(tier: Tier, req: QualityRequirement): boolean {
  if (req === "must-stay-frontier") {
    return tier === 1;
  }
  if (req === "good-enough-is-fine") {
    return tier === 1 || tier === 2;
  }
  return tier === 1 || tier === 2 || tier === 3;
}

const CHECKED_ON: IsoDate = "2026-12-21";

const ASTRA =
  "https://openai.com/index/introducing-gpt-6-3-astra/";
const SOL =
  "https://openai.com/index/introducing-gpt-6-2-astra-sol/";
const LUNA =
  "https://developers.openai.com/api/docs/models/gpt-6-luna";
const LUNA_BENCH =
  "https://benchlm.ai/models/gpt-6-luna";
const FABLE =
  "https://platform.claude.com/docs/en/models/fable-5-2/overview";
const SONNET =
  "https://platform.claude.com/docs/en/models/sonnet-5-5/overview";
const SONNET_CARD =
  "https://assets.claude.com/870c8f525702625d2c62fc6dd04c857e3250bec1.pdf";
const SONNET_AA =
  "https://artificialanalysis.ai/articles/claude-sonnet-5-5";
const HAIKU =
  "https://platform.claude.com/docs/en/models/haiku-5-5/overview";
const HAIKU_BENCH =
  "https://benchlm.ai/models/claude-haiku-5-5";
const CARBON =
  "https://ai.google.dev/gemini-api/docs/models/gemini-4-carbon";
const GOOGLE_CHOOSING =
  "https://ai.google.dev/gemini-api/docs/choosing-a-model";
const FLASH_LITE =
  "https://ai.google.dev/gemini-api/docs/models/gemini-3-5-flash-lite";
const HELIUM_BENCH =
  "https://benchlm.ai/models/gemini-helium";
const FLASH_LITE_BENCH =
  "https://benchlm.ai/models/gemini-3-5-flash-lite";
const LARGE_4 =
  "https://mistral.ai/news/mistral-large-4/";
const MISTRAL_5 =
  "https://mistral.ai/news/mistral-5/";
const LARGE_4_BENCH =
  "https://benchlm.ai/models/mistral-large-4";
const DEEPSEEK_UPDATES =
  "https://api-docs.deepseek.com/updates?v=1214";
const DEEPSEEK_FLASH_BENCH =
  "https://benchlm.ai/models/deepseek-v4-1-flash";
const DEEPSEEK_PRO_BENCH =
  "https://benchlm.ai/models/deepseek-v4-pro";
const PROMPT_GUARD_22M =
  "https://console.groq.com/docs/model/meta-llama/llama-prompt-guard-2-22m";
const PROMPT_GUARD_86M =
  "https://console.groq.com/docs/model/meta-llama/llama-prompt-guard-2-86m";

function sourced(
  modelId: ModelId,
  task: TaskType,
  tier: Tier,
  url: string,
): SourcedPlacement {
  return { modelId, task, tier, source: { url, checkedOn: CHECKED_ON } };
}

function judgment(
  modelId: ModelId,
  task: TaskType,
  tier: Tier,
  why: string,
): JudgmentPlacement {
  return { modelId, task, tier, judgment: why };
}

export const tiers: Placement[] = [
  // OpenAI GPT-6.3 Astra
  sourced("openai-gpt-6-3-astra", "chat", 1, ASTRA),
  judgment(
    "openai-gpt-6-3-astra",
    "classification-extraction",
    1,
    "Astra is the frontier flagship for general professional work, but its announcement cites no classification or extraction benchmark, so tier 1 rests on that general positioning.",
  ),
  judgment(
    "openai-gpt-6-3-astra",
    "summarisation",
    1,
    "The announcement positions Astra at the frontier across professional work without a summarisation benchmark, so tier 1 is inferred from that general capability.",
  ),
  sourced("openai-gpt-6-3-astra", "code-generation", 1, ASTRA),
  sourced("openai-gpt-6-3-astra", "rag-qa", 1, ASTRA),
  sourced("openai-gpt-6-3-astra", "agentic-multi-step", 1, ASTRA),

  // OpenAI GPT-6.2 Sol
  sourced("openai-gpt-6-2-sol", "chat", 2, SOL),
  judgment(
    "openai-gpt-6-2-sol",
    "classification-extraction",
    2,
    "Sol is positioned as an efficient, versatile everyday model, so tier 2 for classification and extraction is inferred from that general mid-range positioning without a task-specific benchmark.",
  ),
  sourced("openai-gpt-6-2-sol", "summarisation", 2, SOL),
  sourced("openai-gpt-6-2-sol", "code-generation", 1, SOL),
  judgment(
    "openai-gpt-6-2-sol",
    "rag-qa",
    2,
    "Sol's strong general benchmark results still trail frontier knowledge leaders, so tier 2 for RAG QA is a judgment.",
  ),
  sourced("openai-gpt-6-2-sol", "agentic-multi-step", 2, SOL),

  // OpenAI GPT-6 Luna
  sourced("openai-gpt-6-luna", "chat", 3, LUNA),
  sourced("openai-gpt-6-luna", "classification-extraction", 3, LUNA),
  sourced("openai-gpt-6-luna", "summarisation", 3, LUNA),
  sourced("openai-gpt-6-luna", "code-generation", 3, LUNA_BENCH),
  sourced("openai-gpt-6-luna", "rag-qa", 3, LUNA),
  sourced("openai-gpt-6-luna", "agentic-multi-step", 3, LUNA),

  // Anthropic Claude Fable 5.2
  sourced("anthropic-claude-fable-5-2", "chat", 1, FABLE),
  judgment(
    "anthropic-claude-fable-5-2",
    "classification-extraction",
    1,
    "Fable 5.2 is positioned for demanding reasoning and long-horizon work, but no classification or extraction benchmark is cited, so tier 1 is inferred from its frontier positioning.",
  ),
  sourced("anthropic-claude-fable-5-2", "summarisation", 1, FABLE),
  judgment(
    "anthropic-claude-fable-5-2",
    "code-generation",
    1,
    "Anthropic positions Fable 5.2 at the frontier for demanding reasoning and agentic work without citing a coding benchmark, so tier 1 for code generation is a judgment.",
  ),
  sourced("anthropic-claude-fable-5-2", "rag-qa", 1, FABLE),
  sourced("anthropic-claude-fable-5-2", "agentic-multi-step", 1, FABLE),

  // Anthropic Claude Sonnet 5.5
  sourced("anthropic-claude-sonnet-5-5", "chat", 2, SONNET),
  judgment(
    "anthropic-claude-sonnet-5-5",
    "classification-extraction",
    2,
    "Sonnet 5.5 is positioned for well-scoped enterprise workloads below Fable 5.2, so tier 2 for classification and extraction is inferred without a task-specific benchmark.",
  ),
  sourced("anthropic-claude-sonnet-5-5", "summarisation", 2, SONNET),
  sourced("anthropic-claude-sonnet-5-5", "code-generation", 1, SONNET_CARD),
  sourced("anthropic-claude-sonnet-5-5", "rag-qa", 2, SONNET_AA),
  sourced("anthropic-claude-sonnet-5-5", "agentic-multi-step", 1, SONNET_CARD),

  // Anthropic Claude Haiku 5.5
  judgment(
    "anthropic-claude-haiku-5-5",
    "chat",
    3,
    "Haiku 5.5 is positioned for high-volume classification, extraction and routing rather than general chat, so tier 3 is inferred from its compact economy role.",
  ),
  sourced("anthropic-claude-haiku-5-5", "classification-extraction", 2, HAIKU),
  judgment(
    "anthropic-claude-haiku-5-5",
    "summarisation",
    3,
    "Haiku 5.5 targets high-volume latency-sensitive tasks and cites no summarisation benchmark, so tier 3 is a judgment for its economy role.",
  ),
  sourced("anthropic-claude-haiku-5-5", "code-generation", 3, HAIKU_BENCH),
  judgment(
    "anthropic-claude-haiku-5-5",
    "rag-qa",
    3,
    "Haiku 5.5 has a long context window, but no retrieval-QA evidence is cited, so tier 3 is a judgment for its economy positioning.",
  ),
  sourced("anthropic-claude-haiku-5-5", "agentic-multi-step", 3, HAIKU),

  // Google Gemini 4 Carbon
  sourced("google-gemini-4-carbon", "chat", 1, CARBON),
  judgment(
    "google-gemini-4-carbon",
    "classification-extraction",
    1,
    "Carbon is Google's most capable reasoning model, but no classification or extraction benchmark is cited, so tier 1 is inferred from that frontier positioning.",
  ),
  judgment(
    "google-gemini-4-carbon",
    "summarisation",
    1,
    "Google positions Carbon for deep verification and complex reasoning without a summarisation benchmark, so tier 1 is inferred from its frontier capability.",
  ),
  sourced("google-gemini-4-carbon", "code-generation", 1, CARBON),
  sourced("google-gemini-4-carbon", "rag-qa", 1, CARBON),
  sourced("google-gemini-4-carbon", "agentic-multi-step", 1, CARBON),

  // Google Gemini Helium
  sourced("google-gemini-helium", "chat", 2, GOOGLE_CHOOSING),
  judgment(
    "google-gemini-helium",
    "classification-extraction",
    2,
    "Helium is a general mid-tier model with no classification-specific benchmark cited, so tier 2 is inferred from its overall capability.",
  ),
  judgment(
    "google-gemini-helium",
    "summarisation",
    2,
    "Helium is positioned for complex everyday tasks without a summarisation benchmark, so tier 2 is inferred from its overall capability.",
  ),
  sourced("google-gemini-helium", "code-generation", 2, HELIUM_BENCH),
  sourced("google-gemini-helium", "rag-qa", 2, HELIUM_BENCH),
  sourced("google-gemini-helium", "agentic-multi-step", 2, GOOGLE_CHOOSING),

  // Google Gemini 3.5 Flash-Lite
  sourced("google-gemini-3-5-flash-lite", "chat", 3, GOOGLE_CHOOSING),
  sourced(
    "google-gemini-3-5-flash-lite",
    "classification-extraction",
    3,
    GOOGLE_CHOOSING,
  ),
  sourced("google-gemini-3-5-flash-lite", "summarisation", 3, GOOGLE_CHOOSING),
  sourced("google-gemini-3-5-flash-lite", "code-generation", 3, FLASH_LITE_BENCH),
  sourced("google-gemini-3-5-flash-lite", "rag-qa", 3, FLASH_LITE_BENCH),
  sourced("google-gemini-3-5-flash-lite", "agentic-multi-step", 3, FLASH_LITE),

  // Mistral Large 4
  sourced("mistral-large-4", "chat", 2, LARGE_4_BENCH),
  judgment(
    "mistral-large-4",
    "classification-extraction",
    2,
    "Mistral Large 4 is a capable general flagship-class model, but no classification benchmark is cited, so tier 2 is a judgment.",
  ),
  sourced("mistral-large-4", "summarisation", 2, LARGE_4),
  sourced("mistral-large-4", "code-generation", 2, LARGE_4_BENCH),
  sourced("mistral-large-4", "rag-qa", 2, LARGE_4),
  sourced("mistral-large-4", "agentic-multi-step", 2, MISTRAL_5),

  // Mistral 5 Flash
  sourced("mistral-5-flash", "chat", 2, MISTRAL_5),
  judgment(
    "mistral-5-flash",
    "classification-extraction",
    2,
    "Mistral 5 Flash is positioned as a general mid-tier model for broad workloads without a classification benchmark, so tier 2 is inferred.",
  ),
  sourced("mistral-5-flash", "summarisation", 2, MISTRAL_5),
  sourced("mistral-5-flash", "code-generation", 2, MISTRAL_5),
  sourced("mistral-5-flash", "rag-qa", 2, MISTRAL_5),
  sourced("mistral-5-flash", "agentic-multi-step", 2, MISTRAL_5),

  // Mistral 5 Nano
  sourced("mistral-5-nano", "chat", 3, MISTRAL_5),
  sourced("mistral-5-nano", "classification-extraction", 3, MISTRAL_5),
  sourced("mistral-5-nano", "summarisation", 3, MISTRAL_5),
  sourced("mistral-5-nano", "code-generation", 3, MISTRAL_5),
  sourced("mistral-5-nano", "rag-qa", 3, MISTRAL_5),
  sourced("mistral-5-nano", "agentic-multi-step", 3, MISTRAL_5),

  // DeepSeek Flash
  sourced("deepseek-flash", "chat", 2, DEEPSEEK_FLASH_BENCH),
  sourced("deepseek-flash", "classification-extraction", 2, DEEPSEEK_FLASH_BENCH),
  sourced("deepseek-flash", "summarisation", 2, DEEPSEEK_FLASH_BENCH),
  sourced("deepseek-flash", "code-generation", 1, DEEPSEEK_UPDATES),
  sourced("deepseek-flash", "rag-qa", 2, DEEPSEEK_FLASH_BENCH),
  sourced("deepseek-flash", "agentic-multi-step", 1, DEEPSEEK_UPDATES),

  // DeepSeek V4 Pro
  sourced("deepseek-v4-pro", "chat", 2, DEEPSEEK_PRO_BENCH),
  sourced("deepseek-v4-pro", "classification-extraction", 2, DEEPSEEK_PRO_BENCH),
  sourced("deepseek-v4-pro", "summarisation", 2, DEEPSEEK_PRO_BENCH),
  sourced("deepseek-v4-pro", "code-generation", 2, DEEPSEEK_PRO_BENCH),
  sourced("deepseek-v4-pro", "rag-qa", 2, DEEPSEEK_PRO_BENCH),
  judgment(
    "deepseek-v4-pro",
    "agentic-multi-step",
    2,
    "DeepSeek V4 Pro remains a capable pro model but trails the newer V4.1 Flash on agentic benchmarks, so tier 2 is a judgment.",
  ),

  // Llama Prompt Guard 2 22M on Groq
  sourced("groq-llama-prompt-guard-2-22m", "chat", null, PROMPT_GUARD_22M),
  sourced(
    "groq-llama-prompt-guard-2-22m",
    "classification-extraction",
    3,
    PROMPT_GUARD_22M,
  ),
  sourced("groq-llama-prompt-guard-2-22m", "summarisation", null, PROMPT_GUARD_22M),
  sourced("groq-llama-prompt-guard-2-22m", "code-generation", null, PROMPT_GUARD_22M),
  sourced("groq-llama-prompt-guard-2-22m", "rag-qa", null, PROMPT_GUARD_22M),
  sourced("groq-llama-prompt-guard-2-22m", "agentic-multi-step", null, PROMPT_GUARD_22M),

  // Llama Prompt Guard 2 86M on Groq
  sourced("groq-llama-prompt-guard-2-86m", "chat", null, PROMPT_GUARD_86M),
  sourced(
    "groq-llama-prompt-guard-2-86m",
    "classification-extraction",
    3,
    PROMPT_GUARD_86M,
  ),
  sourced("groq-llama-prompt-guard-2-86m", "summarisation", null, PROMPT_GUARD_86M),
  sourced("groq-llama-prompt-guard-2-86m", "code-generation", null, PROMPT_GUARD_86M),
  sourced("groq-llama-prompt-guard-2-86m", "rag-qa", null, PROMPT_GUARD_86M),
  sourced("groq-llama-prompt-guard-2-86m", "agentic-multi-step", null, PROMPT_GUARD_86M),
];
