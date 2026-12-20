export type IsoDate = string; // YYYY-MM-DD

export interface Price {
  usdPer1M: number;
  sourceUrl: string;
  checkedOn: IsoDate;
  note?: string;
}

export interface Absent {
  notOffered: true;
  sourceUrl: string;
  checkedOn: IsoDate;
  note?: string;
}

export type PriceOrAbsent = Price | Absent;

export interface CountFact {
  tokens: number;
  sourceUrl: string;
  checkedOn: IsoDate;
  note?: string;
}

export interface TextFact {
  text: string;
  sourceUrl: string;
  checkedOn: IsoDate;
  note?: string;
}

export type ModelId =
  | "openai-gpt-6-3-astra"
  | "openai-gpt-6-2-sol"
  | "openai-gpt-6-luna"
  | "anthropic-claude-fable-5-2"
  | "anthropic-claude-sonnet-5-5"
  | "anthropic-claude-haiku-5-5"
  | "google-gemini-4-carbon"
  | "google-gemini-helium"
  | "google-gemini-3-5-flash-lite"
  | "mistral-large-4"
  | "mistral-5-flash"
  | "mistral-5-nano"
  | "deepseek-flash"
  | "deepseek-v4-pro"
  | "groq-llama-prompt-guard-2-22m"
  | "groq-llama-prompt-guard-2-86m";

export interface ModelEntry {
  id: ModelId; // stable slug the engine and zod enum use, e.g. "openai-gpt-5"
  name: string; // the model name exactly as the provider's page states it
  contextWindow: CountFact;
  input: Price;
  output: Price;
  cachedInputRead?: PriceOrAbsent;
  cacheWrite?: PriceOrAbsent;
  cacheStoragePer1MTokenHour?: PriceOrAbsent;
  minCacheablePrefixTokens?: CountFact | Absent;
  cacheTtl?: TextFact | Absent;
  batchInput?: PriceOrAbsent;
  batchOutput?: PriceOrAbsent;
  batchDiscountNote?: string;
  longContextNote?: string; // surcharge or tier not modelled in this slice
}

export type ProviderName =
  | "OpenAI"
  | "Anthropic"
  | "Google (Gemini)"
  | "Mistral"
  | "DeepSeek"
  | "Llama on Groq";

export interface ProviderPricing {
  provider: ProviderName;
  models: ModelEntry[];
}

export interface PricingCatalog {
  checkedOn: IsoDate;
  providers: ProviderPricing[];
}

const CHECKED_ON: IsoDate = "2026-12-21";

export function price(usdPer1M: number, sourceUrl: string, note?: string): Price {
  return note === undefined
    ? { usdPer1M, sourceUrl, checkedOn: CHECKED_ON }
    : { usdPer1M, sourceUrl, checkedOn: CHECKED_ON, note };
}

export function absent(sourceUrl: string, note: string): Absent {
  return { notOffered: true, sourceUrl, checkedOn: CHECKED_ON, note };
}

export function count(tokens: number, sourceUrl: string, note?: string): CountFact {
  return note === undefined
    ? { tokens, sourceUrl, checkedOn: CHECKED_ON }
    : { tokens, sourceUrl, checkedOn: CHECKED_ON, note };
}

export function text(text: string, sourceUrl: string, note?: string): TextFact {
  return note === undefined
    ? { text, sourceUrl, checkedOn: CHECKED_ON }
    : { text, sourceUrl, checkedOn: CHECKED_ON, note };
}

export const OFFICIAL_DOMAINS: Record<ProviderName, string[]> = {
  OpenAI: ["openai.com"],
  Anthropic: ["anthropic.com", "claude.com"],
  "Google (Gemini)": ["google.com", "google.dev", "deepmind.google"],
  Mistral: ["mistral.ai"],
  DeepSeek: ["deepseek.com"],
  "Llama on Groq": ["groq.com"],
};

const OPENAI_PRICING_URL = "https://developers.openai.com/api/docs/pricing";
const OPENAI_CACHING_URL = "https://developers.openai.com/api/docs/guides/prompt-caching";

const OPENAI_CACHE_STORAGE = absent(
  OPENAI_PRICING_URL,
  "No separate prompt-cache storage fee is listed on the official pricing page; prompt caching bills cached-input reads and cache writes only.",
);

const OPENAI_CACHE_TTL = text(
  "30-minute default minimum lifetime; 12-hour lifetime is available in the Responses API via prompt_cache_options.ttl",
  OPENAI_CACHING_URL,
);

