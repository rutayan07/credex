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

export interface ModelEntry {
  id: string; // stable slug the engine and zod enum use, e.g. "openai-gpt-5"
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
  ],
};
