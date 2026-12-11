import type {
  MindMapDocument as GenericMindMapDocument,
  MindNode as GenericMindNode,
  MindPatchBatch as GenericMindPatchBatch,
  MindPatchOperation as GenericMindPatchOperation,
  MindNodeBadge,
  MindPatchActor,
  MindPatchRejection,
  MindPatchResult,
} from "nsh-mindmap/core";

export interface MindNodeMeta {
  conceptSlug?: string;
}

export type MindNode = GenericMindNode<MindNodeMeta>;
export type MindMapDocument = GenericMindMapDocument<MindNodeMeta>;
export type MindPatchOperation = GenericMindPatchOperation<MindNodeMeta>;
export type MindPatchBatch = GenericMindPatchBatch<MindNodeMeta>;

export type {
  MindNodeBadge,
  MindPatchActor,
  MindPatchRejection,
  MindPatchResult,
};