const ANTHROPIC_PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing";
const ANTHROPIC_PROMPT_CACHING_URL = "https://platform.claude.com/docs/en/build-with-claude/prompt-caching";
const GOOGLE_PRICING_URL = "https://ai.google.dev/gemini-api/docs/pricing";
const GOOGLE_CACHING_URL = "https://ai.google.dev/gemini-api/docs/caching";

const ANTHROPIC_CACHE_STORAGE = absent(
  ANTHROPIC_PRICING_URL,
  "No separate cache storage fee is listed on the pricing page; prompt caching is billed per cache write and cache read.",
);

const ANTHROPIC_CACHE_TTL = text(
  "5-minute default; 1-hour cache duration available at 2x base input price. Cache entries refresh at no additional cost when used.",
  ANTHROPIC_PROMPT_CACHING_URL,
);

const GEMINI_4_CACHE_STORAGE = absent(
  GOOGLE_CACHING_URL,
  "No storage fee for implicit caching on Gemini 4 models; explicit caching is not supported.",
);

const GEMINI_4_CACHE_TTL = text(
  "Implicit caching only; best-effort retention in memory up to 24 hours, with evicted prefixes potentially kept in encrypted durable SSD storage for up to 12 hours. Starting January 12, 2027, implicit caching gets a default minimum 5-minute TTL for the 95% read discount.",
  GOOGLE_CACHING_URL,
);

const MISTRAL_PRICING_URL = "https://docs.mistral.ai/inference/pricing";
const MISTRAL_PROMPT_CACHING_URL =
  "https://docs.mistral.ai/inference/conversations/advanced/prompt-caching";
const MISTRAL_BATCH_URL = "https://docs.mistral.ai/inference/batch-processing";
const MISTRAL_LARGE_4_MODEL_URL = "https://docs.mistral.ai/models/mistral-large-4-0";
const MISTRAL_5_FLASH_MODEL_URL = "https://docs.mistral.ai/models/mistral-5-flash";
const MISTRAL_5_NANO_MODEL_URL = "https://docs.mistral.ai/models/mistral-5-nano";

const MISTRAL_CACHE_WRITE = absent(
  MISTRAL_PRICING_URL,
  "No separate cache-write price is listed on the pricing page or prompt-caching docs; prompt caching bills cached input tokens at the cached input rate.",
);

const MISTRAL_CACHE_STORAGE = absent(
  MISTRAL_PRICING_URL,
  "No separate prompt-cache storage fee is listed on the pricing page or prompt-caching docs.",
);

const MISTRAL_BATCH_DISCOUNT_NOTE = `Batch Processing runs asynchronous inference on large workloads at a stated 50% discount (${MISTRAL_BATCH_URL}, checked 2026-12-21); the official pricing page lists only Standard per-model rates, so batch input/output prices are omitted rather than derived (${MISTRAL_PRICING_URL}, checked 2026-12-21).`;

const DEEPSEEK_PRICING_URL = "https://api-docs.deepseek.com/quick_start/pricing";
const DEEPSEEK_KV_CACHE_URL = "https://api-docs.deepseek.com/guides/kv_cache";

const DEEPSEEK_CACHE_WRITE = absent(
  DEEPSEEK_PRICING_URL,
  "No separate cache-write charge is listed. Unlike Anthropic, which bills separate cache-write rates, DeepSeek automatically persists cache prefix units to disk with each request and bills only cache-hit and cache-miss input rates.",
);

const DEEPSEEK_CACHE_STORAGE = absent(
  DEEPSEEK_PRICING_URL,
  "No separate cache storage fee is listed; cache is best-effort disk cache cleared automatically once no longer in use.",
);

const DEEPSEEK_CACHE_TTL = text(
  "Cache construction takes seconds; once the cache is no longer in use it is automatically cleared, usually within a few hours to a few days. Cache hits are best-effort and not guaranteed.",
  DEEPSEEK_KV_CACHE_URL,
);

const DEEPSEEK_BATCH_ABSENT = absent(
  DEEPSEEK_PRICING_URL,
  "No batch API or batch discount is listed in DeepSeek's official API docs or pricing page (checked 2026-12-21).",
);

