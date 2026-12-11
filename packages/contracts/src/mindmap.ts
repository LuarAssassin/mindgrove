export interface MindNodeBadge {
  label: string;
  tone?: "neutral" | "accent" | "warn" | "conflict";
}

export interface MindNode {
  id: string;
  parentId: string | null;
  title: string;
  summary?: string;
  badges: MindNodeBadge[];
  conceptSlug?: string;
  childIds: string[];
  collapsed: boolean;
  humanEdited: boolean;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MindMapDocument {
  id: string;
  title: string;
  rootId: string;
  nodes: Record<string, MindNode>;
  createdAt: string;
  updatedAt: string;
}

export type MindPatchActor = "human" | "agent";

export type MindPatchOperation =
  | {
      type: "create_node";
      node: Omit<MindNode, "childIds" | "createdAt" | "updatedAt">;
      index?: number;
    }
  | {
      type: "update_node";
      id: string;
      title?: string;
      summary?: string;
      badges?: MindNodeBadge[];
      conceptSlug?: string | null;
    }
  | {
      type: "move_node";
      id: string;
      newParentId: string;
      index?: number;
    }
  | {
      type: "delete_node";
      id: string;
    }
  | {
      type: "set_collapsed";
      id: string;
      collapsed: boolean;
    }
  | {
      type: "lock_node";
      id: string;
      locked: boolean;
    };

export interface MindPatchBatch {
  batchId: string;
  mapId: string;
  actor: MindPatchActor;
  reason: string;
  sourceIds: string[];
  operations: MindPatchOperation[];
  createdAt: string;
}
