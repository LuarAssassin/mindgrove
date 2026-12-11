import type { MindNodeBadge, SourceRecord } from "@every-mind/contracts";
import { formatLineCitation } from "@every-mind/contracts";
import { slugifyConcept } from "./markdown-card";

export interface DraftConceptSpec {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  links: string[];
  body: string;
  hasConflict?: boolean;
}

export interface DraftNodeSpec {
  id?: string;
  parentId?: string;
  title: string;
  summary?: string;
  badges: MindNodeBadge[];
  conceptSlug?: string;
  children?: DraftNodeSpec[];
}

export interface CompilationDraft {
  concepts: DraftConceptSpec[];
  nodes: DraftNodeSpec[];
}

interface MarkdownSection {
  heading: string;
  level: number;
  startLine: number;
  endLine: number;
  lines: string[];
}

function cleanHeadingTitle(raw: string): string {
  return raw
    .replace(/^[一二三四五六七八九十\d]+[、.．)\s]+/, "")
    .replace(/[*_`]+/g, "")
    .trim();
}

function extractMetricBadges(lines: readonly string[]): MindNodeBadge[] {
  const joined = lines.join("\n");
  const badges: MindNodeBadge[] = [];
  const seen = new Set<string>();

  const metricRegex =
    /\b\d+(?:,\d{3})*(?:\.\d+)?(?:\s*[-~至]\s*\d+(?:,\d{3})*(?:\.\d+)?)?\s*(?:GPa|TPa|MPa|km|公里|厘米|微米|纳米|m²|平方米|°C|千克|公斤|美元\/公斤|兆尤里|[米吨倍%])/gi;

  for (const match of joined.matchAll(metricRegex)) {
    const label = match[0].replace(/\s+/g, " ").trim();
    if (label.length <= 24 && !seen.has(label)) {
      seen.add(label);
      badges.push({ label, tone: "accent" });
      if (badges.length >= 3) return badges;
    }
  }

  for (const match of joined.matchAll(/\*\*([^*]{2,14})\*\*/g)) {
    const label = (match[1] ?? "").replace(/[：:，,。.]+$/g, "").trim();
    if (label.length >= 2 && label.length <= 12 && !seen.has(label)) {
      seen.add(label);
      badges.push({ label, tone: "neutral" });
      if (badges.length >= 3) break;
    }
  }

  return badges;
}

function summarizeLines(lines: readonly string[], fallback: string): string {
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed === "---" ||
      trimmed.startsWith("|") ||
      trimmed.startsWith("#")
    ) {
      continue;
    }
    const plain = trimmed
      .replace(/^>\s*/, "")
      .replace(/^[-*+]\s+/, "")
      .replace(/^\d+\.\s+/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim();
    if (plain.length >= 8) {
      const firstSentence = plain.split(/[。！？!?]/)[0]?.trim() ?? plain;
      return firstSentence.slice(0, 96);
    }
  }
  return fallback;
}

function splitMarkdownSections(
  sourceTitle: string,
  allLines: readonly string[],
): MarkdownSection[] {
  const sections: MarkdownSection[] = [];
  let currentHeading = sourceTitle;
  let currentLevel = 1;
  let startLine = 1;
  let buffer: string[] = [];

  const flush = (endLine: number): void => {
    const hasSubstance = buffer.some((line) => {
      const t = line.trim();
      return t.length > 0 && t !== "---";
    });
    if (hasSubstance && endLine >= startLine) {
      sections.push({
        heading: currentHeading,
        level: currentLevel,
        startLine,
        endLine,
        lines: [...buffer],
      });
    }
  };

  allLines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const headingMatch = /^(#{1,3})\s+(\S.*)$/.exec(line.trim());
    if (headingMatch) {
      flush(lineNo - 1);
      currentLevel = headingMatch[1]?.length ?? 2;
      currentHeading = cleanHeadingTitle(headingMatch[2] ?? sourceTitle);
      startLine = lineNo;
      buffer = [line];
      return;
    }
    buffer.push(line);
  });

  flush(allLines.length);
  return sections;
}

export function extractStructuralDraft(
  source: SourceRecord,
  rawContent: string,
  parentNodeId?: string,
): CompilationDraft {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const trimmed = normalized.endsWith("\n")
    ? normalized.slice(0, -1)
    : normalized;
  const allLines = trimmed.length === 0 ? [] : trimmed.split("\n");
  const sections = splitMarkdownSections(source.title, allLines);

  if (sections.length <= 1) {
    const slug = slugifyConcept(source.title);
    const citation = formatLineCitation({
      relPath: source.relPath,
      startLine: 1,
      endLine: Math.max(1, allLines.length),
    });
    const summary = summarizeLines(allLines, source.title);
    const badges = extractMetricBadges(allLines);
    return {
      concepts: [
        {
          slug,
          title: source.title,
          summary,
          tags: badges.map((b) => b.label),
          links: [],
          body: `${allLines.join("\n").trim()}\n\n${citation}`,
        },
      ],
      nodes: [
        {
          ...(parentNodeId ? { parentId: parentNodeId } : {}),
          title: source.title,
          summary,
          badges,
          conceptSlug: slug,
        },
      ],
    };
  }

  const topicTitle = cleanHeadingTitle(source.title);
  const topicSlug = slugifyConcept(topicTitle);
  const leadSection = sections[0]!;
  const subSections = sections.filter((s) => s !== leadSection || s.level >= 2);
  const childSpecs: DraftNodeSpec[] = [];
  const concepts: DraftConceptSpec[] = [];
  const childSlugs: string[] = [];

  for (const sec of subSections) {
    if (sec === leadSection && sections.length > 1 && sec.level === 1) continue;
    const secTitle = sec.heading || topicTitle;
    const slug = slugifyConcept(`${topicTitle}-${secTitle}`);
    childSlugs.push(slug);
    const citation = formatLineCitation({
      relPath: source.relPath,
      startLine: sec.startLine,
      endLine: sec.endLine,
    });
    const summary = summarizeLines(sec.lines, secTitle);
    const badges = extractMetricBadges(sec.lines);
    concepts.push({
      slug,
      title: secTitle,
      summary,
      tags: badges.map((b) => b.label),
      links: [topicSlug],
      body: `${sec.lines.join("\n").trim()}\n\n${citation}`,
    });
    childSpecs.push({
      title: secTitle,
      summary,
      badges,
      conceptSlug: slug,
    });
  }

  const rootCitation = formatLineCitation({
    relPath: source.relPath,
    startLine: leadSection.startLine,
    endLine: leadSection.endLine,
  });
  const rootSummary = summarizeLines(leadSection.lines, topicTitle);
  const rootBadges = extractMetricBadges(leadSection.lines);

  concepts.unshift({
    slug: topicSlug,
    title: topicTitle,
    summary: rootSummary,
    tags: rootBadges.map((b) => b.label),
    links: childSlugs,
    body: `${leadSection.lines.join("\n").trim()}\n\n${rootCitation}`,
  });

  return {
    concepts,
    nodes: [
      {
        ...(parentNodeId ? { parentId: parentNodeId } : {}),
        title: topicTitle,
        summary: rootSummary,
        badges: rootBadges,
        conceptSlug: topicSlug,
        children: childSpecs,
      },
    ],
  };
}
