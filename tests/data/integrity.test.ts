import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  OFFICIAL_DOMAINS,
  pricingCatalog,
  type ModelEntry,
  type ProviderName,
} from "../../src/data/pricing";
import {
  tiers,
  type TaskType,
  type Tier,
} from "../../src/data/tiers";
import {
  buildModelTiers,
  buildPricingSources,
} from "../../scripts/gen-docs-core";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const EXPECTED_PROVIDERS: ProviderName[] = [
  "OpenAI",
  "Anthropic",
  "Google (Gemini)",
  "Mistral",
  "DeepSeek",
  "Llama on Groq",
];

const TASK_TYPES: TaskType[] = [
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic-multi-step",
];

const TIERS: Tier[] = [1, 2, 3, null];

const OPTIONAL_FACT_FIELDS = [
  "cachedInputRead",
  "cacheWrite",
  "cacheStoragePer1MTokenHour",
  "minCacheablePrefixTokens",
  "cacheTtl",
  "batchInput",
  "batchOutput",
] as const satisfies readonly (keyof ModelEntry)[];

const now = new Date();
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeDomain(entry: string): string {
  return entry
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

function isOfficialHost(hostname: string, provider: ProviderName): boolean {
  const normalizedHost = hostname.toLowerCase();
  return OFFICIAL_DOMAINS[provider].some((entry) => {
    const domain = normalizeDomain(entry);
    return (
      domain.length > 0 &&
      (normalizedHost === domain || normalizedHost.endsWith(`.${domain}`))
    );
  });
}

function expectSourcedFact(
  value: unknown,
  provider: ProviderName,
  location: string,
): void {
  expect(value, location).not.toBeNull();
  expect(typeof value, `${location} must be an object`).toBe("object");
  const fact = value as Record<string, unknown>;

  expect(typeof fact.sourceUrl, `${location}.sourceUrl`).toBe("string");
  const sourceUrl = fact.sourceUrl as string;
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new Error(`${location}: invalid sourceUrl "${sourceUrl}"`);
  }
  expect(url.protocol, `${location}.sourceUrl protocol`).toBe("https:");
  expect(
    isOfficialHost(url.hostname, provider),
    `${location}.sourceUrl host "${url.hostname}" must be on ${provider}'s OFFICIAL_DOMAINS`,
  ).toBe(true);

  expect(isValidIsoDate(fact.checkedOn), `${location}.checkedOn`).toBe(true);
  expect(
    (fact.checkedOn as string) <= TODAY,
    `${location}.checkedOn must not be in the future (today is ${TODAY})`,
  ).toBe(true);

  if (fact.notOffered === true) {
    return;
  }

  if ("usdPer1M" in fact) {
    expect(typeof fact.usdPer1M, `${location}.usdPer1M`).toBe("number");
    expect(Number.isFinite(fact.usdPer1M), `${location}.usdPer1M`).toBe(true);
    expect(fact.usdPer1M as number).toBeGreaterThanOrEqual(0);
    return;
  }

  if ("tokens" in fact) {
    expect(typeof fact.tokens, `${location}.tokens`).toBe("number");
    expect(Number.isInteger(fact.tokens), `${location}.tokens`).toBe(true);
    expect(fact.tokens as number).toBeGreaterThan(0);
    return;
  }

  if ("text" in fact) {
    expect(typeof fact.text, `${location}.text`).toBe("string");
    expect((fact.text as string).trim().length).toBeGreaterThan(0);
    return;
  }

  throw new Error(`${location}: unrecognized sourced fact shape`);
}

function collectTestFiles(directory: string): string[] {
  const skipDirectories = new Set([
    "node_modules",
    ".next",
    ".git",
    "out",
    "build",
  ]);
  const found: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipDirectories.has(entry.name)) {
        found.push(...collectTestFiles(path.join(directory, entry.name)));
      }
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".test.ts")) {
      found.push(
        path
          .relative(REPO_ROOT, path.join(directory, entry.name))
          .split(path.sep)
          .join("/"),
      );
    }
  }

  return found;
}

