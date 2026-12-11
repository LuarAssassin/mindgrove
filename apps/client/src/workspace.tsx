import type { MindMapDocument, MindNodeMeta } from "@every-mind/contracts";
import { signal, Text, View } from "nsh";
import { createMindMap, MindMapCanvas } from "nsh-mindmap";

export interface WorkspaceProps {
  map?: MindMapDocument;
}

export function workspaceHeading(map?: MindMapDocument): string {
  return map ? map.title : "MindGrove";
}

export function Workspace(props: WorkspaceProps) {
  const initial =
    props.map ??
    createMindMap<MindNodeMeta>(
      "main",
      "MindGrove",
      "2026-12-11T00:00:00.000Z",
    );
  const doc = signal(initial);
  const selectedId = signal<string | undefined>(initial.rootId);
  const isEmpty = () => Object.keys(doc().nodes).length <= 1;

  return (
    <View style={{ flex: 1 }}>
      <MindMapCanvas
        document={doc}
        selectedId={selectedId}
        onSelect={(id) => selectedId.set(id)}
      />
      <If when={isEmpty()}>
        <View
          style={{
            position: "absolute",
            right: 16,
            bottom: 16,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: "#ffffff",
            borderWidth: 1,
            borderColor: "#cbd5e1",
          }}
        >
          <Text style={{ fontSize: 12, color: "#475569" }}>
            Paste LLM answer or open Q&A to grow your map
          </Text>
        </View>
      </If>
    </View>
  );
}
