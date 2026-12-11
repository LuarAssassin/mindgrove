import type { MindMapDocument } from "@every-mind/contracts";
import { Text, View } from "nsh";

export interface WorkspaceProps {
  map?: MindMapDocument;
}

export function workspaceHeading(map?: MindMapDocument): string {
  return map ? map.title : "Every Mind";
}

export function Workspace(props: WorkspaceProps) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text>{workspaceHeading(props.map)}</Text>
    </View>
  );
}
