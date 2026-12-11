import type { MindMapDocument, MindNodeMeta } from "@every-mind/contracts";
import { createMindMap } from "nsh-mindmap/core";

export {
  searchVault,
  type SearchVaultOptions,
  tokenizeZhEn,
} from "./bm25";
export {
  buildCompilationPrompt,
  type CompileOptions,
  compileSourceIntoVault,
  ingestAndCompile,
  type KnowledgeModelClient,
  parseModelCompilationDraft,
} from "./compiler";
export { lintVault } from "./lint";
export {
  extractInlineCitations,
  extractWikilinks,
  parseConceptMarkdown,
  serializeConceptMarkdown,
  slugifyConcept,
} from "./markdown-card";
export {
  type CompilationDraft,
  type DraftConceptSpec,
  type DraftNodeSpec,
  extractStructuralDraft,
} from "./structural-draft";
export { MindVault } from "./vault";

export function createEmptyMindMap(
  id: string,
  title: string,
  now = new Date().toISOString(),
): MindMapDocument {
  return createMindMap<MindNodeMeta>(id, title, now);
}