const GROQ_MODELS_URL = "https://console.groq.com/docs/models";
const GROQ_PROMPT_CACHING_URL = "https://console.groq.com/docs/prompt-caching";
const GROQ_BATCH_URL = "https://console.groq.com/docs/batch";
const GROQ_LLAMA_PROMPT_GUARD_2_22M_MODEL_URL =
  "https://console.groq.com/docs/model/meta-llama/llama-prompt-guard-2-22m";
const GROQ_LLAMA_PROMPT_GUARD_2_86M_MODEL_URL =
  "https://console.groq.com/docs/model/meta-llama/llama-prompt-guard-2-86m";

const GROQ_PROMPT_GUARD_CACHED_INPUT_READ = absent(
  GROQ_PROMPT_CACHING_URL,
  "Prompt caching is currently supported only for openai/gpt-oss-20b, openai/gpt-oss-120b and openai/gpt-oss-safeguard-20b; Llama Prompt Guard 2 models are not listed. Where supported, cached input tokens receive a 50% discount with no additional fees.",
);

const GROQ_PROMPT_GUARD_CACHE_WRITE = absent(
  GROQ_PROMPT_CACHING_URL,
  "Prompt caching is provided at no additional cost, and is not listed as supported for Llama Prompt Guard 2 models.",
);

const GROQ_PROMPT_GUARD_CACHE_STORAGE = absent(
  GROQ_PROMPT_CACHING_URL,
  "Prompt caching is provided at no additional cost and cached data expires automatically in volatile memory; caching is not listed as supported for Llama Prompt Guard 2 models.",
);

const GROQ_PROMPT_GUARD_MIN_CACHEABLE_PREFIX = absent(
  GROQ_PROMPT_CACHING_URL,
  "Docs state minimum cacheable prompt length varies by model from 128 to 1024 tokens, but no per-model minimum is listed and prompt caching is not supported for Llama Prompt Guard 2 models.",
);

const GROQ_PROMPT_GUARD_CACHE_TTL = absent(
  GROQ_PROMPT_CACHING_URL,
  "Cached data automatically expires after 2 hours without use, but prompt caching is not listed as supported for Llama Prompt Guard 2 models.",
);

const GROQ_PROMPT_GUARD_BATCH_INPUT = absent(
  GROQ_BATCH_URL,
  "The Batch API model availability table lists openai/gpt-oss-20b, openai/gpt-oss-120b, llama-3.3-70b-versatile, llama-3.1-8b-instant, meta-llama/llama-guard-4-12b and Whisper models; Llama Prompt Guard 2 is not listed.",
);

const GROQ_PROMPT_GUARD_BATCH_OUTPUT = absent(
  GROQ_BATCH_URL,
  "The Batch API model availability table does not include Llama Prompt Guard 2 models.",
);

const GROQ_PROMPT_GUARD_BATCH_NOTE = `Batch API lists a 50% cost discount compared to synchronous API pricing, does not stack with prompt caching discounts, and gives no per-model batch dollar rates (${GROQ_BATCH_URL}, checked 2026-12-21); Llama Prompt Guard 2 is not in the Batch API model availability table.`;

