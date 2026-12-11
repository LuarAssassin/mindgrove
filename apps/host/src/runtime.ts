import type {
  ConceptCard,
  ConceptStatus,
  IngestInput,
  IngestResult,
  LineCitation,
  LintIssue,
  MindMapDocument,
  MindPatchBatch,
  MindPatchResult,
  ModelTarget,
  SearchHit,
  SourceRecord,
  SourceSlice,
  VaultOverview,
} from "@every-mind/contracts";
import type { KnowledgeModelClient } from "@every-mind/mind-compiler";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import {
  ingestAndCompile,
  lintVault,
  MindVault,
  searchVault,
} from "@every-mind/mind-compiler";
import {
  completeGatewayPrompt,
  discoverProviderModels,
  resolveCompilerModelClient,
  resolveDefaultTarget,
} from "./gateway.ts";
import { HostStore } from "./store.ts";
import { RealtimeWsHub } from "./ws-hub.ts";

export interface HostRuntimeOptions {
  vaultDir?: string;
  dataDir?: string;
  hostId?: string;
  modelClient?: KnowledgeModelClient;
  fetchImpl?: typeof globalThis.fetch;
}

export interface GroundedAnswer {
  answer: string;
  mode: "llm" | "grounded-extractive";
  hits: SearchHit[];
  slices: SourceSlice[];
}

export class HostRuntime {
  readonly hostId: string;
  readonly vault: MindVault;
  readonly store: HostStore;
  readonly wsHub: RealtimeWsHub;
  private readonly modelClientOverride?: KnowledgeModelClient;
  private readonly fetchImpl?: typeof globalThis.fetch;

  constructor(options: HostRuntimeOptions = {}) {
    const defaultRoot = join(homedir(), ".everymind");
    const vaultDir = resolve(options.vaultDir ?? join(defaultRoot, "vault"));
    const dataDir = resolve(options.dataDir ?? join(defaultRoot, "data"));
    this.hostId = options.hostId ?? "mindgrove-local";
    this.vault = new MindVault(vaultDir);
    this.vault.ensureLayout();
    this.store = new HostStore(dataDir);
    this.wsHub = new RealtimeWsHub(this.hostId);
    this.modelClientOverride = options.modelClient;
    this.fetchImpl = options.fetchImpl;
  }

  getOverview(): VaultOverview {
    return this.vault.getOverview();
  }

  listMaps(): MindMapDocument[] {
    return this.vault.listMaps();
  }

  getDefaultMap(): MindMapDocument {
    const defaultId = this.vault.getDefaultMapId();
    return this.vault.ensureMap(defaultId);
  }

  getMap(mapId: string): MindMapDocument | null {
    return this.vault.getMap(mapId);
  }

  applyMapPatch(batch: MindPatchBatch): MindPatchResult {
    const result = this.vault.applyMapPatch(batch);
    if (result.appliedCount > 0) {
      this.wsHub.broadcastMapUpdated(batch.mapId, batch.batchId);
    }
    return result;
  }

  async ingest(input: IngestInput): Promise<IngestResult> {
    const modelClient = resolveCompilerModelClient(
      this.store,
      this.modelClientOverride,
      this.fetchImpl,
    );
    const result = await ingestAndCompile(this.vault, input, {
      ...(modelClient ? { modelClient } : {}),
    });
    const mapId =
      result.patchBatch?.mapId ?? input.mapId ?? this.vault.getDefaultMapId();
    this.wsHub.broadcastIngestCompleted(
      result.source.id,
      mapId,
      result.compiledSlugs,
    );
    if (result.appliedCount > 0) {
      this.wsHub.broadcastMapUpdated(
        mapId,
        result.patchBatch?.batchId ?? `ingest-${result.source.id}`,
      );
    }
    return result;
  }

  listConcepts(): ConceptCard[] {
    return this.vault.listConceptCards();
  }

  getConcept(slug: string): ConceptCard | null {
    return this.vault.getConceptCard(slug);
  }

  updateConceptStatus(
    slug: string,
    status: ConceptStatus,
    humanVerified?: boolean,
  ): ConceptCard | null {
    return this.vault.updateConceptStatus(slug, status, humanVerified);
  }

  listSources(): SourceRecord[] {
    return this.vault.listSources();
  }

  getSourceSlice(citation: LineCitation): SourceSlice {
    return this.vault.readSourceSlice(citation);
  }

  search(query: string, limit = 8): SearchHit[] {
    return searchVault(this.vault, query, { limit });
  }

  lint(): LintIssue[] {
    return lintVault(this.vault);
  }

  discoverModels(providerId: string) {
    return discoverProviderModels(this.store, providerId, this.fetchImpl);
  }

  async ask(input: {
    question: string;
    target?: ModelTarget;
  }): Promise<GroundedAnswer> {
    const hits = this.search(input.question, 4);
    const slices: SourceSlice[] = [];
    for (const hit of hits) {
      const card = this.vault.getConceptCard(hit.slug);
      const firstCit = card?.citations[0];
      if (!firstCit) continue;
      try {
        slices.push(this.vault.readSourceSlice(firstCit));
      } catch {
        void 0;
      }
    }

    const target = input.target ?? resolveDefaultTarget(this.store, "chat");
    if (target) {
      const contextBlocks = slices.map(
        (slice) =>
          `[${slice.relPath}:${String(slice.startLine)}-${String(slice.endLine)}]\n${slice.text}`,
      );
      const system =
        "Answer concisely using the provided source slices. Cite claims with ^[relPath:start-end].";
      const user = `Question: ${input.question}\n\nEvidence:\n${contextBlocks.join("\n\n") || "No matching slices."}`;
      const res = await completeGatewayPrompt(
        this.store,
        target,
        system,
        user,
        this.fetchImpl,
      );
      return {
        answer: res.text,
        mode: "llm",
        hits,
        slices,
      };
    }

    const summaryLines = hits.map(
      (hit) => `- **${hit.title}**: ${hit.summary}`,
    );
    return {
      answer:
        summaryLines.length > 0
          ? summaryLines.join("\n")
          : "No matching knowledge found in vault.",
      mode: "grounded-extractive",
      hits,
      slices,
    };
  }

  close(): void {
    this.wsHub.dispose();
    this.store.close();
  }
}
