import type { IngestInput, MindPatchBatch } from "@every-mind/contracts";
import type { Server } from "bun";
import type { HostRuntimeOptions } from "./runtime.ts";
import type { WsClientData } from "./ws-hub.ts";
import { randomUUID } from "node:crypto";
import {
  CORS_HEADERS,
  errorResponse,
  handleGatewayRoute,
  isConceptStatus,
  jsonResponse,
  readJsonBody,
} from "./http-helpers.ts";
import { handleMcpHttpRequest } from "./mcp.ts";
import { HostRuntime } from "./runtime.ts";

export interface HostOptions extends HostRuntimeOptions {
  port?: number;
  hostname?: string;
  runtime?: HostRuntime;
}

export interface HostHealth {
  ok: true;
  service: "every-mind-host";
  version: string;
  hostId: string;
}

export function createHostHandler(options: HostOptions = {}) {
  const runtime = options.runtime ?? new HostRuntime(options);

  return async function handleRequest(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(req.url);
    const { pathname } = url;

    try {
      if (pathname === "/mcp") {
        return await handleMcpHttpRequest(req, runtime);
      }

      if (pathname === "/api/health" && req.method === "GET") {
        const payload: HostHealth = {
          ok: true,
          service: "every-mind-host",
          version: "0.1.0",
          hostId: runtime.hostId,
        };
        return jsonResponse(payload);
      }

      if (pathname === "/api/overview" && req.method === "GET") {
        return jsonResponse(runtime.getOverview());
      }

      if (pathname === "/api/maps" && req.method === "GET") {
        return jsonResponse({
          defaultMapId: runtime.vault.getDefaultMapId(),
          maps: runtime.listMaps(),
        });
      }

      if (pathname === "/api/maps/default" && req.method === "GET") {
        return jsonResponse(runtime.getDefaultMap());
      }

      const patchMatch = /^\/api\/maps\/([\w-]+)\/patches$/.exec(pathname);
      if (patchMatch?.[1] && req.method === "POST") {
        const mapId = decodeURIComponent(patchMatch[1]);
        const body = await readJsonBody(req);
        if (!Array.isArray(body.operations)) {
          return errorResponse("operations array is required.");
        }
        const actor = body.actor === "agent" ? "agent" : "human";
        const batch: MindPatchBatch = {
          batchId:
            typeof body.batchId === "string" && body.batchId.trim()
              ? body.batchId.trim()
              : `batch-${randomUUID().slice(0, 8)}`,
          mapId,
          actor,
          reason:
            typeof body.reason === "string" && body.reason.trim()
              ? body.reason.trim()
              : "manual patch",
          createdAt:
            typeof body.createdAt === "string" && body.createdAt.trim()
              ? body.createdAt
              : new Date().toISOString(),
          operations: body.operations as MindPatchBatch["operations"],
        };
        return jsonResponse(runtime.applyMapPatch(batch));
      }

      const mapMatch = /^\/api\/maps\/([\w-]+)$/.exec(pathname);
      if (mapMatch?.[1] && req.method === "GET") {
        const doc = runtime.getMap(decodeURIComponent(mapMatch[1]));
        return doc
          ? jsonResponse(doc)
          : errorResponse("MindMap not found.", 404);
      }

      if (pathname === "/api/sources" && req.method === "GET") {
        return jsonResponse({ sources: runtime.listSources() });
      }

      if (pathname === "/api/sources/ingest" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (typeof body.content !== "string" || !body.content.trim()) {
          return errorResponse("content is required.");
        }
        const input: IngestInput = {
          content: body.content,
          ...(typeof body.title === "string" ? { title: body.title } : {}),
          ...(body.origin === "paste" ||
          body.origin === "file" ||
          body.origin === "chat" ||
          body.origin === "mcp"
            ? { origin: body.origin }
            : {}),
          ...(typeof body.originUrl === "string"
            ? { originUrl: body.originUrl }
            : {}),
          ...(typeof body.originApp === "string"
            ? { originApp: body.originApp }
            : {}),
          ...(typeof body.mapId === "string" ? { mapId: body.mapId } : {}),
          ...(typeof body.parentNodeId === "string"
            ? { parentNodeId: body.parentNodeId }
            : {}),
        };
        const result = await runtime.ingest(input);
        return jsonResponse(result, 201);
      }

      if (pathname === "/api/sources/slice" && req.method === "GET") {
        const relPath = url.searchParams.get("relPath") ?? "";
        const startLine = Number(url.searchParams.get("start") ?? "0");
        const endLine = Number(
          url.searchParams.get("end") ?? String(startLine),
        );
        if (
          !relPath ||
          !Number.isInteger(startLine) ||
          !Number.isInteger(endLine)
        ) {
          return errorResponse(
            "Query params relPath, start, and end are required.",
          );
        }
        return jsonResponse(
          runtime.getSourceSlice({ relPath, startLine, endLine }),
        );
      }

      if (pathname === "/api/concepts" && req.method === "GET") {
        return jsonResponse({ concepts: runtime.listConcepts() });
      }

      const conceptMatch = /^\/api\/concepts\/([\w-]+)$/.exec(pathname);
      if (conceptMatch?.[1]) {
        const slug = decodeURIComponent(conceptMatch[1]);
        if (req.method === "GET") {
          const card = runtime.getConcept(slug);
          return card
            ? jsonResponse(card)
            : errorResponse("Concept card not found.", 404);
        }
        if (req.method === "PATCH") {
          const body = await readJsonBody(req);
          if (!isConceptStatus(body.status)) {
            return errorResponse("status must be draft, reviewed, or stale.");
          }
          const updated = runtime.updateConceptStatus(
            slug,
            body.status,
            typeof body.humanVerified === "boolean"
              ? body.humanVerified
              : undefined,
          );
          return updated
            ? jsonResponse(updated)
            : errorResponse("Concept card not found.", 404);
        }
      }

      if (pathname === "/api/search" && req.method === "GET") {
        const q = url.searchParams.get("q") ?? "";
        const parsedLimit = Number(url.searchParams.get("limit") ?? "8");
        const limit =
          Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 8;
        return jsonResponse({ hits: runtime.search(q, limit) });
      }

      if (pathname === "/api/lint" && req.method === "GET") {
        return jsonResponse({ issues: runtime.lint() });
      }

      if (pathname === "/api/qa" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (typeof body.question !== "string" || !body.question.trim()) {
          return errorResponse("question is required.");
        }
        const target =
          typeof body.providerId === "string" &&
          typeof body.modelId === "string"
            ? { providerId: body.providerId, modelId: body.modelId }
            : undefined;
        return jsonResponse(
          await runtime.ask({
            question: body.question,
            ...(target ? { target } : {}),
          }),
        );
      }

      if (pathname.startsWith("/api/gateway/")) {
        const gwRes = await handleGatewayRoute(req, pathname, runtime);
        if (gwRes) return gwRes;
      }

      return errorResponse("Not Found", 404);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Internal server error";
      return errorResponse(message, 400);
    }
  };
}

