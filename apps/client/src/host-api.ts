import type {
  ConceptCard,
  ConceptStatus,
  GatewaySelection,
  IngestInput,
  IngestResult,
  LineCitation,
  LintIssue,
  MindMapDocument,
  MindPatchBatch,
  MindPatchResult,
  ModelDescriptor,
  ModelProviderConfig,
  RealtimeServerFrame,
  SearchHit,
  SourceSlice,
  UpsertModelProviderInput,
} from "@every-mind/contracts";

export interface QaResponse {
  answer: string;
  mode: "llm" | "grounded-extractive";
  hits: SearchHit[];
  slices: SourceSlice[];
}

export interface HostApiConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  wsFactory?: (url: string) => WebSocket;
}

export interface HostApi {
  readonly baseUrl: string;
  checkHealth: () => Promise<{ ok: boolean; hostId?: string }>;
  getDefaultMap: () => Promise<MindMapDocument>;
  getMap: (mapId: string) => Promise<MindMapDocument>;
  applyPatchBatch: (
    mapId: string,
    batch: MindPatchBatch,
  ) => Promise<MindPatchResult>;
  ingestSource: (input: IngestInput) => Promise<IngestResult>;
  search: (query: string, limit?: number) => Promise<SearchHit[]>;
  getConcept: (slug: string) => Promise<ConceptCard | null>;
  updateConceptStatus: (
    slug: string,
    status: ConceptStatus,
  ) => Promise<ConceptCard>;
  getSourceSlice: (citation: LineCitation) => Promise<SourceSlice>;
  lint: () => Promise<LintIssue[]>;
  ask: (question: string) => Promise<QaResponse>;
  listProviders: () => Promise<ModelProviderConfig[]>;
  upsertProvider: (
    input: UpsertModelProviderInput,
  ) => Promise<ModelProviderConfig>;
  discoverProviderModels: (
    providerId: string,
  ) => Promise<{ descriptors: ModelDescriptor[]; source: string }>;
  getSelection: () => Promise<GatewaySelection>;
  setSelection: (selection: GatewaySelection) => Promise<GatewaySelection>;
  connectRealtime: (
    onFrame: (frame: RealtimeServerFrame) => void,
    onStatus?: (online: boolean) => void,
  ) => () => void;
}

export function resolveDefaultHostBaseUrl(): string {
  const fromEnv =
    typeof process !== "undefined"
      ? process.env?.EVERY_MIND_HOST_URL
      : undefined;
  const trimmed = fromEnv?.trim();
  if (trimmed) return trimmed.replace(/\/+$/, "");
  return "http://127.0.0.1:9537";
}

function toWsUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, "");
  if (clean.startsWith("https://")) return `wss://${clean.slice(8)}/ws`;
  if (clean.startsWith("http://")) return `ws://${clean.slice(7)}/ws`;
  return `ws://${clean}/ws`;
}

export function createHostApi(config: HostApiConfig = {}): HostApi {
  const baseUrl = (config.baseUrl ?? resolveDefaultHostBaseUrl()).replace(
    /\/+$/,
    "",
  );
  const doFetch = config.fetchImpl ?? fetch;

  async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await doFetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      let message = `HTTP ${String(res.status)}`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody.error) message = errBody.error;
      } catch {
        void 0;
      }
      throw new Error(message);
    }
    return (await res.json()) as T;
  }

  return {
    baseUrl,
    checkHealth: () =>
      requestJson<{ ok: boolean; hostId?: string }>("/api/health"),
    getDefaultMap: () => requestJson<MindMapDocument>("/api/maps/default"),
    getMap: (mapId) =>
      requestJson<MindMapDocument>(`/api/maps/${encodeURIComponent(mapId)}`),
    applyPatchBatch: (mapId, batch) =>
      requestJson<MindPatchResult>(
        `/api/maps/${encodeURIComponent(mapId)}/patches`,
        {
          method: "POST",
          body: JSON.stringify(batch),
        },
      ),
    ingestSource: (input) =>
      requestJson<IngestResult>("/api/sources/ingest", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    search: async (query, limit = 8) => {
      const res = await requestJson<{ hits: SearchHit[] }>(
        `/api/search?q=${encodeURIComponent(query)}&limit=${String(limit)}`,
      );
      return res.hits;
    },
    getConcept: async (slug) => {
      const res = await doFetch(
        `${baseUrl}/api/concepts/${encodeURIComponent(slug)}`,
      );
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
      return (await res.json()) as ConceptCard;
    },
    updateConceptStatus: (slug, status) =>
      requestJson<ConceptCard>(`/api/concepts/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    getSourceSlice: (citation) =>
      requestJson<SourceSlice>(
        `/api/sources/slice?relPath=${encodeURIComponent(citation.relPath)}&start=${String(citation.startLine)}&end=${String(citation.endLine)}`,
      ),
    lint: async () => {
      const res = await requestJson<{ issues: LintIssue[] }>("/api/lint");
      return res.issues;
    },
    ask: (question) =>
      requestJson<QaResponse>("/api/qa", {
        method: "POST",
        body: JSON.stringify({ question }),
      }),
    listProviders: async () => {
      const res = await requestJson<{ providers: ModelProviderConfig[] }>(
        "/api/gateway/providers",
      );
      return res.providers;
    },
    upsertProvider: async (input) => {
      const res = await requestJson<{ provider: ModelProviderConfig }>(
        `/api/gateway/providers/${encodeURIComponent(input.id)}`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      );
      return res.provider;
    },
    discoverProviderModels: (providerId) =>
      requestJson<{ descriptors: ModelDescriptor[]; source: string }>(
        `/api/gateway/providers/${encodeURIComponent(providerId)}/discover`,
        { method: "POST" },
      ),
    getSelection: () => requestJson<GatewaySelection>("/api/gateway/selection"),
    setSelection: (selection) =>
      requestJson<GatewaySelection>("/api/gateway/selection", {
        method: "PUT",
        body: JSON.stringify(selection),
      }),
    connectRealtime: (onFrame, onStatus) => {
      let closed = false;
      let socket: WebSocket | null = null;
      const wsUrl = toWsUrl(baseUrl);
      try {
        socket = config.wsFactory
          ? config.wsFactory(wsUrl)
          : new WebSocket(wsUrl);
        socket.addEventListener("open", () => {
          if (closed) return;
          onStatus?.(true);
          socket?.send(
            JSON.stringify({ type: "subscribe", channel: "map:main" }),
          );
        });
        socket.addEventListener("message", (event) => {
          if (closed || !("data" in event)) return;
          const rawData = (event as { data?: unknown }).data;
          if (typeof rawData !== "string") return;
          try {
            const frame = JSON.parse(rawData) as RealtimeServerFrame;
            onFrame(frame);
          } catch {
            void 0;
          }
        });
        socket.addEventListener("close", () => {
          if (!closed) onStatus?.(false);
        });
        socket.addEventListener("error", () => {
          if (!closed) onStatus?.(false);
        });
      } catch {
        onStatus?.(false);
      }
      return () => {
        closed = true;
        try {
          socket?.close();
        } catch {
          void 0;
        }
      };
    },
  };
}