describe("pricing and tier data integrity", () => {
  it("sources every price and capability fact from an official https URL with a valid non-future date", () => {
    expect(isValidIsoDate(pricingCatalog.checkedOn)).toBe(true);
    expect(pricingCatalog.checkedOn <= TODAY).toBe(true);

    for (const provider of pricingCatalog.providers) {
      expect(OFFICIAL_DOMAINS[provider.provider]?.length).toBeGreaterThan(0);

      for (const model of provider.models) {
        const label = `${provider.provider} / ${model.id}`;
        expectSourcedFact(model.contextWindow, provider.provider, `${label}.contextWindow`);
        expectSourcedFact(model.input, provider.provider, `${label}.input`);
        expectSourcedFact(model.output, provider.provider, `${label}.output`);
        expect("usdPer1M" in model.input).toBe(true);
        expect("usdPer1M" in model.output).toBe(true);

        for (const field of OPTIONAL_FACT_FIELDS) {
          const value = model[field];
          if (value === undefined) continue;
          expectSourcedFact(value, provider.provider, `${label}.${field}`);
        }
      }
    }
  });

  it("includes all six providers and at least one model for each", () => {
    expect(pricingCatalog.providers).toHaveLength(EXPECTED_PROVIDERS.length);

    const seen = new Set<ProviderName>();
    const modelIds = new Set<string>();

    for (const provider of pricingCatalog.providers) {
      expect(EXPECTED_PROVIDERS).toContain(provider.provider);
      expect(seen.has(provider.provider)).toBe(false);
      seen.add(provider.provider);
      expect(provider.models.length).toBeGreaterThan(0);

      for (const model of provider.models) {
        expect(model.id.trim().length).toBeGreaterThan(0);
        expect(model.name.trim().length).toBeGreaterThan(0);
        expect(modelIds.has(model.id)).toBe(false);
        modelIds.add(model.id);
      }
    }

    for (const provider of EXPECTED_PROVIDERS) {
      expect(seen.has(provider)).toBe(true);
    }
  });

  it("gives every tier placement either a dated https source or a judgment note", () => {
    const catalogModelIds = new Set(
      pricingCatalog.providers.flatMap((provider) =>
        provider.models.map((model) => model.id),
      ),
    );

    for (const placement of tiers) {
      expect(catalogModelIds.has(placement.modelId)).toBe(true);
      expect(TASK_TYPES).toContain(placement.task);
      expect(TIERS).toContain(placement.tier);

      if (placement.source !== undefined) {
        expect(placement.judgment).toBeUndefined();
        expect(placement.source.url).toMatch(/^https:\/\//);
        expect(isValidIsoDate(placement.source.checkedOn)).toBe(true);
        expect(placement.source.checkedOn <= TODAY).toBe(true);
      } else {
        expect(placement.judgment?.trim().length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the committed generated docs equal to the generator output", () => {
    const normalize = (content: string) => content.replace(/\r\n/g, "\n");

    const pricingDoc = normalize(
      readFileSync(path.join(REPO_ROOT, "PRICING_SOURCES.md"), "utf8"),
    );
    const tiersDoc = normalize(
      readFileSync(path.join(REPO_ROOT, "MODEL_TIERS.md"), "utf8"),
    );

    expect(pricingDoc).toBe(buildPricingSources());
    expect(tiersDoc).toBe(buildModelTiers());
  });

  it("lists every *.test.ts file in TESTS.md", () => {
    const testsDoc = readFileSync(path.join(REPO_ROOT, "TESTS.md"), "utf8");
    const testFiles = collectTestFiles(REPO_ROOT).sort();

    expect(testFiles.length).toBeGreaterThan(0);
    for (const file of testFiles) {
      expect(testsDoc).toContain(file);
    }
  });
});
