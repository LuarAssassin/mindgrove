import type {
  ConceptCard,
  MindMapDocument,
  MindNodeBadge,
  SourceRecord,
} from "@every-mind/contracts";
import type {
  CompilationDraft,
  DraftConceptSpec,
  DraftNodeSpec,
} from "./structural-draft";
import { formatLineCitation } from "@every-mind/contracts";
import { extractInlineCitations, slugifyConcept } from "./markdown-card";

export function buildCompilationPrompt(
  source: SourceRecord,
  rawContent: string,
  existingCards: readonly ConceptCard[],
  targetMap: MindMapDocument,
): { system: string; user: string } {
  const lines = rawContent.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const numbered = lines
    .map((line, index) => `${String(index + 1)} | ${line}`)
    .join("\n");

  const cardCatalog =
    existingCards.length === 0
      ? "(empty)"
      : existingCards
          .slice(0, 60)
          .map(
            (c) =>
              `- ${c.frontmatter.slug}: ${c.frontmatter.title} — ${c.frontmatter.summary}`,
          )
          .join("\n");

  const mapOutline = Object.values(targetMap.nodes)
    .slice(0, 80)
    .map(
      (n) =>
        `- id=${n.id} parent=${String(n.parentId)} locked=${String(n.locked)} title="${n.title}"`,
    )
    .join("\n");

  const system = [
    "You are MindGrove's knowledge distiller and compiler.",
    "Your mission is to strip away ephemeral task logs, chat pleasantries, and one-off execution chatter, and distill ONLY durable, cross-context personal capability foundations into structured wiki concept cards and progressive-disclosure mindmap branches.",
    "Distillation Rules:",
    "1. De-transactionalize: NEVER archive one-off tasks, status updates, or transient step-by-step operations. Extract the underlying scientific facts, first principles, causal mechanisms, reusable methodologies, architecture/tech-stack trade-offs, and domain/product insights that remain valuable in future creations.",
    "2. Zero-noise gate: If the numbered source is purely ephemeral task chatter with no transferable knowledge or insight, return empty arrays (`concepts: []`, `nodes: []`) rather than polluting the knowledge base.",
    `3. Exact grounding: Every concept body MUST cite exact 1-based line ranges from the source using ^[${source.relPath}:start-end] (no sources/ prefix, no L prefix, max line ${String(source.lineCount)}).`,
    "4. High-density fidelity: Preserve exact numbers, units, formulas, and markdown comparison tables in concept bodies while keeping mindmap node titles concise, principle-oriented, and badges short (<= 20 chars).",
    "5. Human sovereignty: Never rename or move mindmap nodes marked locked=true; attach new child nodes under appropriate existing unlocked or locked parents.",
    '6. Strict JSON output: Output ONLY valid JSON matching { "concepts": [{ "slug": string, "title": string, "summary": string, "tags": string[], "links": string[], "body": string, "hasConflict"?: boolean }], "nodes": [{ "parentId"?: string, "title": string, "summary"?: string, "badges": [{ "label": string, "tone"?: "neutral"|"accent"|"warn"|"conflict" }], "conceptSlug"?: string, "children"?: [...] }] }.',
  ].join("\n");

  const user = [
    `Source relPath: ${source.relPath} (totalLines: ${String(source.lineCount)})`,
    `Existing Concepts:\n${cardCatalog}`,
    `Target MindMap (${targetMap.id}, rootId=${targetMap.rootId}):\n${mapOutline}`,
    `Numbered Source:\n${numbered}`,
  ].join("\n\n");

  return { system, user };
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```") && trimmed.endsWith("```")) {
    const firstNewline = trimmed.indexOf("\n");
    if (firstNewline !== -1) {
      return trimmed.slice(firstNewline + 1, -3).trim();
    }
  }
  return trimmed;
}

function sanitizeBadges(raw: unknown): MindNodeBadge[] {
  if (!Array.isArray(raw)) return [];
  const badges: MindNodeBadge[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      badges.push({ label: item.trim().slice(0, 24) });
    } else if (
      typeof item === "object" &&
      item !== null &&
      "label" in item &&
      typeof (item as { label: unknown }).label === "string"
    ) {
      const rec = item as { label: string; tone?: unknown };
      const tone =
        rec.tone === "neutral" ||
        rec.tone === "accent" ||
        rec.tone === "warn" ||
        rec.tone === "conflict"
          ? rec.tone
          : undefined;
      badges.push({
        label: rec.label.trim().slice(0, 24),
        ...(tone ? { tone } : {}),
      });
    }
  }
  return badges.slice(0, 5);
}

function parseDraftNodes(raw: unknown): DraftNodeSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: DraftNodeSpec[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.title !== "string" || !rec.title.trim()) continue;
    out.push({
      ...(typeof rec.id === "string" && rec.id ? { id: rec.id } : {}),
      ...(typeof rec.parentId === "string" && rec.parentId
        ? { parentId: rec.parentId }
        : {}),
      title: rec.title.trim(),
      ...(typeof rec.summary === "string"
        ? { summary: rec.summary.trim() }
        : {}),
      badges: sanitizeBadges(rec.badges),
      ...(typeof rec.conceptSlug === "string" && rec.conceptSlug
        ? { conceptSlug: rec.conceptSlug.trim() }
        : {}),
      ...(Array.isArray(rec.children)
        ? { children: parseDraftNodes(rec.children) }
        : {}),
    });
  }
  return out;
}

export function parseModelCompilationDraft(
  rawResponse: string,
  source: SourceRecord,
): CompilationDraft {
  const parsed = JSON.parse(stripJsonFence(rawResponse)) as Record<
    string,
    unknown
  >;
  const rawConcepts = Array.isArray(parsed.concepts) ? parsed.concepts : [];
  const concepts: DraftConceptSpec[] = [];

  for (const item of rawConcepts) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === "string" ? rec.title.trim() : "";
    if (!title) continue;
    const slug =
      typeof rec.slug === "string" && rec.slug.trim()
        ? slugifyConcept(rec.slug)
        : slugifyConcept(title);
    const summary =
      typeof rec.summary === "string" && rec.summary.trim()
        ? rec.summary.trim()
        : title;
    let body = typeof rec.body === "string" ? rec.body.trim() : summary;
    const { valid } = extractInlineCitations(body);
    const hasValidInBounds = valid.some(
      (c) => c.relPath === source.relPath && c.endLine <= source.lineCount,
    );
    if (!hasValidInBounds) {
      const fallbackCite = formatLineCitation({
        relPath: source.relPath,
        startLine: 1,
        endLine: source.lineCount,
      });
      body = `${body}\n\n${fallbackCite}`;
    }
    const tags = Array.isArray(rec.tags)
      ? rec.tags.filter((t): t is string => typeof t === "string")
      : [];
    const links = Array.isArray(rec.links)
      ? rec.links.filter((l): l is string => typeof l === "string")
      : [];
    concepts.push({
      slug,
      title,
      summary,
      tags,
      links,
      body,
      ...(rec.hasConflict === true ? { hasConflict: true } : {}),
    });
  }

  return {
    concepts,
    nodes: parseDraftNodes(parsed.nodes),
  };
}
