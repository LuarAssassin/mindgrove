import type { Api, Model, ProviderStreams } from "@earendil-works/pi-ai";
import type {
  ModelApiFormat,
  ModelDescriptor,
  ModelTarget,
} from "@every-mind/contracts";
import type { KnowledgeModelClient } from "@every-mind/mind-compiler";
import type { HostStore, StoredModelProvider } from "./store.ts";
import {
  contentText,
  createModels,
  createProvider,
  lazyApi,
} from "@earendil-works/pi-ai";

function createLazyStream(api: ModelApiFormat): ProviderStreams {
  if (api === "anthropic-messages") {
    return lazyApi(async () => {
      const mod = await import("@earendil-works/pi-ai/api/anthropic-messages");
      return {
        stream: mod.stream,
        streamSimple: mod.streamSimple,
      } as ProviderStreams;
    });
  }
  if (api === "google-generative-ai") {
    return lazyApi(async () => {
      const mod = await import(
        "@earendil-works/pi-ai/api/google-generative-ai"
      );
      return {
        stream: mod.stream,
        streamSimple: mod.streamSimple,
      } as ProviderStreams;
    });
  }
  if (api === "openai-responses") {
    return lazyApi(async () => {
      const mod = await import("@earendil-works/pi-ai/api/openai-responses");
      return {
        stream: mod.stream,
        streamSimple: mod.streamSimple,
      } as ProviderStreams;
    });
  }
  return lazyApi(async () => {
    const mod = await import("@earendil-works/pi-ai/api/openai-completions");
    return {
      stream: mod.stream,
      streamSimple: mod.streamSimple,
    } as ProviderStreams;
  });
}

function buildPiModel(
  provider: StoredModelProvider,
  modelId: string,
): Model<Api> {
  return {
    id: modelId,
    name: modelId,
    api: provider.apiFormat,
    provider: provider.id,
    baseUrl: provider.baseUrl,
    reasoning: true,
    input: ["text"],
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
    contextWindow: 128_000,
    maxTokens: 16_384,
  };
}

function buildModelsUrl(provider: StoredModelProvider): {
  url: string;
  headers: Record<string, string>;
} {
  const base = provider.baseUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    accept: "application/json",
  };
  if (provider.apiFormat === "google-generative-ai") {
    const sep = base.includes("?") ? "&" : "?";
    const keyQuery = provider.apiKey
      ? `${sep}key=${encodeURIComponent(provider.apiKey)}`
      : "";
    return {
      url: `${base}/models${keyQuery}`,
      headers,
    };
  }
  if (provider.apiFormat === "anthropic-messages") {
    if (provider.apiKey) headers["x-api-key"] = provider.apiKey;
    headers["anthropic-version"] = "2023-06-01";
    const url = base.endsWith("/v1") ? `${base}/models` : `${base}/v1/models`;
    return { url, headers };
  }
  if (provider.apiKey) {
    headers.authorization = `Bearer ${provider.apiKey}`;
  }
  return { url: `${base}/models`, headers };
}

function parseDiscoveredModels(
  providerId: string,
  payload: unknown,
): ModelDescriptor[] {
  if (typeof payload !== "object" || payload === null) return [];
  const obj = payload as Record<string, unknown>;
  const out: ModelDescriptor[] = [];
  const seen = new Set<string>();

  if (Array.isArray(obj.data)) {
    for (const item of obj.data) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      const rawId = typeof rec.id === "string" ? rec.id.trim() : "";
      if (!rawId || seen.has(rawId)) continue;
      seen.add(rawId);
      const displayName =
        typeof rec.display_name === "string" && rec.display_name.trim()
          ? rec.display_name.trim()
          : typeof rec.name === "string" && rec.name.trim()
            ? rec.name.trim()
            : rawId;
      const contextWindow =
        typeof rec.context_length === "number"
          ? rec.context_length
          : typeof rec.context_window === "number"
            ? rec.context_window
            : undefined;
      out.push({
        providerId,
        modelId: rawId,
        displayName,
        ...(contextWindow ? { contextWindow } : {}),
      });
    }
  }

  if (Array.isArray(obj.models)) {
    for (const item of obj.models) {
      if (typeof item !== "object" || item === null) continue;
      const rec = item as Record<string, unknown>;
      const rawName =
        typeof rec.id === "string"
          ? rec.id.trim()
          : typeof rec.name === "string"
            ? rec.name.trim()
            : "";
      const modelId = rawName.startsWith("models/")
        ? rawName.slice("models/".length)
        : rawName;
      if (!modelId || seen.has(modelId)) continue;
      seen.add(modelId);
      const displayName =
        typeof rec.displayName === "string" && rec.displayName.trim()
          ? rec.displayName.trim()
          : modelId;
      const contextWindow =
        typeof rec.inputTokenLimit === "number"
          ? rec.inputTokenLimit
          : undefined;
      out.push({
        providerId,
        modelId,
        displayName,
        ...(contextWindow ? { contextWindow } : {}),
      });
    }
  }

  return out;
}