export interface RunningHostServer {
  server: Server<WsClientData>;
  runtime: HostRuntime;
  baseUrl: string;
  wsUrl: string;
  stop: () => void;
}

export function startHostServer(options: HostOptions = {}): RunningHostServer {
  const runtime = options.runtime ?? new HostRuntime(options);
  const handleHttp = createHostHandler({ ...options, runtime });
  const hostname = options.hostname ?? "127.0.0.1";
  const port = options.port ?? 9537;

  const server = Bun.serve<WsClientData>({
    hostname,
    port,
    fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname === "/ws") {
        const upgraded = srv.upgrade(req, {
          data: {
            id: randomUUID(),
            channels: new Set<string>(),
          },
        });
        if (upgraded) return undefined;
        return errorResponse("WebSocket upgrade failed.", 400);
      }
      return handleHttp(req);
    },
    websocket: {
      open(ws) {
        runtime.wsHub.open(ws);
      },
      message(ws, raw) {
        runtime.wsHub.message(ws, raw);
      },
      close(ws) {
        runtime.wsHub.close(ws);
      },
    },
  });

  const resolvedHost = server.hostname ?? hostname;
  const resolvedPort = server.port ?? port;

  return {
    server,
    runtime,
    baseUrl: `http://${resolvedHost}:${String(resolvedPort)}`,
    wsUrl: `ws://${resolvedHost}:${String(resolvedPort)}/ws`,
    stop() {
      runtime.close();
      server.stop(true);
    },
  };
}
