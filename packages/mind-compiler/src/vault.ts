import type {
  ConceptCard,
  ConceptStatus,
  LineCitation,
  MindMapDocument,
  MindNodeMeta,
  MindPatchBatch,
  MindPatchResult,
  SourceOrigin,
  SourceRecord,
  SourceSlice,
  VaultOverview,
} from "@every-mind/contracts";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { applyMindPatchBatch, createMindMap } from "nsh-mindmap/core";
import {
  buildVaultIndexMarkdown,
  countNormalizedLines,
  inferTitleFromContent,
} from "./index-builder";
import {
  parseConceptMarkdown,
  serializeConceptMarkdown,
} from "./markdown-card";

interface SourceManifest {
  sources: SourceRecord[];
}

interface WorkspaceManifest {
  defaultMapId: string;
  mapIds: string[];
}

function writeAtomic(targetPath: string, content: string): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tempPath, content, "utf8");
  renameSync(tempPath, targetPath);
}

export class MindVault {
  readonly rootDir: string;
  private ensuringLayout = false;

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
  }

  ensureLayout(now = new Date().toISOString()): void {
    if (this.ensuringLayout) return;
    this.ensuringLayout = true;
    try {
      mkdirSync(join(this.rootDir, "sources"), { recursive: true });
      mkdirSync(join(this.rootDir, "wiki", "concepts"), { recursive: true });
      mkdirSync(join(this.rootDir, "maps"), { recursive: true });
      if (!existsSync(this.manifestPath())) {
        writeAtomic(
          this.manifestPath(),
          `${JSON.stringify({ sources: [] }, null, 2)}\n`,
        );
      }
      if (!existsSync(this.workspacePath())) {
        const mainMap = createMindMap<MindNodeMeta>("main", "MindGrove", now);
        writeAtomic(
          this.mapPath("main"),
          `${JSON.stringify(mainMap, null, 2)}\n`,
        );
        const ws: WorkspaceManifest = {
          defaultMapId: "main",
          mapIds: ["main"],
        };
        writeAtomic(this.workspacePath(), `${JSON.stringify(ws, null, 2)}\n`);
      }
      if (!existsSync(this.indexPath())) {
        this.rebuildIndexMarkdown(now);
      }
    } finally {
      this.ensuringLayout = false;
    }
  }

  private manifestPath(): string {
    return join(this.rootDir, "sources", "manifest.json");
  }

  private workspacePath(): string {
    return join(this.rootDir, "maps", "workspace.json");
  }

  private mapPath(mapId: string): string {
    const safeId = mapId.replace(/[^\w-]/g, "-");
    return join(this.rootDir, "maps", `${safeId}.mind.json`);
  }

  private conceptPath(slug: string): string {
    const safeSlug = slug.replace(/[^\w-]/g, "-");
    return join(this.rootDir, "wiki", "concepts", `${safeSlug}.md`);
  }

  private indexPath(): string {
    return join(this.rootDir, "wiki", "index.md");
  }

  private logPath(): string {
    return join(this.rootDir, "wiki", "log.md");
  }

  private resolveSafeSourcePath(relPath: string): string {
    const sourcesRoot = join(this.rootDir, "sources");
    const resolved = resolve(sourcesRoot, relPath);
    const rel = relative(sourcesRoot, resolved);
    if (
      rel.startsWith("..") ||
      rel.includes(`..${sep}`) ||
      rel === "manifest.json"
    ) {
      throw new Error(`Invalid source relative path: ${relPath}`);
    }
    return resolved;
  }

  appendLog(
    action: string,
    detail: string,
    now = new Date().toISOString(),
  ): void {
    mkdirSync(join(this.rootDir, "wiki"), { recursive: true });
    appendFileSync(
      this.logPath(),
      `- [${now}] **${action}**: ${detail}\n`,
      "utf8",
    );
  }

  listSources(): SourceRecord[] {
    this.ensureLayout();
    const raw = JSON.parse(
      readFileSync(this.manifestPath(), "utf8"),
    ) as SourceManifest;
    return [...raw.sources];
  }

  getSource(idOrRelPath: string): SourceRecord | null {
    return (
      this.listSources().find(
        (item) => item.id === idOrRelPath || item.relPath === idOrRelPath,
      ) ?? null
    );
  }

  ingestSource(
    input: {
      content: string;
      title?: string;
      origin?: SourceOrigin;
      originUrl?: string;
      originApp?: string;
    },
    now = new Date().toISOString(),
  ): { source: SourceRecord; deduplicated: boolean } {
    this.ensureLayout(now);
    const normalized = input.content.replace(/\r\n/g, "\n").trim();
    if (!normalized) {
      throw new Error("Cannot ingest empty source content.");
    }
    const textWithNewline = `${normalized}\n`;
    const sha256 = createHash("sha256").update(textWithNewline).digest("hex");
    const existing = this.listSources().find((item) => item.sha256 === sha256);
    if (existing) {
      return { source: existing, deduplicated: true };
    }

    const monthBucket = now.slice(0, 7);
    const shortHash = sha256.slice(0, 10);
    const id = `src-${shortHash}`;
    const relPath = `${monthBucket}/${id}.md`;
    const absPath = this.resolveSafeSourcePath(relPath);
    writeAtomic(absPath, textWithNewline);

    const record: SourceRecord = {
      id,
      relPath,
      title: input.title?.trim() || inferTitleFromContent(normalized, id),
      origin: input.origin ?? "paste",
      ...(input.originUrl ? { originUrl: input.originUrl } : {}),
      ...(input.originApp ? { originApp: input.originApp } : {}),
      sha256,
      lineCount: countNormalizedLines(textWithNewline),
      createdAt: now,
    };

    const manifest: SourceManifest = {
      sources: [...this.listSources(), record],
    };
    writeAtomic(this.manifestPath(), `${JSON.stringify(manifest, null, 2)}\n`);
    this.appendLog(
      "ingest",
      `${record.id} (${record.relPath}, ${record.lineCount} lines)`,
      now,
    );
    return { source: record, deduplicated: false };
  }

  readSourceText(relPath: string): string {
    const absPath = this.resolveSafeSourcePath(relPath);
    if (!existsSync(absPath)) {
      throw new Error(`Source file not found: ${relPath}`);
    }
    return readFileSync(absPath, "utf8").replace(/\r\n/g, "\n");
  }

  readSourceSlice(citation: LineCitation): SourceSlice {
    const raw = this.readSourceText(citation.relPath);
    const trimmed = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
    const allLines = trimmed.length === 0 ? [] : trimmed.split("\n");
    if (
      citation.startLine < 1 ||
      citation.endLine < citation.startLine ||
      citation.endLine > allLines.length
    ) {
      throw new Error(
        `Citation range out of bounds: ${citation.relPath}:${citation.startLine}-${citation.endLine} (total ${allLines.length})`,
      );
    }
    const lines = allLines.slice(citation.startLine - 1, citation.endLine);
    return {
      relPath: citation.relPath,
      startLine: citation.startLine,
      endLine: citation.endLine,
      totalLines: allLines.length,
      lines,
      text: lines.join("\n"),
    };
  }

  writeConceptCard(card: ConceptCard): ConceptCard {
    this.ensureLayout(card.frontmatter.updatedAt);
    const serialized = serializeConceptMarkdown(card);
    const parsed = parseConceptMarkdown(serialized, card.frontmatter.slug);
    writeAtomic(this.conceptPath(parsed.frontmatter.slug), serialized);
    return parsed;
  }

  getConceptCard(slug: string): ConceptCard | null {
    const path = this.conceptPath(slug);
    if (!existsSync(path)) return null;
    return parseConceptMarkdown(readFileSync(path, "utf8"), slug);
  }

  listConceptCards(): ConceptCard[] {
    this.ensureLayout();
    const dir = join(this.rootDir, "wiki", "concepts");
    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".md"))
      .sort((a, b) => a.localeCompare(b));
    return files.map((file) => {
      const slug = file.slice(0, -3);
      return parseConceptMarkdown(readFileSync(join(dir, file), "utf8"), slug);
    });
  }

  updateConceptStatus(
    slug: string,
    status: ConceptStatus,
    humanVerified?: boolean,
    now = new Date().toISOString(),
  ): ConceptCard | null {
    const existing = this.getConceptCard(slug);
    if (!existing) return null;
    const updated = this.writeConceptCard({
      ...existing,
      frontmatter: {
        ...existing.frontmatter,
        status,
        humanVerified:
          humanVerified ??
          (status === "reviewed" ? true : existing.frontmatter.humanVerified),
        updatedAt: now,
      },
    });
    this.rebuildIndexMarkdown(now);
    return updated;
  }

  listMapIds(): string[] {
    this.ensureLayout();
    const ws = JSON.parse(
      readFileSync(this.workspacePath(), "utf8"),
    ) as WorkspaceManifest;
    return [...ws.mapIds];
  }

  getDefaultMapId(): string {
    this.ensureLayout();
    const ws = JSON.parse(
      readFileSync(this.workspacePath(), "utf8"),
    ) as WorkspaceManifest;
    return ws.defaultMapId;
  }

  ensureMap(
    mapId: string,
    title = "MindGrove",
    now = new Date().toISOString(),
  ): MindMapDocument {
    this.ensureLayout(now);
    const existing = this.getMap(mapId);
    if (existing) return existing;
    const created = createMindMap<MindNodeMeta>(mapId, title, now);
    writeAtomic(this.mapPath(mapId), `${JSON.stringify(created, null, 2)}\n`);
    const ws = JSON.parse(
      readFileSync(this.workspacePath(), "utf8"),
    ) as WorkspaceManifest;
    if (!ws.mapIds.includes(mapId)) {
      ws.mapIds.push(mapId);
      writeAtomic(this.workspacePath(), `${JSON.stringify(ws, null, 2)}\n`);
    }
    return created;
  }

  getMap(mapId: string): MindMapDocument | null {
    const path = this.mapPath(mapId);
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, "utf8")) as MindMapDocument;
  }

  listMaps(): MindMapDocument[] {
    return this.listMapIds()
      .map((id) => this.getMap(id))
      .filter((doc): doc is MindMapDocument => doc !== null);
  }

  applyMapPatch(batch: MindPatchBatch, now = batch.createdAt): MindPatchResult {
    const doc = this.ensureMap(batch.mapId, "MindGrove", now);
    const result = applyMindPatchBatch(doc, batch);
    if (result.appliedCount > 0) {
      writeAtomic(
        this.mapPath(batch.mapId),
        `${JSON.stringify(result.document, null, 2)}\n`,
      );
      this.appendLog(
        `patch:${batch.actor}`,
        `${batch.batchId} on ${batch.mapId} (${result.appliedCount} ops: ${batch.reason})`,
        now,
      );
      this.rebuildIndexMarkdown(now);
    }
    return result;
  }

  rebuildIndexMarkdown(now = new Date().toISOString()): string {
    const markdown = buildVaultIndexMarkdown(
      this.listMaps(),
      this.listConceptCards(),
      now,
    );
    writeAtomic(this.indexPath(), markdown);
    return markdown;
  }

  getOverview(): VaultOverview {
    this.ensureLayout();
    const indexMarkdown = existsSync(this.indexPath())
      ? readFileSync(this.indexPath(), "utf8")
      : this.rebuildIndexMarkdown();
    return {
      indexMarkdown,
      sourceCount: this.listSources().length,
      conceptCount: this.listConceptCards().length,
      mapIds: this.listMapIds(),
    };
  }
}
