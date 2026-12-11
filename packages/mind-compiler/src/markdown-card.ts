import type {
  ConceptCard,
  ConceptFrontmatter,
  ConceptStatus,
  LineCitation,
} from "@every-mind/contracts";
import { createHash } from "node:crypto";
import { parseLineCitation } from "@every-mind/contracts";

export function slugifyConcept(input: string): string {
  const trimmed = input.trim().toLowerCase();
  const ascii = trimmed
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const hasCjk = /[\u4E00-\u9FFF]/.test(trimmed);
  const digest = createHash("sha256").update(trimmed).digest("hex").slice(0, 8);
  if (ascii.length >= 3 && !hasCjk) return ascii;
  if (ascii.length >= 2) return `${ascii}-${digest}`;
  return `concept-${digest}`;
}

export function extractInlineCitations(text: string): {
  valid: LineCitation[];
  malformed: string[];
} {
  const valid: LineCitation[] = [];
  const malformed: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/\^\[[^\]]+\]/g)) {
    const token = match[0];
    const parsed = parseLineCitation(token);
    if (!parsed) {
      malformed.push(token);
      continue;
    }
    const key = `${parsed.relPath}:${parsed.startLine}-${parsed.endLine}`;
    if (!seen.has(key)) {
      seen.add(key);
      valid.push(parsed);
    }
  }
  return { valid, malformed };
}

export function extractWikilinks(text: string): string[] {
  const slugs: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(
    /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]/g,
  )) {
    const slug = (match[1] ?? "").trim();
    if (slug && !seen.has(slug)) {
      seen.add(slug);
      slugs.push(slug);
    }
  }
  return slugs;
}

function stripQuotes(raw: string): string {
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return raw;
}

function quoteYaml(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

function parseYamlArray(raw: string): string[] {
  const inner = raw.slice(1, -1).trim();
  if (!inner) return [];
  return inner
    .split(",")
    .map((item) => stripQuotes(item.trim()))
    .filter((item) => item.length > 0);
}

function isConceptStatus(value: unknown): value is ConceptStatus {
  return value === "draft" || value === "reviewed" || value === "stale";
}

export function parseConceptMarkdown(
  rawText: string,
  fallbackSlug = "untitled",
): ConceptCard {
  const normalized = rawText.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(normalized);
  const fields: Record<string, string | boolean | string[]> = {};
  let body = normalized;

  if (match) {
    const fmBlock = match[1] ?? "";
    body = normalized.slice(match[0].length).trim();
    let currentKey: string | null = null;
    for (const line of fmBlock.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (
        (line.startsWith(" ") || line.startsWith("\t")) &&
        trimmed.startsWith("- ") &&
        currentKey
      ) {
        const existing = fields[currentKey];
        const arr = Array.isArray(existing) ? existing : [];
        arr.push(stripQuotes(trimmed.slice(2).trim()));
        fields[currentKey] = arr;
        continue;
      }
      const colonIdx = line.indexOf(":");
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx);
      if (!/^[\w-]+$/.test(key)) continue;
      const val = line.slice(colonIdx + 1).trim();
      currentKey = key;
      if (val === "") {
        fields[key] = [];
      } else if (val.startsWith("[") && val.endsWith("]")) {
        fields[key] = parseYamlArray(val);
      } else if (val === "true" || val === "false") {
        fields[key] = val === "true";
      } else {
        fields[key] = stripQuotes(val);
      }
    }
  }

  const { valid: citations } = extractInlineCitations(body);
  const bodyLinks = extractWikilinks(body);
  const fmSources = Array.isArray(fields.sources) ? fields.sources : [];
  const mergedSources = Array.from(
    new Set([...fmSources, ...citations.map((item) => item.relPath)]),
  );
  const fmLinks = Array.isArray(fields.links) ? fields.links : [];
  const mergedLinks = Array.from(new Set([...fmLinks, ...bodyLinks]));

  const slug =
    typeof fields.slug === "string" && fields.slug.length > 0
      ? fields.slug
      : fallbackSlug;
  const title =
    typeof fields.title === "string" && fields.title.length > 0
      ? fields.title
      : slug;
  const summary = typeof fields.summary === "string" ? fields.summary : "";
  const status = isConceptStatus(fields.status) ? fields.status : "draft";
  const tags = Array.isArray(fields.tags) ? fields.tags : [];
  const humanVerified = fields.humanVerified === true;
  const hasConflict = fields.hasConflict === true;
  const updatedAt =
    typeof fields.updatedAt === "string" && fields.updatedAt.length > 0
      ? fields.updatedAt
      : new Date(0).toISOString();

  const frontmatter: ConceptFrontmatter = {
    slug,
    title,
    summary,
    status,
    tags,
    sources: mergedSources,
    links: mergedLinks,
    humanVerified,
    hasConflict,
    updatedAt,
  };

  return {
    frontmatter,
    body,
    citations,
  };
}

function formatYamlList(key: string, items: readonly string[]): string[] {
  if (items.length === 0) return [`${key}: []`];
  return [`${key}:`, ...items.map((item) => `  - ${quoteYaml(item)}`)];
}

export function serializeConceptMarkdown(card: ConceptCard): string {
  const { valid: citations } = extractInlineCitations(card.body);
  const bodyLinks = extractWikilinks(card.body);
  const sources = Array.from(
    new Set([
      ...card.frontmatter.sources,
      ...citations.map((item) => item.relPath),
    ]),
  );
  const links = Array.from(new Set([...card.frontmatter.links, ...bodyLinks]));
  const lines: string[] = [
    "---",
    `slug: ${quoteYaml(card.frontmatter.slug)}`,
    `title: ${quoteYaml(card.frontmatter.title)}`,
    `summary: ${quoteYaml(card.frontmatter.summary)}`,
    `status: ${card.frontmatter.status}`,
    ...formatYamlList("tags", card.frontmatter.tags),
    ...formatYamlList("sources", sources),
    ...formatYamlList("links", links),
    `humanVerified: ${String(card.frontmatter.humanVerified)}`,
    `hasConflict: ${String(card.frontmatter.hasConflict)}`,
    `updatedAt: ${quoteYaml(card.frontmatter.updatedAt)}`,
    "---",
    "",
    card.body.trim(),
    "",
  ];
  return lines.join("\n");
}
