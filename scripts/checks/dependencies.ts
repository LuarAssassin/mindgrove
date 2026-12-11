import { existsSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { entries, readSource, root } from "./files.ts";
import { report } from "./report.ts";

interface PackageManifest {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

const packageRoots = ["packages", "apps"].flatMap((group) =>
  entries(group)
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(root, group, entry.name, "package.json")),
    )
    .map((entry) => `${group}/${entry.name}`),
);

const workspaces = new Map(
  packageRoots
    .map((path) => {
      const pkg = JSON.parse(
        readSource(`${path}/package.json`),
      ) as PackageManifest;
      return pkg.name ? ([pkg.name, path] as const) : undefined;
    })
    .filter((item): item is readonly [string, string] => item !== undefined),
);

function owner(file: string): string | undefined {
  return packageRoots.find(
    (path) => file === path || file.startsWith(`${path}/`),
  );
}

function workspaceTarget(file: string, specifier: string): string | undefined {
  if (specifier.startsWith(".") || specifier.startsWith("/")) {
    return owner(
      relative(root, resolve(root, dirname(file), specifier))
        .split(sep)
        .join("/"),
    );
  }
  return [...workspaces].find(
    ([name]) => specifier === name || specifier.startsWith(`${name}/`),
  )?.[1];
}

const contractForbidden = /^(?:react(?:-dom)?|vite|nsh)(?:\/|$)/;

export function checkDependency(
  file: string,
  source: string,
  offset: number,
  specifier: string,
  reference = specifier,
): void {
  const from = owner(file);
  const to =
    workspaceTarget(file, reference) ?? workspaceTarget(file, specifier);
  const isContract = from === "packages/contracts";
  const violatesContract =
    isContract &&
    ((to !== undefined && to !== from) ||
      contractForbidden.test(specifier) ||
      contractForbidden.test(reference) ||
      (!file.endsWith("/package.json") && specifier === "nsh-mindmap"));
  const violatesAppIsolation =
    from?.startsWith("apps/") === true &&
    to?.startsWith("apps/") === true &&
    from !== to;

  if (violatesContract || violatesAppIsolation) {
    report(
      file,
      source,
      offset,
      `Dependency ${specifier} crosses the workspace boundary. Move shared code to packages/contracts.`,
    );
  }
}

export function checkManifest(file: string): void {
  if (owner(dirname(file)) !== dirname(file)) return;
  const source = readSource(file);
  const pkg = JSON.parse(source) as PackageManifest;
  const fields = [
    pkg.dependencies,
    pkg.devDependencies,
    pkg.peerDependencies,
    pkg.optionalDependencies,
  ];
  for (const deps of fields) {
    for (const [name, version] of Object.entries(deps ?? {})) {
      const reference = version
        .replace(/^(?:npm:|workspace:|link:|file:)/, "")
        .replace(/@[^@/]+$/, "");
      checkDependency(
        file,
        source,
        Math.max(0, source.indexOf(JSON.stringify(name))),
        name,
        reference,
      );
    }
  }
}
