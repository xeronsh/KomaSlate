// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const TESTS_DIR = resolve(fileURLToPath(new URL(".", import.meta.url)));
const WEB_SRC_DIR = resolve(TESTS_DIR, "..");
const REPO_ROOT = resolve(WEB_SRC_DIR, "../..");
const UI_PRIMITIVES_DIR = join(WEB_SRC_DIR, "components", "ui");

function collectTsxFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (fullPath === UI_PRIMITIVES_DIR) continue;
      results.push(...collectTsxFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function lineNumberAt(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function extractJsxOpeningTag(content: string, startIndex: number): string {
  let braceDepth = 0;
  let quote: string | null = null;
  for (let i = startIndex; i < content.length; i += 1) {
    const ch = content[i];
    const prev = i > 0 ? content[i - 1] : "";
    if (quote) {
      if (ch === quote && prev !== "\\") {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") {
      braceDepth += 1;
      continue;
    }
    if (ch === "}") {
      if (braceDepth > 0) braceDepth -= 1;
      continue;
    }
    if (ch === ">" && braceDepth === 0) {
      return content.slice(startIndex, i + 1);
    }
  }
  return content.slice(startIndex);
}

function extractLucideIconNames(content: string): string[] {
  const names: string[] = [];
  const importRegex = /import\s*\{([\s\S]*?)\}\s*from\s*["']lucide-react["']\s*;?/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(content)) !== null) {
    const specifiers = match[1].split(",");
    for (const raw of specifiers) {
      const cleaned = raw.trim().replace(/^type\s+/, "");
      if (!cleaned) continue;
      const aliasMatch = cleaned.match(/^([A-Za-z0-9_]+)\s+as\s+([A-Za-z0-9_]+)$/);
      names.push(aliasMatch ? aliasMatch[2] : cleaned);
    }
  }
  return names;
}

const TARGET_FILES = [
  ...collectTsxFiles(join(WEB_SRC_DIR, "pages")),
  ...collectTsxFiles(join(WEB_SRC_DIR, "components")),
];

describe("UI/UX Design Contract", () => {
  it("discovers pages and components (excluding components/ui)", () => {
    expect(TARGET_FILES.length).toBeGreaterThan(0);
    const relativeTargets = TARGET_FILES.map((file) => relative(REPO_ROOT, file));
    expect(relativeTargets).toContain("web/src/components/CommandPalette.tsx");
    expect(relativeTargets).toContain("web/src/components/TheaterPreviewModal.tsx");
    for (const file of TARGET_FILES) {
      expect(file.startsWith(UI_PRIMITIVES_DIR)).toBe(false);
    }
  });

  it("bans raw <button> tags in favor of Button primitive", () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const regex = /<button(?:\s|>|\/)/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        violations.push(`${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('bans raw <select> tags and type="range" inputs in favor of Radix Select/Slider', () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const selectRegex = /<select(?:\s|>|\/)/g;
      let match: RegExpExecArray | null;
      while ((match = selectRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (<select>)`,
        );
      }
      const rangeRegex = /type\s*=\s*["']range["']/g;
      while ((match = rangeRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (type="range")`,
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('bans raw visible <input> and <textarea> tags (allows only <input type="file" className="hidden">)', () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const textareaRegex = /<textarea(?:\s|>|\/)/g;
      let match: RegExpExecArray | null;
      while ((match = textareaRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (<textarea>)`,
        );
      }

      const inputRegex = /<input(?:\s|>|\/)/g;
      while ((match = inputRegex.exec(content)) !== null) {
        const tag = extractJsxOpeningTag(content, match.index);
        const isFileInput = /type\s*=\s*["']file["']/.test(tag);
        const isHidden = /className\s*=\s*["'][^"']*\bhidden\b[^"']*["']/.test(tag);
        if (!(isFileInput && isHidden)) {
          violations.push(
            `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (<input>)`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("bans sub-12px font size classes (text-[<12px])", () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const regex = /text-\[(\d+(?:\.\d+)?)px\]/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        if (Number(match[1]) < 12) {
          violations.push(
            `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (${match[0]})`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("bans arbitrary z-index classes (z-[...])", () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const regex = /\bz-\[/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        violations.push(`${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("requires strokeWidth={1.5} on every lucide-react icon usage", () => {
    const violations: string[] = [];
    for (const file of TARGET_FILES) {
      const content = readFileSync(file, "utf8");
      const iconNames = extractLucideIconNames(content);
      for (const iconName of iconNames) {
        const jsxRegex = new RegExp(`<${iconName}(?:\\s|>|\\/)`, "g");
        let match: RegExpExecArray | null;
        while ((match = jsxRegex.exec(content)) !== null) {
          const tag = extractJsxOpeningTag(content, match.index);
          const hasExactStroke = /strokeWidth\s*=\s*\{\s*1\.5\s*\}/.test(tag);
          if (!hasExactStroke) {
            violations.push(
              `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (<${iconName}>)`,
            );
          }
        }
      }

      const anyStrokeRegex = /strokeWidth\s*=\s*(?:\{([^}]+)\}|["']([^"']+)["'])/g;
      let strokeMatch: RegExpExecArray | null;
      while ((strokeMatch = anyStrokeRegex.exec(content)) !== null) {
        const value = (strokeMatch[1] ?? strokeMatch[2] ?? "").trim();
        if (value !== "1.5") {
          violations.push(
            `${relative(REPO_ROOT, file)}:${lineNumberAt(content, strokeMatch.index)} (strokeWidth=${value})`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("verifies DESIGN.md exists and documents required design tokens", () => {
    const designDocPath = join(REPO_ROOT, "DESIGN.md");
    expect(existsSync(designDocPath)).toBe(true);
    const designDoc = readFileSync(designDocPath, "utf8");
    expect(designDoc).toContain("--ks-ground");
    expect(designDoc).toContain("--ks-amber");
    expect(designDoc).toContain("--ks-specular");
    expect(designDoc).toContain("#09090B");
    expect(designDoc).toContain("h-12");
    expect(designDoc).toContain("strokeWidth={1.5}");
    expect(designDoc).toContain("CommandPalette");
  });
});
