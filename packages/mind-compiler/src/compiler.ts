import type {
  IngestInput,
  IngestResult,
  MindMapDocument,
  MindNodeMeta,
  MindPatchBatch,
  MindPatchOperation,
} from "@every-mind/contracts";
import type { CompilationDraft, DraftNodeSpec } from "./structural-draft";
import type { MindVault } from "./vault";
import { createHash } from "node:crypto";
import { extractInlineCitations } from "./markdown-card";
import { buildCompilationPrompt, parseModelCompilationDraft } from "./prompt";
import { extractStructuralDraft } from "./structural-draft";

export interface KnowledgeModelClient {
  completeJson: (prompt: { system: string; user: string }) => Promise<string>;
}

export interface CompileOptions {
  modelClient?: KnowledgeModelClient;
  now?: string;
}

export { buildCompilationPrompt, parseModelCompilationDraft };

function deterministicNodeId(sourceId: string, pathKey: string): string {
  const hash = createHash("sha256")
    .update(`${sourceId}:${pathKey}`)
    .digest("hex")
    .slice(0, 10);
  return `node-${hash}`;
}

function buildPatchOperationsFromNodes(
  doc: MindMapDocument,
  sourceId: string,
  specs: readonly DraftNodeSpec[],
  defaultParentId: string,
): MindPatchOperation[] {
  const ops: MindPatchOperation[] = [];
  const knownNodeIds = new Set(Object.keys(doc.nodes));
  const existingByParentAndTitle = new Map<string, string>();
  for (const existing of Object.values(doc.nodes)) {
    if (existing.parentId) {
      existingByParentAndTitle.set(
        `${existing.parentId}::${existing.title.toLowerCase()}`,
        existing.id,
      );
    }
  }

  const visit = (
    items: readonly DraftNodeSpec[],
    fallbackParent: string,
    prefix: string,
  ): void => {
    items.forEach((spec, idx) => {
      const requestedParent =
        spec.parentId && knownNodeIds.has(spec.parentId)
          ? spec.parentId
          : fallbackParent;
      const matchKey = `${requestedParent}::${spec.title.toLowerCase()}`;
      const matchedId = existingByParentAndTitle.get(matchKey);

      let activeNodeId: string;
      if (matchedId && doc.nodes[matchedId]) {
        activeNodeId = matchedId;
        const target = doc.nodes[matchedId]!;
        if (!target.locked) {
          ops.push({
            type: "update_node",
            id: matchedId,
            ...(spec.summary ? { summary: spec.summary } : {}),
            ...(spec.badges.length > 0 ? { badges: spec.badges } : {}),
            ...(spec.conceptSlug
              ? { meta: { ...target.meta, conceptSlug: spec.conceptSlug } }
              : {}),
          });
        }
      } else {
        const candidateId =
          spec.id && !knownNodeIds.has(spec.id)
            ? spec.id
            : deterministicNodeId(sourceId, `${prefix}/${idx}:${spec.title}`);
        activeNodeId = candidateId;
        knownNodeIds.add(candidateId);
        existingByParentAndTitle.set(matchKey, candidateId);
        const meta: MindNodeMeta | undefined = spec.conceptSlug
          ? { conceptSlug: spec.conceptSlug }
          : undefined;
        ops.push({
          type: "create_node",
          node: {
            id: candidateId,
            parentId: requestedParent,
            title: spec.title,
            ...(spec.summary ? { summary: spec.summary } : {}),
            badges: spec.badges,
            ...(meta ? { meta } : {}),
            collapsed: false,
            humanEdited: false,
            locked: false,
          },
        });
      }

      if (spec.children && spec.children.length > 0) {
        visit(spec.children, activeNodeId, `${prefix}/${idx}`);
      }
    });
  };

  visit(specs, defaultParentId, "root");
  return ops;
}

