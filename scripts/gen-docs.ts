import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildModelTiers, buildPricingSources } from "./gen-docs-core";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function writeDoc(fileName: string, content: string): void {
  writeFileSync(path.join(REPO_ROOT, fileName), content, "utf8");
  const lineCount = content.endsWith("\n")
    ? content.split("\n").length - 1
    : content.split("\n").length;
  console.log(`${fileName}: wrote ${lineCount} lines`);
}

writeDoc("PRICING_SOURCES.md", buildPricingSources());
writeDoc("MODEL_TIERS.md", buildModelTiers());
