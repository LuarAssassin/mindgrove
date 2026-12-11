import type { ConceptCard, MindMapDocument } from "@every-mind/contracts";

export function countNormalizedLines(normalizedText: string): number {
  if (normalizedText.length === 0) return 0;
  const trimmedEnd = normalizedText.endsWith("\n")
    ? normalizedText.slice(0, -1)
    : normalizedText;
  return trimmedEnd.split("\n").length;
}

export function inferTitleFromContent(
  content: string,
  fallback: string,
): string {
  for (const rawLine of content.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const heading = /^#{1,6}\s+(\S.*)$/.exec(trimmed);
    if (heading?.[1]) return heading[1].trim().slice(0, 80);
    const cleaned = trimmed.replace(/[*_`>#-]+/g, "").trim();
    if (cleaned.length > 0) return cleaned.slice(0, 60);
  }
  return fallback;
}

export function buildVaultIndexMarkdown(
  maps: readonly MindMapDocument[],
  cards: readonly ConceptCard[],
  now: string,
): string {
  const lines: string[] = [
    "# Knowledge Index",
    "",
    `Updated: ${now}`,
    "",
    "## MindMaps",
    "",
  ];

  for (const map of maps) {
    lines.push(`### ${map.title} (\`${map.id}\`)`);
    const renderBranch = (nodeId: string, depth: number): void => {
      const node = map.nodes[nodeId];
      if (!node) return;
      if (depth > 0) {
        const indent = "  ".repeat(depth - 1);
        const linkPart = node.meta?.conceptSlug
          ? `[[${node.meta.conceptSlug}|${node.title}]]`
          : node.title;
        const badgePart =
          node.badges.length > 0
            ? ` (${node.badges.map((b) => b.label).join(", ")})`
            : "";
        lines.push(`${indent}- ${linkPart}${badgePart}`);
      }
      for (const childId of node.childIds) {
        renderBranch(childId, depth + 1);
      }
    };
    renderBranch(map.rootId, 0);
    lines.push("");
  }

  lines.push("## Concepts", "");
  if (cards.length === 0) {
    lines.push("_No compiled concepts yet._", "");
  } else {
    for (const card of cards) {
      const fm = card.frontmatter;
      lines.push(
        `- [[${fm.slug}|${fm.title}]] \`[${fm.status}]\` — ${fm.summary}`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}
