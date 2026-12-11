import type { HostRuntime } from "./runtime.ts";
import { CORS_HEADERS } from "./http-helpers.ts";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
}

interface McpToolDescriptor {
  name: string;
  description: string;
  annotations: {
    readOnlyHint: boolean;
  };
  inputSchema: Record<string, unknown>;
}

const MCP_TOOLS: readonly McpToolDescriptor[] = [
  {
    name: "mind_overview",
    description:
      "L0 progressive disclosure: read the compiled wiki/index.md directory, mindmap tree outline, and vault statistics.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "mind_search",
    description:
      "L1 progressive disclosure: run deterministic Chinese/English BM25 + 1-hop wikilink graph search across compiled concept cards.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "mind_get_card",
    description:
      "L2 progressive disclosure: read a full compiled concept card with frontmatter, status, markdown body, and line-level source citations.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string" },
      },
      required: ["slug"],
      additionalProperties: false,
    },
  },
  {
    name: "mind_get_source_slice",
    description:
      "L3 progressive disclosure: read verbatim 1-based line slices from an immutable raw file under sources/.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        relPath: { type: "string" },
        startLine: { type: "integer", minimum: 1 },
        endLine: { type: "integer", minimum: 1 },
      },
      required: ["relPath", "startLine", "endLine"],
      additionalProperties: false,
    },
  },
  {
    name: "mind_ingest",
    description:
      "Ingest raw LLM answers or notes into immutable sources/, compile draft concept cards with line citations, and patch the target mindmap.",
    annotations: { readOnlyHint: false },
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string" },
        title: { type: "string" },
        originApp: { type: "string" },
        originUrl: { type: "string" },
        mapId: { type: "string" },
        parentNodeId: { type: "string" },
      },
      required: ["content"],
      additionalProperties: false,
    },
  },
  {
    name: "mind_lint",
    description:
      "Run deterministic anti-poisoning lint checks across concept citations, wikilinks, and mindmap pointers.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
];

function rpcError(
  id: string | number | null,
  code: number,
  message: string,
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: { code, message },
  };
}

function toolSuccess(payload: unknown) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

function toolFailure(message: string) {
  return {
    content: [
      {
        type: "text",
        text: message,
      },
    ],
    isError: true,
  };
}

async function executeMcpTool(
  runtime: HostRuntime,
  name: string,
  args: Record<string, unknown>,
) {
  if (name === "mind_overview") {
    return toolSuccess(runtime.getOverview());
  }

  if (name === "mind_search") {
    if (typeof args.query !== "string") {
      return toolFailure("query string is required.");
    }
    const rawLimit = typeof args.limit === "number" ? args.limit : 8;
    const limit = Math.max(1, Math.min(50, Math.trunc(rawLimit)));
    return toolSuccess({ hits: runtime.search(args.query, limit) });
  }

  if (name === "mind_get_card") {
    if (typeof args.slug !== "string" || !args.slug.trim()) {
      return toolFailure("slug string is required.");
    }
    const card = runtime.getConcept(args.slug.trim());
    if (!card) {
      return toolFailure(`Concept card not found: ${args.slug}`);
    }
    return toolSuccess({ card });
  }

  if (name === "mind_get_source_slice") {
    const relPath = typeof args.relPath === "string" ? args.relPath.trim() : "";
    const startLine =
      typeof args.startLine === "number" ? Math.trunc(args.startLine) : 0;
    const endLine =
      typeof args.endLine === "number" ? Math.trunc(args.endLine) : 0;
    if (!relPath || startLine < 1 || endLine < startLine) {
      return toolFailure(
        "Valid relPath, startLine (>=1), and endLine (>=startLine) are required.",
      );
    }
    try {
      const slice = runtime.getSourceSlice({ relPath, startLine, endLine });
      return toolSuccess({ slice });
    } catch (error) {
      return toolFailure(
        error instanceof Error ? error.message : "Failed to read source slice.",
      );
    }
  }

  if (name === "mind_ingest") {
    if (typeof args.content !== "string" || !args.content.trim()) {
      return toolFailure("Non-empty content string is required.");
    }
    const result = await runtime.ingest({
      content: args.content,
      origin: "mcp",
      ...(typeof args.title === "string" ? { title: args.title } : {}),
      ...(typeof args.originApp === "string"
        ? { originApp: args.originApp }
        : {}),
      ...(typeof args.originUrl === "string"
        ? { originUrl: args.originUrl }
        : {}),
      ...(typeof args.mapId === "string" ? { mapId: args.mapId } : {}),
      ...(typeof args.parentNodeId === "string"
        ? { parentNodeId: args.parentNodeId }
        : {}),
    });
    return toolSuccess({
      source: result.source,
      deduplicated: result.deduplicated,
      compiledSlugs: result.compiledSlugs,
      appliedCount: result.appliedCount,
    });
  }

  if (name === "mind_lint") {
    const issues = runtime.lint();
    return toolSuccess({
      issueCount: issues.length,
      errorCount: issues.filter((i) => i.severity === "error").length,
      warningCount: issues.filter((i) => i.severity === "warning").length,
      issues,
    });
  }

  return toolFailure(`Unknown tool: ${name}`);
}

