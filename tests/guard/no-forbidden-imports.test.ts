import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const PURE_DIRECTORIES = ["src/lib/engine", "src/data"];

const FORBIDDEN_MODULE_ROOTS = [
  "openai",
  "anthropic",
  "@anthropic-ai",
  "@google",
  "axios",
  "node-fetch",
  "undici",
  "got",
  "superagent",
];

const FORBIDDEN_EXACT_MODULES = new Set([
  "http",
  "https",
  "dns",
  "net",
  "tls",
  "node:http",
  "node:https",
  "node:http2",
  "node:net",
  "node:tls",
  "node:dns",
]);

const IMPORT_PATTERNS = [
  /\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\bimport\s*["']([^"']+)["']/g,
];

const KEY_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "sk-style API key", pattern: /\bsk-[A-Za-z0-9_-]{8,}/ },
  {
    name: "API key assignment",
    pattern: /\bapi[_-]?key\b\s*[:=]\s*["'][^"']{4,}["']/i,
  },
  {
    name: "bearer token",
    pattern: /\bbearer\s+[A-Za-z0-9._~+/-]{8,}/i,
  },
  { name: "private key block", pattern: /-----BEGIN [A-Z ]+-----/ },
];

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".webp",
  ".woff",
  ".woff2",
  ".ttf",
  ".pdf",
  ".zip",
]);

function listFilesRecursive(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractImportSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  for (const pattern of IMPORT_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      specifiers.push(match[1]);
    }
  }
  return specifiers;
}

function isForbiddenImport(specifier: string): boolean {
  if (FORBIDDEN_EXACT_MODULES.has(specifier)) return true;
  return FORBIDDEN_MODULE_ROOTS.some(
    (root) => specifier === root || specifier.startsWith(`${root}/`),
  );
}

function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
}

describe("guardrails", () => {
  it("keeps engine and data modules free of LLM SDK and network imports", () => {
    const violations: string[] = [];

    for (const directory of PURE_DIRECTORIES) {
      for (const fullPath of listFilesRecursive(
        path.join(REPO_ROOT, directory),
      )) {
        if (!fullPath.endsWith(".ts") && !fullPath.endsWith(".tsx")) continue;
        const relative = path
          .relative(REPO_ROOT, fullPath)
          .split(path.sep)
          .join("/");
        const source = readFileSync(fullPath, "utf8");

        for (const specifier of extractImportSpecifiers(source)) {
          if (isForbiddenImport(specifier)) {
            violations.push(`${relative}: imports ${specifier}`);
          }
        }

        if (/\bfetch\s*\(/.test(source)) {
          violations.push(`${relative}: calls fetch()`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("never introduces the NEXT_PUBLIC_ prefix in src or .env.example", () => {
    const files = [...listFilesRecursive(path.join(REPO_ROOT, "src"))];
    const envExample = path.join(REPO_ROOT, ".env.example");
    if (statSync(envExample).isFile()) {
      files.push(envExample);
    }

    const violations = files
      .filter((fullPath) =>
        readFileSync(fullPath, "utf8").includes("NEXT_PUBLIC_"),
      )
      .map((fullPath) =>
        path.relative(REPO_ROOT, fullPath).split(path.sep).join("/"),
      );

    expect(violations).toEqual([]);
  });

  it("contains no key-like strings in tracked files", () => {
    const findings: string[] = [];

    for (const relative of trackedFiles()) {
      if (BINARY_EXTENSIONS.has(path.extname(relative).toLowerCase())) {
        continue;
      }
      const content = readFileSync(path.join(REPO_ROOT, relative), "utf8");
      for (const { name, pattern } of KEY_PATTERNS) {
        if (pattern.test(content)) {
          findings.push(`${relative}: ${name}`);
        }
      }
    }

    expect(findings).toEqual([]);
  });
});
