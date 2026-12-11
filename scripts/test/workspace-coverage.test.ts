import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const REQUIRED_SCRIPTS = ["typecheck", "lint", "test"] as const;
const CANONICAL_TURBO_TASKS = [
  "build",
  "typecheck",
  "lint",
  "//#lint:repo",
  "//#typecheck:scripts",
  "test",
  "//#test:scripts",
  "//#knip",
] as const;

const IGNORED_DIRS = new Set([
  ".everymind",
  ".git",
  ".nsh",
  ".turbo",
  "dist",
  "materials",
  "node_modules",
  "out",
  "references",
  "target",
]);

const TEST_FILE_PATTERN = /\.(?:test|spec)\.[^.]+$/;
const TS_FILE_PATTERN = /\.(?:ts|tsx|mts|cts)$/;

interface PackageJson {
  name?: string;
  scripts?: Record<string, string>;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function walkFiles(
  dir: string,
  predicate: (rel: string) => boolean,
  prefix = "",
): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const nextRel = prefix ? `${prefix}/${entry.name}` : entry.name;
      found.push(...walkFiles(join(dir, entry.name), predicate, nextRel));
    } else if (entry.isFile()) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (predicate(rel)) found.push(rel);
    }
  }
  return found;
}

function listWorkspaces(): Array<{ dir: string; pkg: PackageJson }> {
  const workspaces: Array<{ dir: string; pkg: PackageJson }> = [];
  for (const parent of ["apps", "packages"] as const) {
    const parentAbs = join(ROOT, parent);
    if (!existsSync(parentAbs)) continue;
    for (const entry of readdirSync(parentAbs, { withFileTypes: true }).sort(
      (a, b) => a.name.localeCompare(b.name),
    )) {
      if (!entry.isDirectory()) continue;
      const pkgPath = join(parentAbs, entry.name, "package.json");
      if (!existsSync(pkgPath)) continue;
      workspaces.push({
        dir: `${parent}/${entry.name}`,
        pkg: readJson<PackageJson>(pkgPath),
      });
    }
  }
  return workspaces;
}

function extractTurboCommandTasks(command: string): string[] {
  for (const segment of command.split("&&")) {
    const tokens = segment.trim().split(/\s+/);
    if (tokens[0] === "turbo" && tokens[1] === "run") {
      return tokens
        .slice(2)
        .filter((token) => token.length > 0 && !token.startsWith("-"));
    }
  }
  return [];
}

describe("workspace check coverage contract", () => {
  it("ensures every directory under apps/ and packages/ is a workspace", () => {
    for (const parent of ["apps", "packages"] as const) {
      const parentAbs = join(ROOT, parent);
      if (!existsSync(parentAbs)) continue;
      for (const entry of readdirSync(parentAbs, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        expect(existsSync(join(parentAbs, entry.name, "package.json"))).toBe(
          true,
        );
      }
    }
  });

  it("ensures every workspace defines typecheck, lint, and test", () => {
    const workspaces = listWorkspaces();
    expect(workspaces.length).toBeGreaterThan(0);
    for (const { dir, pkg } of workspaces) {
      for (const script of REQUIRED_SCRIPTS) {
        expect(
          pkg.scripts?.[script],
          `${dir} is missing scripts.${script}`,
        ).toBeTruthy();
      }
    }
  });

  it("ensures every TypeScript workspace runs eslint", () => {
    for (const { dir, pkg } of listWorkspaces()) {
      const absDir = join(ROOT, dir);
      const isTs =
        existsSync(join(absDir, "tsconfig.json")) ||
        walkFiles(absDir, (rel) => TS_FILE_PATTERN.test(rel), dir).length > 0;
      if (!isTs) continue;
      expect(pkg.scripts?.lint ?? "").toMatch(/\beslint\b/);
    }
  });

  it("ensures every test file belongs to a workspace with scripts.test", () => {
    const workspaces = new Map(listWorkspaces().map((w) => [w.dir, w.pkg]));
    for (const parent of ["apps", "packages"] as const) {
      const testFiles = walkFiles(
        join(ROOT, parent),
        (rel) => TEST_FILE_PATTERN.test(basename(rel)),
        parent,
      );
      for (const file of testFiles) {
        const wsDir = file.split("/").slice(0, 2).join("/");
        expect(workspaces.get(wsDir)?.scripts?.test).toBeTruthy();
      }
    }
  });

  it("keeps turbo.json and root package.json synced on canonical tasks", () => {
    const turbo = readJson<{ tasks?: Record<string, unknown> }>(
      join(ROOT, "turbo.json"),
    );
    const rootPkg = readJson<PackageJson>(join(ROOT, "package.json"));
    for (const task of CANONICAL_TURBO_TASKS) {
      expect(turbo.tasks?.[task], `turbo.json missing ${task}`).toBeDefined();
    }
    const expected = [...CANONICAL_TURBO_TASKS].sort();
    expect(
      extractTurboCommandTasks(rootPkg.scripts?.check ?? "").sort(),
    ).toEqual(expected);
    expect(
      extractTurboCommandTasks(
        rootPkg.scripts?.["check:affected"] ?? "",
      ).sort(),
    ).toEqual(expected);
  });

  it("ensures CI workflow invokes the canonical bun run check gate", () => {
    const ciPath = join(ROOT, ".github", "workflows", "ci.yml");
    expect(existsSync(ciPath)).toBe(true);
    const ci = readFileSync(ciPath, "utf8");
    expect(ci).toContain("bun run check");
  });
});