export async function discoverProviderModels(
  store: HostStore,
  providerId: string,
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): Promise<{
  descriptors: ModelDescriptor[];
  source: "remote" | "configured";
}> {
  const provider = store.getStoredProvider(providerId);
  if (!provider) {
    throw new Error(`Model provider not found: ${providerId}`);
  }

  if (provider.apiKey.trim() || provider.codingPlan) {
    try {
      const req = buildModelsUrl(provider);
      const res = await fetchImpl(req.url, {
        method: "GET",
        headers: req.headers,
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const json: unknown = await res.json();
        const descriptors = parseDiscoveredModels(provider.id, json);
        if (descriptors.length > 0) {
          store.updateProviderModels(
            provider.id,
            descriptors.map((item) => item.modelId),
          );
          return { descriptors, source: "remote" };
        }
      }
    } catch {
      void 0;
    }
  }

  const fallback: ModelDescriptor[] = provider.models.map((modelId) => ({
    providerId: provider.id,
    modelId,
    displayName: modelId,
  }));
  return { descriptors: fallback, source: "configured" };
}

export async function completeGatewayPrompt(
  store: HostStore,
  target: ModelTarget,
  systemPrompt: string,
  userPrompt: string,
  fetchImpl?: typeof globalThis.fetch,
): Promise<{ text: string; providerId: string; modelId: string }> {
  const provider = store.getStoredProvider(target.providerId);
  if (!provider || !provider.enabled) {
    throw new Error(
      `Model provider unavailable or disabled: ${target.providerId}`,
    );
  }
  if (!provider.apiKey.trim()) {
    throw new Error(`API key not configured for provider: ${provider.id}`);
  }

  const modelId = target.modelId.trim() || provider.defaultModelId;
  const modelIds = [
    ...new Set([provider.defaultModelId, ...provider.models, modelId]),
  ];
  const collection = createModels();
  collection.setProvider(
    createProvider({
      id: provider.id,
      name: provider.name,
      baseUrl: provider.baseUrl,
      auth: {
        apiKey: {
          name: `${provider.name} API key`,
          resolve: async () => ({
            auth: { apiKey: provider.apiKey.trim() },
            source: "sqlite",
          }),
        },
      },
      models: modelIds.map((mid) => buildPiModel(provider, mid)),
      api: createLazyStream(provider.apiFormat),
    }),
  );

  const model = collection.getModel(provider.id, modelId);
  if (!model) {
    throw new Error(`Model ${modelId} not registered on ${provider.id}`);
  }

  const reply = await collection.completeSimple(
    model,
    {
      systemPrompt,
      messages: [
        {
          role: "user",
          content: userPrompt,
          timestamp: Date.now(),
        },
      ],
    },
    {
      maxTokens: 8_192,
      ...(fetchImpl ? { fetch: fetchImpl } : {}),
    },
  );

  if (reply.stopReason === "error") {
    throw new Error(reply.errorMessage || "Model gateway returned an error.");
  }

  return {
    text: contentText(reply.content),
    providerId: provider.id,
    modelId,
  };
}

export function resolveDefaultTarget(
  store: HostStore,
  role: "compile" | "chat",
): ModelTarget | null {
  const sel = store.getSelection();
  const preferred = role === "compile" ? sel.compileModel : sel.chatModel;
  if (preferred) {
    const prov = store.getStoredProvider(preferred.providerId);
    if (prov && prov.enabled && prov.apiKey.trim()) {
      return preferred;
    }
  }
  const firstReady = store
    .listStoredProviders()
    .find((item) => item.enabled && item.apiKey.trim().length > 0);
  if (!firstReady) return null;
  return {
    providerId: firstReady.id,
    modelId: firstReady.defaultModelId,
  };
}

export function resolveCompilerModelClient(
  store: HostStore,
  override?: KnowledgeModelClient,
  fetchImpl?: typeof globalThis.fetch,
): KnowledgeModelClient | undefined {
  if (override) return override;
  const target = resolveDefaultTarget(store, "compile");
  if (!target) return undefined;
  return {
    completeJson: async (prompt) => {
      const res = await completeGatewayPrompt(
        store,
        target,
        prompt.system,
        prompt.user,
        fetchImpl,
      );
      return res.text;
    },
  };
}
