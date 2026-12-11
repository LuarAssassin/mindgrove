import type { WorkbenchState } from "./workbench-state";
import { Text, View } from "nsh";
import { Input } from "nsh/base";

export interface QaDrawerPanelProps {
  state: WorkbenchState;
}

export function QaDrawerPanel(props: QaDrawerPanelProps) {
  const { state } = props;

  return (
    <View testID="drawer-qa-panel" style={{ gap: 10 }}>
      <Text style={{ fontSize: 12, color: "#475569" }}>
        基于已积累的 L1 检索与 L3 原文切片作答，答案自带行级出处。
      </Text>
      <Input
        testID="qa-question-input"
        multiline
        placeholder="针对已有知识树提问…"
        value={state.qaInput()}
        onChange={(e) => state.qaInput.set(e.value)}
        style={{
          minHeight: 72,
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
        testID="qa-submit-button"
        onPress={() => {
          if (!state.qaLoading()) void state.submitQa();
        }}
        style={{
          paddingVertical: 8,
          borderRadius: 8,
          backgroundColor: "#2563eb",
          alignItems: "center",
          opacity: state.qaLoading() ? 0.6 : 1,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#ffffff" }}>
          {state.qaLoading() ? "正在溯源检索…" : "发起溯源问答"}
        </Text>
      </View>

      <If when={state.qaAnswer()}>
        {(qa) => (
          <View
            testID="qa-answer-box"
            style={{
              padding: 10,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: "#cbd5e1",
              backgroundColor: "#f8fafc",
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: "#1d4ed8" }}>
              模式：{qa().mode}
            </Text>
            <Text style={{ fontSize: 12, color: "#0f172a" }}>
              {qa().answer}
            </Text>
          </View>
        )}
      </If>
    </View>
  );
}
