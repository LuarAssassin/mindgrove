import type { MindPatchBatch } from "./mindmap";

export type DisclosureLevel = "L0" | "L1" | "L2" | "L3";

export type SourceOrigin =
  | "paste"
  | "file"
  | "chat"
  | "mcp"
  | "web-clip"
  | "mobile";

export interface SourceRecord {
  id: string;
  relPath: string;
  title: string;
  origin: SourceOrigin;
  originUrl?: string;
  originApp?: string;
  sha256: string;
  lineCount: number;
  createdAt: string;
}

export interface LineCitation {
  relPath: string;
  startLine: number;
  endLine: number;
}

export interface SourceSlice {
  relPath: string;
  startLine: number;
  endLine: number;
  totalLines: number;
  lines: string[];
  text: string;
}

export type ConceptStatus = "draft" | "reviewed" | "stale";

export interface ConceptFrontmatter {
  slug: string;
  title: string;
  summary: string;
  status: ConceptStatus;
  tags: string[];
  sources: string[];
  links: string[];
  humanVerified: boolean;
  hasConflict: boolean;
  updatedAt: string;
}

export interface ConceptCard {
  frontmatter: ConceptFrontmatter;
  body: string;
  citations: LineCitation[];
}

export interface SearchHit {
  slug: string;
  title: string;
  summary: string;
  status: ConceptStatus;
  score: number;
  matchedTerms: string[];
  mapNodeIds: string[];
  relatedSlugs: string[];
}

export interface VaultOverview {
  indexMarkdown: string;
  sourceCount: number;
  conceptCount: number;
  mapIds: string[];
}

export interface IngestInput {
  content: string;
  title?: string;
  origin?: SourceOrigin;
  originUrl?: string;
  originApp?: string;
  mapId?: string;
  parentNodeId?: string;
  autoCompile?: boolean;
}

export interface IngestResult {
  source: SourceRecord;
  deduplicated: boolean;
  compiledSlugs: string[];
  patchBatch?: MindPatchBatch;
  appliedCount: number;
}

export type LintSeverity = "error" | "warning";

export type LintRuleCode =
  | "broken-citation"
  | "broken-wikilink"
  | "wiki-only-citation"
  | "orphan-concept"
  | "duplicate-candidate"
  | "conflict-unresolved";

export interface LintIssue {
  code: LintRuleCode;
  severity: LintSeverity;
  target: string;
  message: string;
}

const CITATION_PATTERN = /^\^\[([^:\]]+):(\d+)(?:-(\d+))?\]$/;

export function parseLineCitation(raw: string): LineCitation | null {
  const match = CITATION_PATTERN.exec(raw.trim());
  if (!match) return null;
  const relPath = match[1];
  const startRaw = match[2];
  if (!relPath || !startRaw) return null;
  if (relPath.startsWith("sources/") || relPath.startsWith("/")) return null;
  const startLine = Number.parseInt(startRaw, 10);
  const endLine = match[3] ? Number.parseInt(match[3], 10) : startLine;
  if (
    !Number.isInteger(startLine) ||
    !Number.isInteger(endLine) ||
    startLine < 1 ||
    endLine < startLine
  ) {
    return null;
  }
  return { relPath, startLine, endLine };
}

export function formatLineCitation(citation: LineCitation): string {
  if (citation.startLine === citation.endLine) {
    return `^[${citation.relPath}:${citation.startLine}]`;
  }
  return `^[${citation.relPath}:${citation.startLine}-${citation.endLine}]`;
}