export async function dispatchMcpMessage(
  runtime: HostRuntime,
  rawMessage: unknown,
): Promise<JsonRpcResponse | null> {
  if (
    typeof rawMessage !== "object" ||
    rawMessage === null ||
    Array.isArray(rawMessage)
  ) {
    return rpcError(null, -32600, "Invalid JSON-RPC request object.");
  }

  const msg = rawMessage as Partial<JsonRpcRequest>;
  const hasId = "id" in msg && msg.id !== undefined;
  const id =
    typeof msg.id === "string" || typeof msg.id === "number" || msg.id === null
      ? msg.id
      : null;

  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(id, -32600, "Invalid JSON-RPC 2.0 envelope.");
  }

  if (!hasId || msg.method.startsWith("notifications/")) {
    return null;
  }

  const params =
    typeof msg.params === "object" &&
    msg.params !== null &&
    !Array.isArray(msg.params)
      ? msg.params
      : {};

  if (msg.method === "initialize") {
    const requested =
      typeof params.protocolVersion === "string" &&
      params.protocolVersion.trim()
        ? params.protocolVersion.trim()
        : "2024-11-05";
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: requested,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: "mindgrove-mcp",
          version: "0.1.0",
        },
      },
    };
  }

  if (msg.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (msg.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (msg.method === "tools/call") {
    const toolName = typeof params.name === "string" ? params.name : "";
    if (!toolName) {
      return rpcError(id, -32602, "tools/call requires params.name.");
    }
    const rawArgs = params.arguments;
    const args =
      typeof rawArgs === "object" && rawArgs !== null && !Array.isArray(rawArgs)
        ? (rawArgs as Record<string, unknown>)
        : {};
    const result = await executeMcpTool(runtime, toolName, args);
    return {
      jsonrpc: "2.0",
      id,
      result,
    };
  }

  return rpcError(id, -32601, `Method not found: ${msg.method}`);
}

export async function handleMcpHttpRequest(
  req: Request,
  runtime: HostRuntime,
): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json(
      rpcError(null, -32600, "MCP HTTP endpoint accepts POST JSON-RPC 2.0."),
      { status: 405, headers: CORS_HEADERS },
    );
  }

  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return Response.json(rpcError(null, -32700, "Parse error."), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  if (Array.isArray(parsed)) {
    const responses: JsonRpcResponse[] = [];
    for (const item of parsed) {
      const res = await dispatchMcpMessage(runtime, item);
      if (res) responses.push(res);
    }
    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return Response.json(responses, { status: 200, headers: CORS_HEADERS });
  }

  const single = await dispatchMcpMessage(runtime, parsed);
  if (!single) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  return Response.json(single, { status: 200, headers: CORS_HEADERS });
}

export async function processMcpJsonLine(
  runtime: HostRuntime,
  line: string,
): Promise<string | null> {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return JSON.stringify(rpcError(null, -32700, "Parse error."));
  }
  const response = await dispatchMcpMessage(runtime, parsed);
  return response ? JSON.stringify(response) : null;
}
