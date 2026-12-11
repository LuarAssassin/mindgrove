import type {
  ConceptStatus,
  GatewaySelection,
  ModelApiFormat,
  UpsertModelProviderInput,
} from "@every-mind/contracts";
import type { HostRuntime } from "./runtime.ts";

export const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type,authorization",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: CORS_HEADERS,
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ ok: false, error: message }, status);
}

export function isConceptStatus(value: unknown): value is ConceptStatus {
  return value === "draft" || value === "reviewed" || value === "stale";
}

function isModelApiFormat(value: unknown): value is ModelApiFormat {
  return (
    value === "openai-completions" ||
    value === "openai-responses" ||
    value === "anthropic-messages" ||
    value === "google-generative-ai"
  );
}

export async function readJsonBody(
  req: Request,
): Promise<Record<string, unknown>> {
  const parsed: unknown = await req.json();
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Expected JSON object body.");
  }
  return parsed as Record<string, unknown>;
}

export async function handleGatewayRoute(
  req: Request,
  pathname: string,
  runtime: HostRuntime,
): Promise<Response | null> {
  if (pathname === "/api/gateway/providers" && req.method === "GET") {
    return jsonResponse({ providers: runtime.store.listProviders() });
  }

  if (pathname === "/api/gateway/selection" && req.method === "GET") {
    return jsonResponse(runtime.store.getSelection());
  }

  if (pathname === "/api/gateway/selection" && req.method === "PUT") {
    const body = await readJsonBody(req);
    const next = runtime.store.setSelection(body as GatewaySelection);
    return jsonResponse(next);
  }

  const discoverMatch = /^\/api\/gateway\/providers\/([\w-]+)\/discover$/.exec(
    pathname,
  );
  if (discoverMatch?.[1] && req.method === "POST") {
    const res = await runtime.discoverModels(discoverMatch[1]);
    return jsonResponse(res);
  }

  const providerMatch = /^\/api\/gateway\/providers\/([\w-]+)$/.exec(pathname);
  if (providerMatch?.[1]) {
    const id = decodeURIComponent(providerMatch[1]);
    if (req.method === "PUT") {
      const body = await readJsonBody(req);
      const apiFormat = body.apiFormat;
      if (!isModelApiFormat(apiFormat)) {
        return errorResponse("Invalid apiFormat.");
      }
      if (typeof body.baseUrl !== "string" || !body.baseUrl.trim()) {
        return errorResponse("baseUrl is required.");
      }
      const input: UpsertModelProviderInput = {
        id,
        name: typeof body.name === "string" ? body.name : id,
        apiFormat,
        baseUrl: body.baseUrl,
        ...(typeof body.apiKey === "string" ? { apiKey: body.apiKey } : {}),
        ...(typeof body.defaultModelId === "string"
          ? { defaultModelId: body.defaultModelId }
          : {}),
        ...(Array.isArray(body.models)
          ? {
              models: body.models.filter(
                (item): item is string => typeof item === "string",
              ),
            }
          : {}),
        ...(typeof body.codingPlan === "boolean"
          ? { codingPlan: body.codingPlan }
          : {}),
        ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
      };
      const provider = runtime.store.upsertProvider(input);
      return jsonResponse({ provider });
    }
    if (req.method === "DELETE") {
      const deleted = runtime.store.deleteProvider(id);
      return jsonResponse({ deleted });
    }
  }

  return null;
}
