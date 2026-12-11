import type { MindMapDocument, MindNodeMeta } from "@every-mind/contracts";
import type {
  CustomContextMenuItem,
  MindMapContextMenuContext,
  MindMapNodeSlotContext,
  MindMapOutlineRowSlotContext,
} from "nsh-mindmap";
import type { HostApi } from "./host-api";
import { Text, View } from "nsh";
import { MindMapCanvas, MindMapOutline } from "nsh-mindmap";
import { EmptyGuideOverlay } from "./EmptyGuideOverlay";
import { InspectorDrawer } from "./InspectorDrawer";
import { PasteIngestModal } from "./PasteIngestModal";
import { TopBar } from "./TopBar";
import { createWorkbenchState } from "./workbench-state";

export interface WorkspaceProps {
  map?: MindMapDocument;
  hostApi?: HostApi;
  hostBaseUrl?: string;
  autoConnect?: boolean;
}

export function workspaceHeading(map?: MindMapDocument): string {
  return map ? map.title : "MindGrove";
}

export function Workspace(props: WorkspaceProps) {
  const state = createWorkbenchState({
    initialMap: props.map,
    hostApi: props.hostApi,
    hostBaseUrl: props.hostBaseUrl,
    autoConnect: props.autoConnect,
  });

  const renderNodeAccessory = (ctx: MindMapNodeSlotContext<MindNodeMeta>) => (
    <If when={Boolean(ctx.node().meta?.conceptSlug)}>
      <View
        testID={`node-card-pill-${ctx.nodeId}`}
        onPress={() => {
          void state.openNodeInspector(ctx.nodeId);
        }}
        style={{
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 4,
          backgroundColor: "#eff6ff",
          borderWidth: 1,
          borderColor: "#bfdbfe",
        }}
      >
        <Text style={{ fontSize: 10, fontWeight: "600", color: "#1d4ed8" }}>
          概念卡
        </Text>
      </View>
    </If>
  );

  const renderRowAccessory = (
    ctx: MindMapOutlineRowSlotContext<MindNodeMeta>,
  ) => (
    <If when={Boolean(ctx.node().meta?.conceptSlug)}>
      <View
        onPress={() => {
          void state.openNodeInspector(ctx.nodeId());
        }}
        style={{
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 4,
          backgroundColor: "#eff6ff",
          borderWidth: 1,
          borderColor: "#bfdbfe",
        }}
      >
        <Text style={{ fontSize: 10, fontWeight: "600", color: "#1d4ed8" }}>
          L2/L3
        </Text>
      </View>
    </If>
  );

  const buildContextMenuItems = (
    ctx: MindMapContextMenuContext<MindNodeMeta>,
  ): CustomContextMenuItem[] => {
    const targetId = ctx.targetNodeId;
    return [
      targetId
        ? {
            label: "查看概念卡与原文 (L2/L3)",
            onSelect: () => {
              void state.openNodeInspector(targetId);
            },
          }
        : null,
      {
        label: "粘贴新知识并蒸馏入树",
        onSelect: () => {
          if (targetId) state.controller.select(targetId);
          state.pasteModalOpen.set(true);
        },
      },
    ];
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <TopBar state={state} />

      <View style={{ flex: 1, flexDirection: "row" }}>
        <View style={{ flex: 1, position: "relative" }}>
          <If
            when={state.effectiveViewMode() === "canvas"}
            else={
              <MindMapOutline
                controller={state.controller}
                renderRowAccessory={renderRowAccessory}
                showActionBar
              />
            }
          >
            <MindMapCanvas
              controller={state.controller}
              renderNodeAccessory={renderNodeAccessory}
              contextMenu
              contextMenuItems={buildContextMenuItems}
            />
          </If>

          <EmptyGuideOverlay state={state} />

          <If when={Boolean(state.errorMessage() || state.noticeMessage())}>
            <View
              testID="workbench-status-toast"
              onPress={() => {
                state.errorMessage.set(null);
                state.noticeMessage.set(null);
              }}
              style={{
                position: "absolute",
                left: 16,
                bottom: 16,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: state.errorMessage() ? "#fca5a5" : "#bae6fd",
                backgroundColor: state.errorMessage() ? "#fef2f2" : "#f0f9ff",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  color: state.errorMessage() ? "#b91c1c" : "#0369a1",
                }}
              >
                {state.errorMessage() ?? state.noticeMessage()}
              </Text>
            </View>
          </If>
        </View>

        <InspectorDrawer state={state} />
      </View>

      <PasteIngestModal state={state} />
    </View>
  );
}
