import type { MindMapDocument } from "@every-mind/contracts";

export function createEmptyMindMap(
  id: string,
  title: string,
  now = new Date().toISOString(),
): MindMapDocument {
  const rootId = `${id}-root`;
  return {
    id,
    title,
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        title,
        badges: [],
        childIds: [],
        collapsed: false,
        humanEdited: false,
        locked: false,
        createdAt: now,
        updatedAt: now,
      },
    },
    createdAt: now,
    updatedAt: now,
  };
}
