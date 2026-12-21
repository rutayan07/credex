import { pricingCatalog } from "../data/pricing";
import type { Tier } from "../data/tiers";
import type { SavingsByLever } from "./engine/types";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const wholePercentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const ENGINE_MONEY_PATTERN =
  /\$(-?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)/g;

const modelNamesById = new Map<string, string>();
for (const provider of pricingCatalog.providers) {
  for (const model of provider.models) {
    modelNamesById.set(model.id, model.name);
  }
}

export function formatCurrency(amount: number): string {
  return usdFormatter.format(amount);
}

export function formatPercent(ratio: number): string {
  return wholePercentFormatter.format(ratio);
}

// Engine sentences carry full-precision dollar amounts for tests and other
// consumers. Format them only at the display boundary without touching the
// underlying engine result.
export function formatEngineMoneyText(text: string): string {
  return text.replace(ENGINE_MONEY_PATTERN, (_match, amount: string) =>
    formatCurrency(Number(amount.replace(/,/g, ""))),
  );
}

export function formatTier(tier: Tier): string {
  return tier === null ? "Unplaced" : `Tier ${tier}`;
}

export function modelDisplayName(modelId: string): string {
  return modelNamesById.get(modelId) ?? modelId;
}

export function sumLeverSavings(savings: SavingsByLever): number {
  return (
    savings.downgrade +
    savings.caching +
    savings.batch +
    savings.routing +
    savings.committedCapacity
  );
}
