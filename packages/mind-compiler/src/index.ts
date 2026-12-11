import type { MindMapDocument, MindNodeMeta } from "@every-mind/contracts";
import { createMindMap } from "nsh-mindmap/core";

export function createEmptyMindMap(
  id: string,
  title: string,
  now = new Date().toISOString(),
): MindMapDocument {
  return createMindMap<MindNodeMeta>(id, title, now);
}
