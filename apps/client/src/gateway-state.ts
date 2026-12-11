import type {
  GatewaySelection,
  LintIssue,
  ModelApiFormat,
  ModelProviderConfig,
} from "@every-mind/contracts";
import type { Signal } from "nsh";
import type { HostApi } from "./host-api";
import { signal } from "nsh";

export function createGatewayState(
  api: HostApi,
  errorMessage: Signal<string | null>,
  noticeMessage: Signal<string | null>,
) {
  const providers = signal<ModelProviderConfig[]>([]);
  const selection = signal<GatewaySelection>({});
  const lintIssues = signal<LintIssue[]>([]);
  const discoveringProviderId = signal<string | null>(null);

  const customProviderId = signal("coding-plan");
  const customProviderName = signal("Custom Coding Plan");
  const customProviderFormat = signal<ModelApiFormat>("openai-completions");
  const customProviderBaseUrl = signal("https://api.openai.com/v1");
  const customProviderKey = signal("");
  const customProviderModel = signal("gpt-4.1");

  async function refreshGatewayAndLint(): Promise<void> {
    const [nextProviders, nextSelection, nextIssues] = await Promise.all([
      api.listProviders(),
      api.getSelection(),
      api.lint(),
    ]);
    providers.set(nextProviders);
    selection.set(nextSelection);
    lintIssues.set(nextIssues);
  }

  async function saveCustomProvider(): Promise<void> {
    errorMessage.set(null);
    try {
      const saved = await api.upsertProvider({
        id: customProviderId().trim() || "coding-plan",
        name: customProviderName().trim() || "Custom Coding Plan",
        apiFormat: customProviderFormat(),
        baseUrl: customProviderBaseUrl().trim(),
        ...(customProviderKey().trim()
          ? { apiKey: customProviderKey().trim() }
          : {}),
        defaultModelId: customProviderModel().trim() || "gpt-4.1",
        codingPlan: true,
        enabled: true,
      });
      customProviderKey.set("");
      await refreshGatewayAndLint();
      noticeMessage.set(`已加密保存网关供应商：${saved.name}`);
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "保存供应商失败",
      );
    }
  }

  async function discoverModels(providerId: string): Promise<void> {
    discoveringProviderId.set(providerId);
    try {
      const res = await api.discoverProviderModels(providerId);
      await refreshGatewayAndLint();
      noticeMessage.set(
        `已拉取 ${providerId} 模型 ${String(res.descriptors.length)} 个（${res.source}）`,
      );
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "拉取模型列表失败",
      );
    } finally {
      discoveringProviderId.set(null);
    }
  }

  async function selectCompileModel(
    providerId: string,
    modelId: string,
  ): Promise<void> {
    try {
      const next = await api.setSelection({
        compileModel: { providerId, modelId },
        chatModel: { providerId, modelId },
      });
      selection.set(next);
      noticeMessage.set(`当前编译与问答模型：${providerId}/${modelId}`);
    } catch (error) {
      errorMessage.set(error instanceof Error ? error.message : "切换模型失败");
    }
  }

  return {
    providers,
    selection,
    lintIssues,
    discoveringProviderId,
    customProviderId,
    customProviderName,
    customProviderFormat,
    customProviderBaseUrl,
    customProviderKey,
    customProviderModel,
    refreshGatewayAndLint,
    saveCustomProvider,
    discoverModels,
    selectCompileModel,
  };
}
