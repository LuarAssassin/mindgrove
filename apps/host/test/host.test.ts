import { describe, expect, it } from "vitest";
import { createHostHandler } from "../src/server.ts";

describe("host shell", () => {
  it("responds to /api/health and /api/maps/default", async () => {
    const handler = createHostHandler();
    const healthRes = await handler(new Request("http://127.0.0.1/api/health"));
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      ok: true,
      service: "every-mind-host",
      version: "0.1.0",
    });

    const mapRes = await handler(
      new Request("http://127.0.0.1/api/maps/default"),
    );
    expect(mapRes.status).toBe(200);
    const body = (await mapRes.json()) as { id: string; rootId: string };
    expect(body.id).toBe("main");
    expect(body.rootId).toBe("main-root");
  });
});
