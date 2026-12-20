import {
  OFFICIAL_DOMAINS,
  pricingCatalog,
  type ModelEntry,
  type PricingCatalog,
  type ProviderName,
} from "../src/data/pricing";

const EXPECTED_PROVIDERS: ProviderName[] = [
  "OpenAI",
  "Anthropic",
  "Google (Gemini)",
  "Mistral",
  "DeepSeek",
  "Llama on Groq",
];

const SOURCED_OPTIONAL_FIELDS = [
  "cachedInputRead",
  "cacheWrite",
  "cacheStoragePer1MTokenHour",
  "minCacheablePrefixTokens",
  "cacheTtl",
  "batchInput",
  "batchOutput",
] as const;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function localToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = ISO_DATE_PATTERN.exec(value);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedDomain(entry: string): string {
  return entry
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

function isAllowedHost(host: string, provider: ProviderName): boolean {
  const domains = OFFICIAL_DOMAINS[provider];
  if (!Array.isArray(domains)) return false;
  const normalizedHost = host.toLowerCase();
  return domains.some((entry) => {
    const domain = normalizedDomain(entry);
    return (
      domain.length > 0 &&
      (normalizedHost === domain || normalizedHost.endsWith(`.${domain}`))
    );
  });
}

function validateSourceUrl(
  value: unknown,
  provider: ProviderName,
  location: string,
  errors: string[],
): void {
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${location}: missing sourceUrl`);
    return;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    errors.push(`${location}: invalid sourceUrl "${value}"`);
    return;
  }

  if (url.protocol !== "https:") {
    errors.push(`${location}: sourceUrl must use https ("${value}")`);
  }

  if (!isAllowedHost(url.hostname, provider)) {
    errors.push(
      `${location}: sourceUrl host "${url.hostname}" is not on the ${provider} allowlist (${(OFFICIAL_DOMAINS[provider] ?? []).join(", ")})`,
    );
  }
}

function validateSourcedMeta(
  fact: Record<string, unknown>,
  provider: ProviderName,
  location: string,
  today: string,
  errors: string[],
): void {
  validateSourceUrl(fact.sourceUrl, provider, location, errors);

  if (!isValidIsoDate(fact.checkedOn)) {
    errors.push(
      `${location}: checkedOn must be a valid YYYY-MM-DD date (got ${JSON.stringify(fact.checkedOn)})`,
    );
  } else if (fact.checkedOn > today) {
    errors.push(
      `${location}: checkedOn ${fact.checkedOn} is in the future (today is ${today})`,
    );
  }
}

function validatePrice(
  value: unknown,
  provider: ProviderName,
  location: string,
  today: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${location}: missing price`);
    return;
  }
  if (
    typeof value.usdPer1M !== "number" ||
    !Number.isFinite(value.usdPer1M) ||
    value.usdPer1M < 0
  ) {
    errors.push(`${location}: missing valid usdPer1M price`);
  }
  validateSourcedMeta(value, provider, location, today, errors);
}

function validateOptionalFact(
  value: unknown,
  provider: ProviderName,
  location: string,
  today: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${location}: expected a sourced fact object`);
    return;
  }

  validateSourcedMeta(value, provider, location, today, errors);

  if (value.notOffered === true) return;

  if ("usdPer1M" in value) {
    if (
      typeof value.usdPer1M !== "number" ||
      !Number.isFinite(value.usdPer1M) ||
      value.usdPer1M < 0
    ) {
      errors.push(`${location}: missing valid usdPer1M price`);
    }
    return;
  }

  if ("tokens" in value) {
    if (
      typeof value.tokens !== "number" ||
      !Number.isInteger(value.tokens) ||
      value.tokens <= 0
    ) {
      errors.push(`${location}: missing valid token count`);
    }
    return;
  }

  if ("text" in value) {
    if (typeof value.text !== "string" || value.text.trim() === "") {
      errors.push(`${location}: missing text fact`);
    }
    return;
  }

  errors.push(`${location}: unrecognized sourced fact shape`);
}

function validateContextWindow(
  value: unknown,
  provider: ProviderName,
  location: string,
  today: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${location}: missing contextWindow`);
    return;
  }
  if (
    typeof value.tokens !== "number" ||
    !Number.isInteger(value.tokens) ||
    value.tokens <= 0
  ) {
    errors.push(`${location}: missing valid contextWindow token count`);
  }
  validateSourcedMeta(value, provider, location, today, errors);
}

