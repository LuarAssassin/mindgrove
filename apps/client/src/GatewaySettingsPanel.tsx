import type { ModelApiFormat } from "@every-mind/contracts";
import type { WorkbenchState } from "./workbench-state";
import { Text, View } from "nsh";
import { Input } from "nsh/base";

export interface GatewaySettingsPanelProps {
  state: WorkbenchState;
}

const API_FORMATS: readonly ModelApiFormat[] = [
  "openai-completions",
  "openai-responses",
  "anthropic-messages",
  "google-generative-ai",
];

export function GatewaySettingsPanel(props: GatewaySettingsPanelProps) {
  const { state } = props;

  return (
    <View testID="gateway-settings-panel" style={{ gap: 14 }}>
      <View
        style={{
          padding: 10,
          borderRadius: 8,
          backgroundColor: "#f8fafc",
          borderWidth: 1,
          borderColor: "#e2e8f0",
          gap: 4,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#0f172a" }}>
          当前生效模型（pi-ai 统一网关）
        </Text>
        <Text style={{ fontSize: 12, color: "#475569" }}>
          {state.selection().compileModel
            ? `${state.selection().compileModel!.providerId} / ${state.selection().compileModel!.modelId}`
            : "未配置 API Key（使用离线确定性结构化蒸馏）"}
        </Text>
      </View>

      <View
        style={{
          padding: 10,
          borderRadius: 8,
          backgroundColor: "#ffffff",
          borderWidth: 1,
          borderColor: "#e2e8f0",
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#0f172a" }}>
          添加 / 更新自定义 Coding Plan 或 BYOK 供应商
        </Text>
        <Input
          testID="gateway-provider-id"
          placeholder="供应商 ID（如 coding-plan / deepseek）"
          value={state.customProviderId()}
          onChange={(e) => state.customProviderId.set(e.value)}
          style={{
            fontSize: 12,
            color: "#0f172a",
            backgroundColor: "#f8fafc",
            borderWidth: 1,
            borderColor: "#cbd5e1",
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 6,
          }}
        />
        <Input
          testID="gateway-provider-baseurl"
          placeholder="Base URL（如 https://api.deepseek.com/v1）"
          value={state.customProviderBaseUrl()}
          onChange={(e) => state.customProviderBaseUrl.set(e.value)}
          style={{
            fontSize: 12,
            color: "#0f172a",
            backgroundColor: "#f8fafc",
            borderWidth: 1,
            borderColor: "#cbd5e1",
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 6,
          }}
        />
        <Input
          testID="gateway-provider-model"
          placeholder="默认模型 ID（如 deepseek-chat / gpt-4.1）"
          value={state.customProviderModel()}
          onChange={(e) => state.customProviderModel.set(e.value)}
          style={{
            fontSize: 12,
            color: "#0f172a",
            backgroundColor: "#f8fafc",
            borderWidth: 1,
            borderColor: "#cbd5e1",
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 6,
          }}
        />
        <Input
          testID="gateway-provider-apikey"
          placeholder="API Key（通过本地 secret.key AES-256-GCM 密封）"
          value={state.customProviderKey()}
          onChange={(e) => state.customProviderKey.set(e.value)}
          style={{
            fontSize: 12,
            color: "#0f172a",
            backgroundColor: "#f8fafc",
            borderWidth: 1,
            borderColor: "#cbd5e1",
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 6,
          }}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          <Each of={API_FORMATS} key={(fmt) => fmt}>
            {(fmt) => (
              <View
                onPress={() => state.customProviderFormat.set(fmt())}
                style={{
                  paddingHorizontal: 6,
                  paddingVertical: 3,
                  borderRadius: 4,
                  borderWidth: 1,
                  borderColor:
                    state.customProviderFormat() === fmt()
                      ? "#2563eb"
                      : "#cbd5e1",
                  backgroundColor:
                    state.customProviderFormat() === fmt()
                      ? "#eff6ff"
                      : "#ffffff",
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    color:
                      state.customProviderFormat() === fmt()
                        ? "#1d4ed8"
                        : "#475569",
                  }}
                >
                  {fmt()}
                </Text>
              </View>
            )}
          </Each>
        </View>
        <View
          testID="gateway-save-button"
          onPress={() => {
            void state.saveCustomProvider();
          }}
          style={{
            paddingVertical: 7,
            borderRadius: 6,
            backgroundColor: "#2563eb",
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "600", color: "#ffffff" }}>
            保存并加密 API Key
          </Text>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#0f172a" }}>
          已登记供应商与模型切换
        </Text>
        <Each of={state.providers()} key={(p) => p.id}>
          {(provider) => (
            <View
              style={{
                padding: 10,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: "#e2e8f0",
                backgroundColor: "#ffffff",
                gap: 6,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ fontSize: 12, fontWeight: "600", color: "#0f172a" }}
                >
                  {provider().name} ({provider().id})
                </Text>
                <View
                  onPress={() => {
                    void state.discoverModels(provider().id);
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 4,
                    borderWidth: 1,
                    borderColor: "#cbd5e1",
                    backgroundColor: "#f8fafc",
                  }}
                >
                  <Text style={{ fontSize: 11, color: "#334155" }}>
                    {state.discoveringProviderId() === provider().id
                      ? "拉取中…"
                      : "拉取模型"}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 11, color: "#64748b" }}>
                {provider().hasApiKey ? "密钥已密封" : "未填密钥"} ·{" "}
                {provider().apiFormat}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                <Each of={provider().models} key={(m) => m}>
                  {(modelId) => {
                    const isSelected = () =>
                      state.selection().compileModel?.providerId ===
                        provider().id &&
                      state.selection().compileModel?.modelId === modelId();
                    return (
                      <View
                        onPress={() => {
                          void state.selectCompileModel(
                            provider().id,
                            modelId(),
                          );
                        }}
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 3,
                          borderRadius: 4,
                          borderWidth: 1,
                          borderColor: isSelected() ? "#2563eb" : "#cbd5e1",
                          backgroundColor: isSelected() ? "#eff6ff" : "#f8fafc",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            color: isSelected() ? "#1d4ed8" : "#334155",
                          }}
                        >
                          {modelId()}
                        </Text>
                      </View>
                    );
                  }}
                </Each>
              </View>
            </View>
          )}
        </Each>
      </View>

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
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#0f172a" }}>
          防知识库中毒确定性体检（Lint）
        </Text>
        <If
          when={state.lintIssues().length === 0}
          else={
            <View style={{ gap: 4 }}>
              <Each
                of={state.lintIssues()}
                key={(issue, idx) =>
                  `${issue.code}-${issue.target}-${String(idx)}`
                }
              >
                {(issue) => (
                  <Text style={{ fontSize: 11, color: "#b91c1c" }}>
                    [{issue().code}] {issue().target}: {issue().message}
                  </Text>
                )}
              </Each>
            </View>
          }
        >
          <Text style={{ fontSize: 12, color: "#15803d" }}>
            全部概念卡引文与链接校验通过（0 异常）。
          </Text>
        </If>
      </View>
    </View>
  );
}
