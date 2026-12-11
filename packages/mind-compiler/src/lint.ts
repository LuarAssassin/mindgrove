import type { LintIssue } from "@every-mind/contracts";
import type { MindVault } from "./vault";
import { extractInlineCitations, extractWikilinks } from "./markdown-card";

function normalizeTitleKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[\s\-_·:：()（）]+/g, "");
}

export function lintVault(vault: MindVault): LintIssue[] {
  const issues: LintIssue[] = [];
  const sourcesByPath = new Map(
    vault.listSources().map((item) => [item.relPath, item]),
  );
  const cards = vault.listConceptCards();
  const cardSlugs = new Set(cards.map((card) => card.frontmatter.slug));
  const incomingLinks = new Set<string>();
  const mappedConcepts = new Set<string>();

  for (const map of vault.listMaps()) {
    for (const node of Object.values(map.nodes)) {
      if (node.meta?.conceptSlug) {
        mappedConcepts.add(node.meta.conceptSlug);
      }
    }
  }

  const titleBuckets = new Map<string, string[]>();

  for (const card of cards) {
    const { slug, title, hasConflict } = card.frontmatter;
    const normTitle = normalizeTitleKey(title);
    if (normTitle.length > 0) {
      const bucket = titleBuckets.get(normTitle) ?? [];
      bucket.push(slug);
      titleBuckets.set(normTitle, bucket);
    }

    const { valid, malformed } = extractInlineCitations(card.body);
    for (const token of malformed) {
      issues.push({
        code: "broken-citation",
        severity: "error",
        target: slug,
        message: `Malformed citation syntax ${token} in concept "${slug}".`,
      });
    }

    let validSourceCitationCount = 0;
    for (const citation of valid) {
      const source = sourcesByPath.get(citation.relPath);
      if (!source) {
        issues.push({
          code: "broken-citation",
          severity: "error",
          target: slug,
          message: `Citation references missing source "${citation.relPath}".`,
        });
        continue;
      }
      if (citation.endLine > source.lineCount) {
        issues.push({
          code: "broken-citation",
          severity: "error",
          target: slug,
          message: `Citation ${citation.relPath}:${citation.startLine}-${citation.endLine} exceeds source line count (${source.lineCount}).`,
        });
        continue;
      }
      validSourceCitationCount += 1;
    }

    if (validSourceCitationCount === 0) {
      issues.push({
        code: "wiki-only-citation",
        severity: "error",
        target: slug,
        message: `Concept "${slug}" has no valid immutable source line citations (anti-poisoning check).`,
      });
    }

    const links = Array.from(
      new Set([...card.frontmatter.links, ...extractWikilinks(card.body)]),
    );
    for (const targetSlug of links) {
      if (targetSlug !== slug) incomingLinks.add(targetSlug);
      if (!cardSlugs.has(targetSlug)) {
        issues.push({
          code: "broken-wikilink",
          severity: "error",
          target: slug,
          message: `Broken wikilink [[${targetSlug}]] in concept "${slug}".`,
        });
      }
    }

    if (hasConflict) {
      issues.push({
        code: "conflict-unresolved",
        severity: "warning",
        target: slug,
        message: `Concept "${slug}" has an unresolved conflict flag.`,
      });
    }
  }

  for (const card of cards) {
    const { slug } = card.frontmatter;
    if (!mappedConcepts.has(slug) && !incomingLinks.has(slug)) {
      issues.push({
        code: "orphan-concept",
        severity: "warning",
        target: slug,
        message: `Concept "${slug}" is neither attached to a mindmap node nor linked from another concept.`,
      });
    }
  }

  for (const [, slugs] of titleBuckets) {
    if (slugs.length > 1) {
      issues.push({
        code: "duplicate-candidate",
        severity: "warning",
        target: slugs.join(","),
        message: `Concepts [${slugs.join(", ")}] share an identical normalized title.`,
      });
    }
  }

  return issues;
}
