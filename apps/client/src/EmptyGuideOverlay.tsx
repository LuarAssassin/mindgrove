import type { WorkbenchState } from "./workbench-state";
import { Text, View } from "nsh";

export interface EmptyGuideOverlayProps {
  state: WorkbenchState;
}

export function EmptyGuideOverlay(props: EmptyGuideOverlayProps) {
  const { state } = props;

  return (
    <If when={state.isEmpty()}>
      <View
        testID="empty-guide-overlay"
        style={{
          position: "absolute",
          right: 20,
          bottom: 20,
          width: 360,
          padding: 16,
          borderRadius: 12,
          backgroundColor: "#ffffff",
          borderWidth: 1,
          borderColor: "#cbd5e1",
          gap: 10,
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: "700", color: "#0f172a" }}>
          开始沉淀你的个人能力基座
        </Text>
        <Text style={{ fontSize: 12, color: "#475569" }}>
          把散落在网页端 LLM、云端 Bot
          或本地智能体的高质量回答剥离表象、蒸馏入树，或按需开启溯源问答。
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View
            testID="empty-action-paste"
            onPress={() => {
              state.pasteModalOpen.set(true);
            }}
            style={{
              flex: 1,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: "#2563eb",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#ffffff" }}>
              粘贴 LLM 回答 / 笔记
            </Text>
          </View>
          <View
            testID="empty-action-qa"
            onPress={() => {
              state.drawerOpen.set(true);
              state.drawerTab.set("qa");
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: "#f8fafc",
              borderWidth: 1,
              borderColor: "#cbd5e1",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155" }}>
              开启问答
            </Text>
          </View>
        </View>
      </View>
    </If>
  );
}
