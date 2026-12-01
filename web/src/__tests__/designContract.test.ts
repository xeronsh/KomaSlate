// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const TESTS_DIR = resolve(fileURLToPath(new URL(".", import.meta.url)));
const WEB_SRC_DIR = resolve(TESTS_DIR, "..");
const WEB_DIR = resolve(WEB_SRC_DIR, "..");
const REPO_ROOT = resolve(WEB_DIR, "..");
const SERVER_SRC_DIR = join(REPO_ROOT, "server", "src");
const UI_PRIMITIVES_DIR = join(WEB_SRC_DIR, "components", "ui");

function collectAllFiles(dir: string, excludeDir?: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (excludeDir && fullPath === excludeDir) continue;
      results.push(...collectAllFiles(fullPath, excludeDir));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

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

const TARGET_FILES = [
  ...collectTsxFiles(join(WEB_SRC_DIR, "pages")),
  ...collectTsxFiles(join(WEB_SRC_DIR, "components")),
];
const SKELETON_FILE = join(UI_PRIMITIVES_DIR, "Skeleton.tsx");
const CONTRACT_FILES = [...TARGET_FILES, SKELETON_FILE];

describe("UI/UX Design Contract", () => {
  it("discovers pages and components (excluding components/ui) plus Skeleton and workstation components", () => {
    expect(TARGET_FILES.length).toBeGreaterThan(0);
    const relativeTargets = TARGET_FILES.map((file) => relative(REPO_ROOT, file));
    expect(relativeTargets).toContain("web/src/components/CommandPalette.tsx");
    expect(relativeTargets).toContain("web/src/components/TheaterPreviewModal.tsx");
    expect(relativeTargets).toContain("web/src/components/ClapperOverlay.tsx");
    expect(relativeTargets).toContain("web/src/components/CreateProjectDialog.tsx");
    expect(relativeTargets).toContain("web/src/components/MonitorStage.tsx");
    expect(relativeTargets).toContain("web/src/components/FilmstripTrack.tsx");
    expect(relativeTargets).toContain("web/src/components/DockedInspector.tsx");
    expect(existsSync(SKELETON_FILE)).toBe(true);
    for (const file of TARGET_FILES) {
      expect(file.startsWith(UI_PRIMITIVES_DIR)).toBe(false);
    }
  });

  it("bans raw <button> tags in favor of Button primitive", () => {
    const violations: string[] = [];
    for (const file of CONTRACT_FILES) {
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
    for (const file of CONTRACT_FILES) {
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
    for (const file of CONTRACT_FILES) {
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
    for (const file of CONTRACT_FILES) {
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
    for (const file of CONTRACT_FILES) {
      const content = readFileSync(file, "utf8");
      const regex = /\bz-\[/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        violations.push(`${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("enforces Phosphor Icon Library across web/src (zero lucide-react imports and zero strokeWidth attributes)", () => {
    const webSourceFiles = collectAllFiles(WEB_SRC_DIR, TESTS_DIR);
    expect(webSourceFiles.length).toBeGreaterThan(0);
    const relativeWebSources = webSourceFiles.map((file) => relative(REPO_ROOT, file));
    expect(relativeWebSources).toContain("web/src/components/ClapperOverlay.tsx");
    expect(relativeWebSources).toContain("web/src/components/ui/Skeleton.tsx");
    expect(relativeWebSources).toContain("web/src/components/CreateProjectDialog.tsx");
    expect(relativeWebSources).toContain("web/src/components/MonitorStage.tsx");
    expect(relativeWebSources).toContain("web/src/components/FilmstripTrack.tsx");
    expect(relativeWebSources).toContain("web/src/components/DockedInspector.tsx");

    const violations: string[] = [];
    for (const file of webSourceFiles) {
      const content = readFileSync(file, "utf8");
      const lucideRegex = /from\s*["']lucide-react["']|\blucide-react\b/g;
      let match: RegExpExecArray | null;
      while ((match = lucideRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (lucide-react)`,
        );
      }

      const strokeRegex = /\bstrokeWidth\b/g;
      while ((match = strokeRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (strokeWidth)`,
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it("enforces Zero Emojis across web/src/**, server/src/**, DESIGN.md, and README.md", () => {
    const emojiFiles = [
      ...collectAllFiles(WEB_SRC_DIR),
      ...collectAllFiles(SERVER_SRC_DIR),
      join(REPO_ROOT, "DESIGN.md"),
      join(REPO_ROOT, "README.md"),
    ];
    const relativeEmojiFiles = emojiFiles.map((file) => relative(REPO_ROOT, file));
    expect(relativeEmojiFiles).toContain("web/src/components/ClapperOverlay.tsx");
    expect(relativeEmojiFiles).toContain("web/src/components/ui/Skeleton.tsx");
    expect(relativeEmojiFiles).toContain("web/src/components/CreateProjectDialog.tsx");
    expect(relativeEmojiFiles).toContain("web/src/components/MonitorStage.tsx");
    expect(relativeEmojiFiles).toContain("web/src/components/FilmstripTrack.tsx");
    expect(relativeEmojiFiles).toContain("web/src/components/DockedInspector.tsx");
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;
    const violations: string[] = [];

    for (const file of emojiFiles) {
      expect(existsSync(file)).toBe(true);
      const content = readFileSync(file, "utf8");
      let match: RegExpExecArray | null;
      emojiRegex.lastIndex = 0;
      while ((match = emojiRegex.exec(content)) !== null) {
        violations.push(
          `${relative(REPO_ROOT, file)}:${lineNumberAt(content, match.index)} (${match[0]})`,
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it("verifies bespoke brand assets, cinema style thumbnails, and demo frames exist on disk", () => {
    expect(existsSync(join(WEB_DIR, "public", "brand", "komaslate-mark.png"))).toBe(true);
    expect(existsSync(join(WEB_DIR, "public", "favicon.svg"))).toBe(true);
    for (const file of ["cinematic.jpg", "closeup.jpg", "anime.jpg", "noir.jpg"]) {
      expect(existsSync(join(WEB_DIR, "public", "styles", file))).toBe(true);
    }
    for (const file of ["01_alley.jpg", "02_lens.jpg", "03_platform.jpg", "04_counter.jpg"]) {
      expect(existsSync(join(REPO_ROOT, "server", "assets", "demo-frames", file))).toBe(true);
    }
  });

  it("verifies DESIGN.md exists and documents required design tokens, Studio Console, workstation, 4 themes, Skeleton, and Easter egg rules", () => {
    const designDocPath = join(REPO_ROOT, "DESIGN.md");
    expect(existsSync(designDocPath)).toBe(true);
    const designDoc = readFileSync(designDocPath, "utf8");
    expect(designDoc).toContain("--ks-ground");
    expect(designDoc).toContain("--ks-amber");
    expect(designDoc).toContain("--ks-specular");
    expect(designDoc).toContain("#09090B");
    expect(designDoc).toContain("h-12");
    expect(designDoc).toContain("CommandPalette");
    expect(designDoc).toContain("@phosphor-icons/react");
    expect(designDoc).toContain("Geist Variable");
    expect(designDoc).toContain("Geist Mono Variable");
    expect(designDoc).toContain("Instrument Serif");

    // Studio Console & Dual-Mode Monitor/Grid Workstation
    expect(designDoc).toContain("CreateProjectDialog");
    expect(designDoc).toContain("MonitorStage");
    expect(designDoc).toContain("FilmstripTrack");
    expect(designDoc).toContain("DockedInspector");
    expect(designDoc).toContain("w-[228px]");
    expect(designDoc).toContain("h-[156px]");
    expect(designDoc).toContain("w-[348px]");
    expect(designDoc).toContain("/styles/cinematic.jpg");
    expect(designDoc).toContain("monitor");
    expect(designDoc).toContain("grid");

    // 4 Luxury Studio Themes
    expect(designDoc).toContain("obsidian");
    expect(designDoc).toContain("velvet");
    expect(designDoc).toContain("archival");
    expect(designDoc).toContain("industrial");
    expect(designDoc).toContain("komaslate.theme");

    // Skeleton primitives
    expect(designDoc).toContain("Skeleton");
    expect(designDoc).toContain("ProjectCardSkeleton");
    expect(designDoc).toContain("ShotCardSkeleton");
    expect(designDoc).toContain("StudioSkeleton");
    expect(designDoc).toContain(".ks-shimmer");

    // Filmmaker Easter eggs
    expect(designDoc).toContain("ClapperOverlay");
    expect(designDoc).toContain("triggerClapper");
    expect(designDoc).toContain("directorGuides");
    expect(designDoc).toContain("filmStockMode");
    expect(designDoc).toContain(".ks-film-stock");
  });
});