function validateModel(
  model: ModelEntry,
  provider: ProviderName,
  today: string,
  errors: string[],
): void {
  const label = `${provider} / ${model?.id ?? "(missing id)"}`;

  if (!isRecord(model)) {
    errors.push(`${provider}: model entry is not an object`);
    return;
  }
  if (typeof model.id !== "string" || model.id.trim() === "") {
    errors.push(`${provider}: model is missing id`);
  }
  if (typeof model.name !== "string" || model.name.trim() === "") {
    errors.push(`${label}: model is missing name`);
  }

  validatePrice(model.input, provider, `${label}.input`, today, errors);
  validatePrice(model.output, provider, `${label}.output`, today, errors);
  validateContextWindow(
    model.contextWindow,
    provider,
    `${label}.contextWindow`,
    today,
    errors,
  );

  for (const field of SOURCED_OPTIONAL_FIELDS) {
    const value = model[field];
    if (value === undefined) continue;
    validateOptionalFact(value, provider, `${label}.${field}`, today, errors);
  }
}

function validateCatalog(catalog: PricingCatalog, errors: string[]): void {
  const today = localToday();

  if (!isRecord(catalog)) {
    errors.push("pricingCatalog is missing or not an object");
    return;
  }

  if (!isValidIsoDate(catalog.checkedOn)) {
    errors.push(
      `catalog.checkedOn must be a valid YYYY-MM-DD date (got ${JSON.stringify(catalog.checkedOn)})`,
    );
  } else if (catalog.checkedOn > today) {
    errors.push(
      `catalog.checkedOn ${catalog.checkedOn} is in the future (today is ${today})`,
    );
  }

  for (const provider of EXPECTED_PROVIDERS) {
    const domains = OFFICIAL_DOMAINS[provider];
    if (!Array.isArray(domains) || domains.length === 0) {
      errors.push(
        `OFFICIAL_DOMAINS is missing an allowlist for provider "${provider}"`,
      );
    } else if (domains.some((domain) => !/^[a-z0-9.-]+$/i.test(domain))) {
      errors.push(
        `OFFICIAL_DOMAINS entry for "${provider}" must be a bare host suffix (${domains.join(", ")})`,
      );
    }
  }

  if (!Array.isArray(catalog.providers)) {
    errors.push("catalog.providers is missing or not an array");
    return;
  }

  const seenProviders = new Set<string>();

  for (const providerEntry of catalog.providers) {
    if (!isRecord(providerEntry)) {
      errors.push("catalog.providers contains a non-object entry");
      continue;
    }

    const provider = providerEntry.provider as ProviderName;
    if (!EXPECTED_PROVIDERS.includes(provider)) {
      errors.push(`Unexpected provider "${String(provider)}" in catalog`);
    }
    if (seenProviders.has(provider)) {
      errors.push(`Duplicate provider "${String(provider)}" in catalog`);
    }
    seenProviders.add(provider);

    if (!Array.isArray(providerEntry.models) || providerEntry.models.length === 0) {
      errors.push(`Provider "${String(provider)}" has zero models`);
      continue;
    }

    for (const model of providerEntry.models) {
      validateModel(model, provider, today, errors);
    }
  }

  for (const expected of EXPECTED_PROVIDERS) {
    if (!seenProviders.has(expected)) {
      errors.push(`Missing provider "${expected}" from catalog`);
    }
  }
}

const errors: string[] = [];
validateCatalog(pricingCatalog, errors);

if (errors.length > 0) {
  console.error(`Pricing catalog check failed (${errors.length} issue(s)):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exitCode = 1;
} else {
  const summary = EXPECTED_PROVIDERS.map((provider) => {
    const entry = pricingCatalog.providers.find(
      (candidate) => candidate.provider === provider,
    );
    return `${provider}: ${entry?.models.length ?? 0}`;
  }).join(", ");
  console.log(
    `Pricing catalog check passed: 6 providers, ${pricingCatalog.providers.reduce(
      (total, entry) => total + entry.models.length,
      0,
    )} models`,
  );
  console.log(summary);
}
