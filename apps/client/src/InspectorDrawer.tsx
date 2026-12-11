import type { DrawerTab, WorkbenchState } from "./workbench-state";
import { formatLineCitation } from "@every-mind/contracts";
import { Scroll, Text, View } from "nsh";
import { GatewaySettingsPanel } from "./GatewaySettingsPanel";
import { QaDrawerPanel } from "./QaDrawerPanel";

export interface InspectorDrawerProps {
  state: WorkbenchState;
}

const TABS: readonly { id: DrawerTab; label: string }[] = [
  { id: "card", label: "概念卡 L2/L3" },
  { id: "qa", label: "溯源问答" },
  { id: "gateway", label: "网关 & 体检" },
];

export function InspectorDrawer(props: InspectorDrawerProps) {
  const { state } = props;
  const ctrl = state.controller;

  return (
    <If when={state.drawerOpen()}>
      <View
        testID="inspector-drawer"
        style={{
          width: 380,
          maxWidth: "45%",
          backgroundColor: "#ffffff",
          borderLeftWidth: 1,
          borderColor: "#e2e8f0",
          flexDirection: "column",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 10,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderColor: "#e2e8f0",
            gap: 6,
          }}
        >
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Each of={TABS} key={(tab) => tab.id}>
              {(tab) => {
                const active = () => state.drawerTab() === tab().id;
                return (
                  <View
                    testID={`drawer-tab-${tab().id}`}
                    onPress={() => state.drawerTab.set(tab().id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 6,
                      backgroundColor: active() ? "#eff6ff" : "#f8fafc",
                      borderWidth: 1,
                      borderColor: active() ? "#93c5fd" : "#e2e8f0",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: active() ? "600" : "500",
                        color: active() ? "#1d4ed8" : "#475569",
                      }}
                    >
                      {tab().label}
                    </Text>
                  </View>
                );
              }}
            </Each>
          </View>
          <View
            testID="drawer-close-button"
            onPress={() => state.drawerOpen.set(false)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: "#f1f5f9",
            }}
          >
            <Text style={{ fontSize: 11, color: "#475569" }}>收起</Text>
          </View>
        </View>

        <Scroll style={{ flex: 1 }}>
          <View style={{ padding: 12, gap: 12 }}>
            <If when={state.drawerTab() === "card"}>
              <View testID="drawer-card-panel" style={{ gap: 12 }}>
                <If when={state.selectedNode()}>
                  {(node) => (
                    <View
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        backgroundColor: "#f8fafc",
                        borderWidth: 1,
                        borderColor: "#e2e8f0",
                        gap: 6,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: "700",
                            color: "#0f172a",
                            flex: 1,
                          }}
                        >
                          {node().title}
                        </Text>
                        <View
                          testID="drawer-toggle-lock"
                          onPress={() => {
                            ctrl.toggleLock(node().id);
                          }}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: node().locked ? "#d97706" : "#cbd5e1",
                            backgroundColor: node().locked
                              ? "#fef3c7"
                              : "#ffffff",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              color: node().locked ? "#92400e" : "#475569",
                            }}
                          >
                            {node().locked ? "已锁定防覆盖" : "锁定节点"}
                          </Text>
                        </View>
                      </View>
                      <If when={Boolean(node().summary)}>
                        <Text style={{ fontSize: 12, color: "#475569" }}>
                          {node().summary}
                        </Text>
                      </If>
                    </View>
                  )}
                </If>

                <If when={state.cardLoading()}>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>
                    正在加载 L2 概念卡…
                  </Text>
                </If>

                <If
                  when={state.activeCard()}
                  else={
                    <Text style={{ fontSize: 12, color: "#64748b" }}>
                      当前节点尚未绑定概念卡。粘贴原料蒸馏后，点击带概念卡角标的节点可查看
                      L2 卡片与 L3 原文行切片。
                    </Text>
                  }
                >
                  {(card) => (
                    <View
                      testID="active-concept-card"
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: "#cbd5e1",
                        backgroundColor: "#ffffff",
                        gap: 10,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: "700",
                            color: "#0f172a",
                            flex: 1,
                          }}
                        >
                          {card().frontmatter.title}
                        </Text>
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor:
                              card().frontmatter.status === "reviewed"
                                ? "#dcfce7"
                                : "#fef3c7",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              color:
                                card().frontmatter.status === "reviewed"
                                  ? "#166534"
                                  : "#92400e",
                            }}
                          >
                            {card().frontmatter.status}
                          </Text>
                        </View>
                      </View>

                      <Text style={{ fontSize: 12, color: "#334155" }}>
                        {card().body}
                      </Text>

                      <If when={card().frontmatter.status !== "reviewed"}>
                        <View
                          testID="card-mark-reviewed"
                          onPress={() => {
                            void state.reviewActiveCard();
                          }}
                          style={{
                            alignSelf: "flex-start",
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: "#16a34a",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "600",
                              color: "#ffffff",
                            }}
                          >
                            人工审阅确认（reviewed）
                          </Text>
                        </View>
                      </If>

                      <View style={{ gap: 6 }}>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: "#475569",
                          }}
                        >
                          L3 行级原文锚点（点击核验原文）
                        </Text>
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 6,
                          }}
                        >
                          <Each
                            of={card().citations}
                            key={(cit) =>
                              `${cit.relPath}:${String(cit.startLine)}-${String(cit.endLine)}`
                            }
                          >
                            {(cit) => (
                              <View
                                testID={`citation-chip-${String(cit().startLine)}-${String(cit().endLine)}`}
                                onPress={() => {
                                  void state.loadSourceSlice(cit());
                                }}
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  borderRadius: 6,
                                  backgroundColor: "#eff6ff",
                                  borderWidth: 1,
                                  borderColor: "#93c5fd",
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: "600",
                                    color: "#1d4ed8",
                                  }}
                                >
                                  {formatLineCitation(cit())}
                                </Text>
                              </View>
                            )}
                          </Each>
                        </View>
                      </View>
                    </View>
                  )}
                </If>

                <If when={state.sliceLoading()}>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>
                    正在读取 L3 不可变原文切片…
                  </Text>
                </If>

                <If when={state.activeSlice()}>
                  {(slice) => (
                    <View
                      testID="active-source-slice"
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        backgroundColor: "#0f172a",
                        gap: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "600",
                          color: "#93c5fd",
                        }}
                      >
                        L3 原文：{slice().relPath}（第{" "}
                        {String(slice().startLine)}–{String(slice().endLine)} 行
                        / 共 {String(slice().totalLines)} 行）
                      </Text>
                      <Text style={{ fontSize: 12, color: "#f8fafc" }}>
                        {slice().text}
                      </Text>
                    </View>
                  )}
                </If>
              </View>
            </If>

            <If when={state.drawerTab() === "qa"}>
              <QaDrawerPanel state={state} />
            </If>

            <If when={state.drawerTab() === "gateway"}>
              <GatewaySettingsPanel state={state} />
            </If>
          </View>
        </Scroll>
      </View>
    </If>
  );
}