export const pricingCatalog: PricingCatalog = {
  checkedOn: CHECKED_ON,
  providers: [
    {
      provider: "OpenAI",
      models: [
        {
          id: "openai-gpt-6-3-astra",
          name: "GPT-6.3 Astra",
          contextWindow: count(
            1_050_000,
            "https://developers.openai.com/api/docs/models/gpt-6.3-astra",
          ),
          input: price(8, OPENAI_PRICING_URL),
          output: price(40, OPENAI_PRICING_URL),
          cachedInputRead: price(0.4, OPENAI_PRICING_URL),
          cacheWrite: price(
            10,
            OPENAI_PRICING_URL,
            "Default 30-minute cache-write rate; a 12-hour cache write is listed at $20.00 per 1M tokens.",
          ),
          cacheStoragePer1MTokenHour: OPENAI_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            1024,
            OPENAI_CACHING_URL,
            "Minimum cacheable prefix is 1,024 visible input tokens for GPT-5.6 and later.",
          ),
          cacheTtl: OPENAI_CACHE_TTL,
          batchInput: price(4, OPENAI_PRICING_URL),
          batchOutput: price(20, OPENAI_PRICING_URL),
          batchDiscountNote:
            "Batch API rates are 50% below Standard short-context rates; the Batch pricing table lists batch cached-input and cache-write rates. Flex processing is not supported for this model.",
          longContextNote:
            "Above 272,000 input tokens, long-context rates apply to the entire request: input $16.00, cached input $0.80, output $60.00, 30m cache write $20.00 and 12h cache write $40.00 per 1M tokens. This slice models Standard short-context rates only.",
        },
        {
          id: "openai-gpt-6-2-sol",
          name: "GPT-6.2 Sol",
          contextWindow: count(
            1_050_000,
            "https://developers.openai.com/api/docs/models/gpt-6.2-sol",
          ),
          input: price(2, OPENAI_PRICING_URL),
          output: price(10, OPENAI_PRICING_URL),
          cachedInputRead: price(0.1, OPENAI_PRICING_URL),
          cacheWrite: price(
            2.5,
            OPENAI_PRICING_URL,
            "Default 30-minute cache-write rate; a 12-hour cache write is listed at $5.00 per 1M tokens.",
          ),
          cacheStoragePer1MTokenHour: OPENAI_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            1024,
            OPENAI_CACHING_URL,
            "Minimum cacheable prefix is 1,024 visible input tokens for GPT-5.6 and later.",
          ),
          cacheTtl: OPENAI_CACHE_TTL,
          batchInput: price(1, OPENAI_PRICING_URL),
          batchOutput: price(5, OPENAI_PRICING_URL),
          batchDiscountNote:
            "Batch API rates are 50% below Standard short-context rates; the Batch pricing table lists batch cached-input and cache-write rates. Flex processing is not supported for this model.",
          longContextNote:
            "Above 272,000 input tokens, long-context rates apply to the entire request: input $4.00, cached input $0.20, output $15.00, 30m cache write $5.00 and 12h cache write $10.00 per 1M tokens. This slice models Standard short-context rates only.",
        },
        {
          id: "openai-gpt-6-luna",
          name: "GPT-6 Luna",
          contextWindow: count(
            1_050_000,
            "https://developers.openai.com/api/docs/models/gpt-6-luna",
          ),
          input: price(0.1, OPENAI_PRICING_URL),
          output: price(0.5, OPENAI_PRICING_URL),
          cachedInputRead: price(0.01, OPENAI_PRICING_URL),
          cacheWrite: price(
            0.125,
            OPENAI_PRICING_URL,
            "Default 30-minute cache-write rate; a 12-hour cache write is listed at $0.25 per 1M tokens.",
          ),
          cacheStoragePer1MTokenHour: OPENAI_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            1024,
            OPENAI_CACHING_URL,
            "Minimum cacheable prefix is 1,024 visible input tokens for GPT-5.6 and later.",
          ),
          cacheTtl: OPENAI_CACHE_TTL,
          batchInput: price(0.05, OPENAI_PRICING_URL),
          batchOutput: price(0.25, OPENAI_PRICING_URL),
          batchDiscountNote:
            "Batch rates are 50% of Standard short-context rates; the Batch pricing table lists batch cached-input and cache-write rates.",
          longContextNote:
            "Above 272,000 input tokens, long-context rates apply to the entire request: input $0.20, cached input $0.02, output $0.75, 30m cache write $0.25 and 12h cache write $0.50 per 1M tokens. This slice models Standard short-context rates only.",
        },
      ],
    },
    {
      provider: "Anthropic",
      models: [
        {
          id: "anthropic-claude-fable-5-2",
          name: "Claude Fable 5.2",
          contextWindow: count(
            1_000_000,
            "https://platform.claude.com/docs/en/models/fable-5-2/overview",
            "Model page states 1M tokens.",
          ),
          input: price(8, ANTHROPIC_PRICING_URL),
          output: price(40, ANTHROPIC_PRICING_URL),
          cachedInputRead: price(
            0.2,
            ANTHROPIC_PRICING_URL,
            "Cache hits and refreshes; 0.025x base input price.",
          ),
          cacheWrite: price(
            10,
            ANTHROPIC_PRICING_URL,
            "5-minute cache write; 1-hour cache write is $16 per MTok (2x base input price).",
          ),
          cacheStoragePer1MTokenHour: ANTHROPIC_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            512,
            ANTHROPIC_PROMPT_CACHING_URL,
            "Minimum cacheable prompt length for Claude Fable 5.2, Claude Sonnet 5.5 and Claude Haiku 5.5 is 512 tokens.",
          ),
          cacheTtl: ANTHROPIC_CACHE_TTL,
          batchInput: price(4, ANTHROPIC_PRICING_URL),
          batchOutput: price(20, ANTHROPIC_PRICING_URL),
          batchDiscountNote:
            "Batch API offers a 50 percent discount on both input and output tokens; listed batch rates are $4 input / $20 output per MTok.",
        },
        {
          id: "anthropic-claude-sonnet-5-5",
          name: "Claude Sonnet 5.5",
          contextWindow: count(
            1_000_000,
            "https://platform.claude.com/docs/en/models/sonnet-5-5/overview",
            "Model page states 1M tokens.",
          ),
          input: price(2, ANTHROPIC_PRICING_URL),
          output: price(10, ANTHROPIC_PRICING_URL),
          cachedInputRead: price(
            0.1,
            ANTHROPIC_PRICING_URL,
            "Cache hits and refreshes; 0.05x base input price.",
          ),
          cacheWrite: price(
            2.5,
            ANTHROPIC_PRICING_URL,
            "5-minute cache write; 1-hour cache write is $4 per MTok (2x base input price).",
          ),
          cacheStoragePer1MTokenHour: ANTHROPIC_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            512,
            ANTHROPIC_PROMPT_CACHING_URL,
            "Minimum cacheable prompt length for Claude Fable 5.2, Claude Sonnet 5.5 and Claude Haiku 5.5 is 512 tokens.",
          ),
          cacheTtl: ANTHROPIC_CACHE_TTL,
          batchInput: price(1, ANTHROPIC_PRICING_URL),
          batchOutput: price(5, ANTHROPIC_PRICING_URL),
          batchDiscountNote:
            "Batch API offers a 50 percent discount on both input and output tokens; listed batch rates are $1 input / $5 output per MTok.",
        },
        {
          id: "anthropic-claude-haiku-5-5",
          name: "Claude Haiku 5.5",
          contextWindow: count(
            1_000_000,
            "https://platform.claude.com/docs/en/models/haiku-5-5/overview",
            "Model page states 1M tokens.",
          ),
          input: price(0.1, ANTHROPIC_PRICING_URL),
          output: price(0.5, ANTHROPIC_PRICING_URL),
          cachedInputRead: price(
            0.01,
            ANTHROPIC_PRICING_URL,
            "Cache hits and refreshes for prompts up to 100,000 tokens; $0.05 per MTok for prompts over 100,000 tokens.",
          ),
          cacheWrite: price(
            0.125,
            ANTHROPIC_PRICING_URL,
            "5-minute cache write for prompts up to 100,000 tokens; 1-hour cache write is $0.20 per MTok, and prompts over 100,000 tokens pay $0.625 (5m) / $1 (1h) per MTok.",
          ),
          cacheStoragePer1MTokenHour: ANTHROPIC_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            512,
            ANTHROPIC_PROMPT_CACHING_URL,
            "Minimum cacheable prompt length for Claude Fable 5.2, Claude Sonnet 5.5 and Claude Haiku 5.5 is 512 tokens.",
          ),
          cacheTtl: ANTHROPIC_CACHE_TTL,
          batchInput: price(0.05, ANTHROPIC_PRICING_URL),
          batchOutput: price(0.25, ANTHROPIC_PRICING_URL),
          batchDiscountNote:
            "Batch API offers a 50 percent discount on both input and output tokens; for prompts up to 100,000 tokens, listed batch rates are $0.05 input / $0.25 output per MTok.",
          longContextNote:
            "Priced by prompt length: prompts over 100,000 tokens pay input $0.50, output $2.50, cache hits $0.05, 5m cache write $0.625 and 1h cache write $1 per MTok; batch over 100,000 tokens is $0.25 input / $1.25 output. This slice models the up-to-100,000-token base rates.",
        },
      ],
    },
    {
      provider: "Google (Gemini)",
      models: [
        {
          id: "google-gemini-4-carbon",
          name: "Gemini Carbon",
          contextWindow: count(
            1_048_576,
            "https://ai.google.dev/gemini-api/docs/models/gemini-4-carbon",
            "Unified input and output token limit of 1,048,576 tokens.",
          ),
          input: price(4, GOOGLE_PRICING_URL),
          output: price(20, GOOGLE_PRICING_URL),
          cachedInputRead: price(
            0.2,
            GOOGLE_PRICING_URL,
            "Implicit caching only; explicit caching is not supported.",
          ),
          cacheWrite: absent(
            GOOGLE_PRICING_URL,
            "Implicit caching only (explicit caching is not supported); no cache-write surcharge today. Starting January 12, 2027, cache writes on all Gemini 4 models cost 1.25x the base input rate.",
          ),
          cacheStoragePer1MTokenHour: GEMINI_4_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            4096,
            GOOGLE_CACHING_URL,
            "Minimum 4,096 input tokens for implicit caching on Gemini 4 models.",
          ),
          cacheTtl: GEMINI_4_CACHE_TTL,
          batchInput: price(2, GOOGLE_PRICING_URL),
          batchOutput: price(10, GOOGLE_PRICING_URL),
          batchDiscountNote:
            "Batch API (50% cost reduction); pricing page lists Batch input $2.00 and output $10.00 per 1M tokens, with Batch context caching price $0.10 (implicit caching only).",
        },
        {
          id: "google-gemini-helium",
          name: "Gemini Helium",
          contextWindow: count(
            1_048_576,
            "https://ai.google.dev/gemini-api/docs/models/gemini-helium",
            "Unified input and output token limit of 1,048,576 tokens.",
          ),
          input: price(1.5, GOOGLE_PRICING_URL),
          output: price(7.5, GOOGLE_PRICING_URL),
          cachedInputRead: price(
            0.075,
            GOOGLE_PRICING_URL,
            "Implicit caching only; explicit caching is not supported.",
          ),
          cacheWrite: absent(
            GOOGLE_PRICING_URL,
            "Implicit caching only (explicit caching is not supported); no cache-write surcharge today. Starting January 12, 2027, cache writes on all Gemini 4 models cost 1.25x the base input rate.",
          ),
          cacheStoragePer1MTokenHour: GEMINI_4_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            4096,
            GOOGLE_CACHING_URL,
            "Minimum 4,096 input tokens for implicit caching on Gemini 4 models.",
          ),
          cacheTtl: GEMINI_4_CACHE_TTL,
          batchInput: price(0.75, GOOGLE_PRICING_URL),
          batchOutput: price(3.75, GOOGLE_PRICING_URL),
          batchDiscountNote:
            "Batch API (50% cost reduction); pricing page lists Batch input $0.75 and output $3.75 per 1M tokens, with Batch context caching price $0.0375 (implicit caching only).",
        },
        {
          id: "google-gemini-3-5-flash-lite",
          name: "Gemini 3.5 Flash-Lite",
          contextWindow: count(
            1_048_576,
            "https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite",
            "Input token limit is 1,048,576 tokens; output token limit is 65,536 tokens.",
          ),
          input: price(0.3, GOOGLE_PRICING_URL),
          output: price(2.5, GOOGLE_PRICING_URL),
          cachedInputRead: price(
            0.03,
            GOOGLE_PRICING_URL,
            "Context caching price; storage is billed separately at $1.00 per 1,000,000 tokens per hour.",
          ),
          cacheWrite: absent(
            GOOGLE_PRICING_URL,
            "No separate cache-write price is listed on the pricing page; context caching bills cached input tokens at $0.03 per 1M tokens plus $1.00 per 1,000,000 tokens per hour storage.",
          ),
          cacheStoragePer1MTokenHour: price(
            1,
            GOOGLE_PRICING_URL,
            "$1.00 per 1,000,000 tokens per hour (storage price).",
          ),
          minCacheablePrefixTokens: count(
            4096,
            GOOGLE_CACHING_URL,
            "Gemini 3 models require at least 4,096 input tokens for caching; implicit caching is enabled by default on Gemini 2.5 and newer models.",
          ),
          cacheTtl: text(
            "Explicit caching on Gemini 3 and 2.5 models supports a custom TTL with no minimum or maximum bounds; if not set, TTL defaults to 1 hour. Implicit caching is also enabled by default with no guaranteed retention window.",
            GOOGLE_CACHING_URL,
          ),
          batchInput: price(0.15, GOOGLE_PRICING_URL),
          batchOutput: price(1.25, GOOGLE_PRICING_URL),
          batchDiscountNote:
            "Batch API (50% cost reduction); pricing page lists Batch input $0.15 and output $1.25 per 1M tokens, with Batch context caching price $0.015 and storage $1.00 per 1,000,000 tokens per hour.",
        },
      ],
    },
    {
      provider: "Mistral",
      models: [
        {
          id: "mistral-large-4",
          name: "Mistral Large 4",
          contextWindow: count(
            1_000_000,
            MISTRAL_LARGE_4_MODEL_URL,
            "Model page states context window 1M tokens and context size 1M.",
          ),
          input: price(
            0.7,
            MISTRAL_PRICING_URL,
            "Standard rate; the pricing page notes regional inference adds 10%.",
          ),
          output: price(2.1, MISTRAL_PRICING_URL),
          cachedInputRead: price(
            0.07,
            MISTRAL_PRICING_URL,
            "Pricing page explicitly lists cached input at $0.07 per 1M tokens.",
          ),
          cacheWrite: MISTRAL_CACHE_WRITE,
          cacheStoragePer1MTokenHour: MISTRAL_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            64,
            MISTRAL_PROMPT_CACHING_URL,
            "Cache blocks contain 64 tokens; prompts with fewer than 64 tokens don't have cache hits.",
          ),
          batchDiscountNote: MISTRAL_BATCH_DISCOUNT_NOTE,
        },
        {
          id: "mistral-5-flash",
          name: "Mistral 5 Flash",
          contextWindow: count(
            1_000_000,
            MISTRAL_5_FLASH_MODEL_URL,
            "Model page states context window 1M tokens, max input 1M tokens and max output 256K tokens.",
          ),
          input: price(
            0.21,
            MISTRAL_PRICING_URL,
            "Standard rate; the pricing page notes regional inference adds 10%.",
          ),
          output: price(0.6, MISTRAL_PRICING_URL),
          cachedInputRead: price(
            0.025,
            MISTRAL_PRICING_URL,
            "Pricing page explicitly lists cached input at $0.025 per 1M tokens.",
          ),
          cacheWrite: MISTRAL_CACHE_WRITE,
          cacheStoragePer1MTokenHour: MISTRAL_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            64,
            MISTRAL_PROMPT_CACHING_URL,
            "Cache blocks contain 64 tokens; prompts with fewer than 64 tokens don't have cache hits.",
          ),
          batchDiscountNote: MISTRAL_BATCH_DISCOUNT_NOTE,
        },
        {
          id: "mistral-5-nano",
          name: "Mistral 5 Nano",
          contextWindow: count(
            1_000_000,
            MISTRAL_5_NANO_MODEL_URL,
            "Model page states context window 1M tokens, max input 1M tokens and max output 256K tokens.",
          ),
          input: price(
            0.105,
            MISTRAL_PRICING_URL,
            "Standard rate; the pricing page notes regional inference adds 10%.",
          ),
          output: price(0.3, MISTRAL_PRICING_URL),
          cachedInputRead: price(
            0.0125,
            MISTRAL_PRICING_URL,
            "Pricing page explicitly lists cached input at $0.0125 per 1M tokens.",
          ),
          cacheWrite: MISTRAL_CACHE_WRITE,
          cacheStoragePer1MTokenHour: MISTRAL_CACHE_STORAGE,
          minCacheablePrefixTokens: count(
            64,
            MISTRAL_PROMPT_CACHING_URL,
            "Cache blocks contain 64 tokens; prompts with fewer than 64 tokens don't have cache hits.",
          ),
          batchDiscountNote: MISTRAL_BATCH_DISCOUNT_NOTE,
        },
      ],
    },
    {
      provider: "DeepSeek",
      models: [
        {
          id: "deepseek-flash",
          name: "deepseek-flash",
          contextWindow: count(
            1_000_000,
            DEEPSEEK_PRICING_URL,
            "Pricing page states context length 1M tokens and maximum output 384K tokens; model version DeepSeek-V4.1-Flash-1214.",
          ),
          input: price(
            0.3,
            DEEPSEEK_PRICING_URL,
            "Peak cache-miss input rate; the pricing page states off-peak rates are half of peak rates and lists $0.15 per 1M tokens off-peak. Peak hours are 01:00-04:00 and 06:00-10:00 UTC Monday-Friday excluding Chinese public holidays; all other hours are off-peak, including weekends and Chinese public holidays in full.",
          ),
          output: price(
            1.2,
            DEEPSEEK_PRICING_URL,
            "Peak output rate; off-peak output is listed at $0.6 per 1M tokens.",
          ),
          cachedInputRead: price(
            0.006,
            DEEPSEEK_PRICING_URL,
            "Peak cache-hit input rate; off-peak cache-hit input is listed at $0.003 per 1M tokens.",
          ),
          cacheWrite: DEEPSEEK_CACHE_WRITE,
          cacheStoragePer1MTokenHour: DEEPSEEK_CACHE_STORAGE,
          cacheTtl: DEEPSEEK_CACHE_TTL,
          batchInput: DEEPSEEK_BATCH_ABSENT,
          batchOutput: DEEPSEEK_BATCH_ABSENT,
        },
        {
          id: "deepseek-v4-pro",
          name: "deepseek-v4-pro",
          contextWindow: count(
            1_000_000,
            DEEPSEEK_PRICING_URL,
            "Pricing page states context length 1M tokens and maximum output 384K tokens; model version DeepSeek-V4-Pro-0813.",
          ),
          input: price(
            1.32,
            DEEPSEEK_PRICING_URL,
            "Peak cache-miss input rate; the pricing page states off-peak rates are half of peak rates and lists $0.66 per 1M tokens off-peak. Peak hours are 01:00-04:00 and 06:00-10:00 UTC Monday-Friday excluding Chinese public holidays; all other hours are off-peak, including weekends and Chinese public holidays in full.",
          ),
          output: price(
            3.96,
            DEEPSEEK_PRICING_URL,
            "Peak output rate; off-peak output is listed at $1.98 per 1M tokens.",
          ),
          cachedInputRead: price(
            0.044,
            DEEPSEEK_PRICING_URL,
            "Peak cache-hit input rate; off-peak cache-hit input is listed at $0.022 per 1M tokens.",
          ),
          cacheWrite: DEEPSEEK_CACHE_WRITE,
          cacheStoragePer1MTokenHour: DEEPSEEK_CACHE_STORAGE,
          cacheTtl: DEEPSEEK_CACHE_TTL,
          batchInput: DEEPSEEK_BATCH_ABSENT,
          batchOutput: DEEPSEEK_BATCH_ABSENT,
        },
      ],
    },
    {
      provider: "Llama on Groq",
      models: [
        {
          id: "groq-llama-prompt-guard-2-22m",
          name: "Llama Prompt Guard 2 22M",
          contextWindow: count(
            512,
            GROQ_LLAMA_PROMPT_GUARD_2_22M_MODEL_URL,
            "Preview model; model page lists context window 512 tokens and max output tokens 512.",
          ),
          input: price(
            0.03,
            GROQ_MODELS_URL,
            "Preview model; price per 1M tokens. API model ID meta-llama/llama-prompt-guard-2-22m.",
          ),
          output: price(0.03, GROQ_MODELS_URL, "Preview model; price per 1M tokens."),
          cachedInputRead: GROQ_PROMPT_GUARD_CACHED_INPUT_READ,
          cacheWrite: GROQ_PROMPT_GUARD_CACHE_WRITE,
          cacheStoragePer1MTokenHour: GROQ_PROMPT_GUARD_CACHE_STORAGE,
          minCacheablePrefixTokens: GROQ_PROMPT_GUARD_MIN_CACHEABLE_PREFIX,
          cacheTtl: GROQ_PROMPT_GUARD_CACHE_TTL,
          batchInput: GROQ_PROMPT_GUARD_BATCH_INPUT,
          batchOutput: GROQ_PROMPT_GUARD_BATCH_OUTPUT,
          batchDiscountNote: GROQ_PROMPT_GUARD_BATCH_NOTE,
        },
        {
          id: "groq-llama-prompt-guard-2-86m",
          name: "Llama Prompt Guard 2 86M",
          contextWindow: count(
            512,
            GROQ_LLAMA_PROMPT_GUARD_2_86M_MODEL_URL,
            "Preview model; model page lists context window 512 tokens and max output tokens 512.",
          ),
          input: price(
            0.04,
            GROQ_MODELS_URL,
            "Preview model; price per 1M tokens. API model ID meta-llama/llama-prompt-guard-2-86m.",
          ),
          output: price(0.04, GROQ_MODELS_URL, "Preview model; price per 1M tokens."),
          cachedInputRead: GROQ_PROMPT_GUARD_CACHED_INPUT_READ,
          cacheWrite: GROQ_PROMPT_GUARD_CACHE_WRITE,
          cacheStoragePer1MTokenHour: GROQ_PROMPT_GUARD_CACHE_STORAGE,
          minCacheablePrefixTokens: GROQ_PROMPT_GUARD_MIN_CACHEABLE_PREFIX,
          cacheTtl: GROQ_PROMPT_GUARD_CACHE_TTL,
          batchInput: GROQ_PROMPT_GUARD_BATCH_INPUT,
          batchOutput: GROQ_PROMPT_GUARD_BATCH_OUTPUT,
          batchDiscountNote: GROQ_PROMPT_GUARD_BATCH_NOTE,
        },
      ],
    },
  ],
};