export async function compileSourceIntoVault(
  vault: MindVault,
  sourceId: string,
  options: CompileOptions & {
    mapId?: string;
    parentNodeId?: string;
  } = {},
): Promise<{
  compiledSlugs: string[];
  patchBatch?: MindPatchBatch;
  appliedCount: number;
}> {
  const now = options.now ?? new Date().toISOString();
  const source = vault.getSource(sourceId);
  if (!source) {
    throw new Error(`Source not found: ${sourceId}`);
  }
  const rawContent = vault.readSourceText(source.relPath);
  const mapId = options.mapId ?? vault.getDefaultMapId();
  const targetMap = vault.ensureMap(mapId, "MindGrove", now);
  const defaultParentId =
    options.parentNodeId && targetMap.nodes[options.parentNodeId]
      ? options.parentNodeId
      : targetMap.rootId;

  let draft: CompilationDraft;
  if (options.modelClient) {
    const prompt = buildCompilationPrompt(
      source,
      rawContent,
      vault.listConceptCards(),
      targetMap,
    );
    const rawJson = await options.modelClient.completeJson(prompt);
    draft = parseModelCompilationDraft(rawJson, source);
  } else {
    draft = extractStructuralDraft(source, rawContent, defaultParentId);
  }

  const allKnownSlugs = new Set<string>([
    ...vault.listConceptCards().map((c) => c.frontmatter.slug),
    ...draft.concepts.map((c) => c.slug),
  ]);

  const compiledSlugs: string[] = [];
  for (const spec of draft.concepts) {
    const existing = vault.getConceptCard(spec.slug);
    const validLinks = spec.links.filter(
      (link) => link !== spec.slug && allKnownSlugs.has(link),
    );
    if (existing && existing.frontmatter.humanVerified) {
      const mergedBody = existing.body.includes(source.relPath)
        ? existing.body
        : `${existing.body}\n\n---\n\n${spec.body}`;
      const { valid: citations } = extractInlineCitations(mergedBody);
      vault.writeConceptCard({
        frontmatter: {
          ...existing.frontmatter,
          sources: Array.from(
            new Set([...existing.frontmatter.sources, source.relPath]),
          ),
          links: Array.from(
            new Set([...existing.frontmatter.links, ...validLinks]),
          ),
          hasConflict:
            existing.frontmatter.hasConflict || Boolean(spec.hasConflict),
          updatedAt: now,
        },
        body: mergedBody,
        citations,
      });
    } else {
      const { valid: citations } = extractInlineCitations(spec.body);
      vault.writeConceptCard({
        frontmatter: {
          slug: spec.slug,
          title: spec.title,
          summary: spec.summary,
          status:
            existing?.frontmatter.status === "reviewed" ? "stale" : "draft",
          tags: Array.from(
            new Set([...(existing?.frontmatter.tags ?? []), ...spec.tags]),
          ),
          sources: Array.from(
            new Set([...(existing?.frontmatter.sources ?? []), source.relPath]),
          ),
          links: Array.from(
            new Set([...(existing?.frontmatter.links ?? []), ...validLinks]),
          ),
          humanVerified: false,
          hasConflict: Boolean(spec.hasConflict),
          updatedAt: now,
        },
        body: existing ? `${existing.body}\n\n---\n\n${spec.body}` : spec.body,
        citations,
      });
    }
    compiledSlugs.push(spec.slug);
  }

  const operations = buildPatchOperationsFromNodes(
    targetMap,
    source.id,
    draft.nodes,
    defaultParentId,
  );

  if (operations.length === 0) {
    vault.rebuildIndexMarkdown(now);
    return { compiledSlugs, appliedCount: 0 };
  }

  const patchBatch: MindPatchBatch = {
    batchId: `compile-${source.id}-${Date.now()}`,
    mapId,
    actor: "agent",
    reason: `compile ${source.id}`,
    sourceIds: [source.id],
    operations,
    createdAt: now,
  };
  const patchResult = vault.applyMapPatch(patchBatch, now);

  return {
    compiledSlugs,
    patchBatch,
    appliedCount: patchResult.appliedCount,
  };
}

export async function ingestAndCompile(
  vault: MindVault,
  input: IngestInput,
  options: CompileOptions = {},
): Promise<IngestResult> {
  const now = options.now ?? new Date().toISOString();
  const { source, deduplicated } = vault.ingestSource(input, now);
  if (input.autoCompile === false || deduplicated) {
    return {
      source,
      deduplicated,
      compiledSlugs: [],
      appliedCount: 0,
    };
  }
  const compiled = await compileSourceIntoVault(vault, source.id, {
    ...options,
    now,
    mapId: input.mapId,
    parentNodeId: input.parentNodeId,
  });
  return {
    source,
    deduplicated,
    compiledSlugs: compiled.compiledSlugs,
    ...(compiled.patchBatch ? { patchBatch: compiled.patchBatch } : {}),
    appliedCount: compiled.appliedCount,
  };
}
