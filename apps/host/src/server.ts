import type { MindMapDocument } from "@every-mind/contracts";
import { createEmptyMindMap } from "@every-mind/mind-compiler";

export interface HostOptions {
  port?: number;
  hostname?: string;
  viewerOrigin?: string;
}

export interface HostHealth {
  ok: true;
  service: "every-mind-host";
  version: string;
}

export function createHostHandler(options: HostOptions = {}) {
  const defaultMap: MindMapDocument = createEmptyMindMap("main", "Every Mind");
  const viewerOrigin = options.viewerOrigin?.replace(/\/+$/, "");

  return async function handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/health") {
      const payload: HostHealth = {
        ok: true,
        service: "every-mind-host",
        version: "0.1.0",
      };
      return Response.json(payload);
    }
    if (url.pathname === "/api/maps/default") {
      return Response.json(defaultMap);
    }
    if (viewerOrigin && url.pathname.startsWith("/viewer")) {
      const target = `${viewerOrigin}${url.pathname}${url.search}`;
      return fetch(target, { method: req.method });
    }
    return new Response("Not Found", { status: 404 });
  };
}
