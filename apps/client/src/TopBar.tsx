import type { WorkbenchState } from "./workbench-state";
import { Text, View } from "nsh";
import { Input } from "nsh/base";

export interface TopBarProps {
  state: WorkbenchState;
}

function ActionPill(props: {
  testID?: string;
  label: string;
  active?: boolean;
  primary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <View
      testID={props.testID}
      onPress={() => {
        if (!props.disabled) props.onPress();
      }}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: props.primary
          ? "#2563eb"
          : props.active
            ? "#93c5fd"
            : "#cbd5e1",
        backgroundColor: props.primary
          ? "#2563eb"
          : props.active
            ? "#eff6ff"
            : "#ffffff",
        opacity: props.disabled ? 0.45 : 1,
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: props.primary || props.active ? "600" : "500",
          color: props.primary
            ? "#ffffff"
            : props.active
              ? "#1d4ed8"
              : "#334155",
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

export function TopBar(props: TopBarProps) {
  const { state } = props;
  const ctrl = state.controller;

  return (
    <View
      style={{
        backgroundColor: "#ffffff",
        borderBottomWidth: 1,
        borderColor: "#e2e8f0",
        paddingHorizontal: 12,
        paddingVertical: 8,
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text
            style={{
              fontSize: 15,
              fontWeight: "700",
              color: "#0f172a",
            }}
          >
            {ctrl.document().title || "MindGrove"}
          </Text>
          <View
            testID="host-status-badge"
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: state.hostOnline() ? "#dcfce7" : "#fef3c7",
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: "600",
                color: state.hostOnline() ? "#166534" : "#92400e",
              }}
            >
              {state.hostOnline() ? "Host 在线" : "离线本地"}
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            flex: 1,
            minWidth: 200,
            maxWidth: 340,
          }}
        >
          <Input
            testID="topbar-search-input"
            placeholder="L1 检索概念、数据或关键词…"
            value={state.searchQuery()}
            onChange={(event) => {
              state.searchQuery.set(event.value);
              if (!event.value.trim()) state.searchHits.set([]);
            }}
            onSubmit={(event) => {
              state.searchQuery.set(event.text);
              void state.runSearch(event.text);
            }}
            style={{
              flex: 1,
              fontSize: 12,
              color: "#0f172a",
              backgroundColor: "#f8fafc",
              borderWidth: 1,
              borderColor: "#cbd5e1",
              borderRadius: 6,
              paddingHorizontal: 8,
              paddingVertical: 5,
            }}
          />
          <ActionPill
            testID="topbar-search-submit"
            label={state.searching() ? "检索中" : "检索"}
            onPress={() => {
              void state.runSearch();
            }}
          />
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <ActionPill
            testID="topbar-paste-button"
            label="+ 粘贴蒸馏"
            primary
            onPress={() => {
              state.pasteModalOpen.set(true);
            }}
          />
          <ActionPill
            testID="topbar-toggle-view"
            label={
              state.effectiveViewMode() === "canvas" ? "切换大纲" : "切换导图"
            }
            onPress={() => {
              state.viewPreference.set(
                state.effectiveViewMode() === "canvas" ? "outline" : "canvas",
              );
            }}
          />
          <ActionPill
            testID="topbar-toggle-layout"
            label={
              ctrl.layoutMode() === "logic-right" ? "平衡导图" : "右侧逻辑图"
            }
            onPress={() => {
              ctrl.setLayoutMode(
                ctrl.layoutMode() === "logic-right"
                  ? "mindmap-balanced"
                  : "logic-right",
              );
            }}
          />
          <ActionPill
            testID="topbar-undo"
            label="撤销"
            disabled={!ctrl.canUndo()}
            onPress={() => {
              ctrl.undo();
            }}
          />
          <ActionPill
            testID="topbar-redo"
            label="重做"
            disabled={!ctrl.canRedo()}
            onPress={() => {
              ctrl.redo();
            }}
          />
          <ActionPill
            testID="topbar-fit-view"
            label="居中"
            onPress={() => {
              ctrl.fitToView(undefined, { animated: true });
            }}
          />
          <ActionPill
            testID="topbar-export-png"
            label="导出 PNG"
            onPress={() => {
              void state.exportPngSnapshot();
            }}
          />
          <ActionPill
            testID="topbar-toggle-drawer"
            label={state.drawerOpen() ? "收起面板" : "溯源 / 问答"}
            active={state.drawerOpen()}
            onPress={() => {
              state.drawerOpen.update((open) => !open);
            }}
          />
        </View>
      </View>

      <If when={state.searchHits().length > 0}>
        <View
          testID="search-hits-bar"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
            paddingTop: 4,
            borderTopWidth: 1,
            borderColor: "#f1f5f9",
          }}
        >
          <Each of={state.searchHits()} key={(item) => item.slug}>
            {(hit) => (
              <View
                testID={`search-hit-${hit().slug}`}
                onPress={() => {
                  void state.focusSearchHit(hit());
                }}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  backgroundColor: "#eff6ff",
                  borderWidth: 1,
                  borderColor: "#bfdbfe",
                }}
              >
                <Text
                  style={{ fontSize: 12, fontWeight: "600", color: "#1d4ed8" }}
                >
                  {hit().title}
                </Text>
                <Text style={{ fontSize: 11, color: "#475569" }}>
                  {hit().summary}
                </Text>
              </View>
            )}
          </Each>
        </View>
      </If>
    </View>
  );
}
