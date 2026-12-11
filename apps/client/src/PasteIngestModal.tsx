import type { WorkbenchState } from "./workbench-state";
import { Text, View } from "nsh";
import { Input } from "nsh/base";

export interface PasteIngestModalProps {
  state: WorkbenchState;
}

export function PasteIngestModal(props: PasteIngestModalProps) {
  const { state } = props;

  return (
    <If when={state.pasteModalOpen()}>
      <View
        testID="paste-ingest-modal"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          backgroundColor: "#0f172a66",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <View
          style={{
            width: 560,
            maxWidth: "100%",
            backgroundColor: "#ffffff",
            borderRadius: 12,
            borderWidth: 1,
            borderColor: "#cbd5e1",
            padding: 16,
            gap: 12,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#0f172a" }}>
              粘贴 LLM 回答或知识原料
            </Text>
            <View
              testID="paste-modal-close"
              onPress={() => {
                state.pasteModalOpen.set(false);
              }}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: "#f1f5f9",
              }}
            >
              <Text style={{ fontSize: 12, color: "#475569" }}>关闭</Text>
            </View>
          </View>

          <Input
            testID="paste-title-input"
            placeholder="主题标题（可选，留空自动从正文提炼）"
            value={state.pasteTitle()}
            onChange={(event) => {
              state.pasteTitle.set(event.value);
            }}
            style={{
              fontSize: 13,
              color: "#0f172a",
              backgroundColor: "#f8fafc",
              borderWidth: 1,
              borderColor: "#cbd5e1",
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          />

          <Input
            testID="paste-content-input"
            multiline
            placeholder="直接粘贴来自 ChatGPT / Claude / Gemini / DeepSeek 或本地智能体的问答与总结，系统将自动剥离过程流水、提纯原理并挂载到导图…"
            value={state.pasteContent()}
            onChange={(event) => {
              state.pasteContent.set(event.value);
            }}
            style={{
              minHeight: 180,
              fontSize: 13,
              color: "#0f172a",
              backgroundColor: "#f8fafc",
              borderWidth: 1,
              borderColor: "#cbd5e1",
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              gap: 8,
            }}
          >
            <View
              onPress={() => {
                state.pasteModalOpen.set(false);
              }}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: "#cbd5e1",
                backgroundColor: "#ffffff",
              }}
            >
              <Text style={{ fontSize: 12, color: "#475569" }}>取消</Text>
            </View>
            <View
              testID="paste-submit-button"
              onPress={() => {
                if (!state.ingesting()) {
                  void state.submitPasteIngest();
                }
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: "#2563eb",
                opacity: state.ingesting() ? 0.6 : 1,
              }}
            >
              <Text
                style={{ fontSize: 12, fontWeight: "600", color: "#ffffff" }}
              >
                {state.ingesting() ? "正在蒸馏入树…" : "蒸馏并入树"}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </If>
  );
}
