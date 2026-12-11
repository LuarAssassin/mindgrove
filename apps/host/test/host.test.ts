import type {
  ConceptCard,
  IngestResult,
  MindMapDocument,
  ModelDescriptor,
  ModelProviderConfig,
  RealtimeServerFrame,
  SearchHit,
  SourceSlice,
} from "@every-mind/contracts";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { startHostServer } from "../src/server.ts";

const MATERIALS_DIR = resolve(import.meta.dirname, "../../../materials");

describe("every-mind host service, pi-ai gateway, and /ws realtime hub", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("seals BYOK Coding Plan API keys in SQLite and drives pi-ai discovery + compilation", async () => {
    const root = mkdtempSync(join(tmpdir(), "mindgrove-host-gw-"));
    tempDirs.push(root);

    let capturedAuthHeader = "";
    const mockUpstream = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(req) {
        capturedAuthHeader = req.headers.get("authorization") ?? "";
        const url = new URL(req.url);
        if (url.pathname === "/v1/models") {
          return Response.json({
            data: [
              {
                id: "coding-plan-pro",
                display_name: "Coding Plan Pro",
                context_length: 200_000,
              },
              {
                id: "coding-plan-fast",
                display_name: "Coding Plan Fast",
                context_length: 128_000,
              },
            ],
          });
        }
        if (url.pathname === "/v1/chat/completions") {
          const body = (await req.json()) as {
            stream?: boolean;
            messages?: Array<{ role: string; content: string }>;
          };
          const userPrompt =
            body.messages?.find((m) => m.role === "user")?.content ?? "";
          const relMatch = /Source relPath: (\S+)/.exec(userPrompt);
          const relPath = relMatch?.[1] ?? "2026-12/src.md";
          const draftJson = JSON.stringify({
            concepts: [
              {
                slug: "pi-ai-gateway-card",
                title: "Pi-AI 网关编译卡片",
                summary: "通过 Coding Plan 网关实时编译生成的知识概念卡",
                tags: ["pi-ai", "gateway"],
                links: [],
                body: `由自定义 Coding Plan 模型编译生成 ^[${relPath}:1-3]`,
              },
            ],
            nodes: [
              {
                title: "Pi-AI 网关编译卡片",
                summary: "自动挂载到主思维导图",
                conceptSlug: "pi-ai-gateway-card",
                badges: [{ label: "Coding Plan", tone: "accent" }],
              },
            ],
          });
          if (body.stream) {
            const chunk1 = JSON.stringify({
              id: "chatcmpl-test-1",
              object: "chat.completion.chunk",
              created: 1_765_000_000,
              model: "coding-plan-pro",
              choices: [
                {
                  index: 0,
                  delta: { role: "assistant", content: draftJson },
                  finish_reason: null,
                },
              ],
            });
            const chunk2 = JSON.stringify({
              id: "chatcmpl-test-1",
              object: "chat.completion.chunk",
              created: 1_765_000_000,
              model: "coding-plan-pro",
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
              usage: {
                prompt_tokens: 120,
                completion_tokens: 80,
                total_tokens: 200,
              },
            });
            return new Response(
              `data: ${chunk1}\n\ndata: ${chunk2}\n\ndata: [DONE]\n\n`,
              {
                headers: { "content-type": "text/event-stream" },
              },
            );
          }
          return Response.json({
            id: "chatcmpl-test-1",
            object: "chat.completion",
            created: 1_765_000_000,
            model: "coding-plan-pro",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: draftJson,
                },
                finish_reason: "stop",
              },
            ],
            usage: {
              prompt_tokens: 120,
              completion_tokens: 80,
              total_tokens: 200,
            },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const host = startHostServer({
      hostname: "127.0.0.1",
      port: 0,
      vaultDir: join(root, "vault"),
      dataDir: join(root, "data"),
    });

    try {
      const secretMode =
        statSync(join(root, "data", "secret.key")).mode & 0o777;
      expect(secretMode).toBe(0o600);

      const rawKey = "sk-coding-plan-super-secret-999";
      const upsertRes = await fetch(
        `${host.baseUrl}/api/gateway/providers/my-coding-plan`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "My Coding Plan",
            apiFormat: "openai-completions",
            baseUrl: `http://127.0.0.1:${String(mockUpstream.port)}/v1`,
            apiKey: rawKey,
            defaultModelId: "coding-plan-pro",
            codingPlan: true,
          }),
        },
      );
      expect(upsertRes.status).toBe(200);
      const upsertJson = (await upsertRes.json()) as {
        provider: ModelProviderConfig & { apiKey?: string };
      };
      expect(upsertJson.provider.hasApiKey).toBe(true);
      expect(upsertJson.provider.codingPlan).toBe(true);
      expect(upsertJson.provider.apiKey).toBeUndefined();

      const rawDb = new Database(join(root, "data", "mindgrove.db"), {
        readonly: true,
      });
      const dbRow = rawDb
        .query<{ api_key: string }, [string]>(
          "SELECT api_key FROM model_providers WHERE id = ?",
        )
        .get("my-coding-plan");
      rawDb.close();
      expect(dbRow?.api_key.startsWith("enc:v1:")).toBe(true);
      expect(dbRow?.api_key).not.toContain(rawKey);

      const discoverRes = await fetch(
        `${host.baseUrl}/api/gateway/providers/my-coding-plan/discover`,
        { method: "POST" },
      );
      expect(discoverRes.status).toBe(200);
      const discoverJson = (await discoverRes.json()) as {
        descriptors: ModelDescriptor[];
        source: string;
      };
      expect(discoverJson.source).toBe("remote");
      expect(discoverJson.descriptors.map((d) => d.modelId)).toEqual([
        "coding-plan-pro",
        "coding-plan-fast",
      ]);
      expect(capturedAuthHeader).toBe(`Bearer ${rawKey}`);

      const ingestRes = await fetch(`${host.baseUrl}/api/sources/ingest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "网关测试原料",
          content: [
            "# 网关编译验证",
            "第一行事实数据：Coding Plan 统一网关接入。",
            "第二行事实数据：编译结果直接落入导图与概念卡。",
          ].join("\n"),
        }),
      });
      expect(ingestRes.status).toBe(201);
      const ingested = (await ingestRes.json()) as IngestResult;
      expect(ingested.compiledSlugs).toContain("pi-ai-gateway-card");
      expect(ingested.appliedCount).toBeGreaterThan(0);
    } finally {
      host.stop();
      mockUpstream.stop(true);
    }
  });

  it("serves progressive L0-L3 endpoints, MindPatch mutations, and /ws push frames", async () => {
    const root = mkdtempSync(join(tmpdir(), "mindgrove-host-ws-"));
    tempDirs.push(root);

    const host = startHostServer({
      hostname: "127.0.0.1",
      port: 0,
      vaultDir: join(root, "vault"),
      dataDir: join(root, "data"),
    });

    const receivedFrames: RealtimeServerFrame[] = [];
    let ws: WebSocket | undefined;

    try {
      const healthRes = await fetch(`${host.baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);

      ws = new WebSocket(host.wsUrl);
      await new Promise<void>((resolveOpen, rejectOpen) => {
        ws!.addEventListener("open", () => resolveOpen(), { once: true });
        ws!.addEventListener("error", () => rejectOpen(new Error("ws error")), {
          once: true,
        });
      });

      ws.addEventListener("message", (event) => {
        if (typeof event.data === "string") {
          receivedFrames.push(JSON.parse(event.data) as RealtimeServerFrame);
        }
      });

      ws.send(JSON.stringify({ type: "subscribe", channel: "map:main" }));
      ws.send(JSON.stringify({ type: "ping" }));

      const sample01 = readFileSync(join(MATERIALS_DIR, "01.md"), "utf8");
      const ingestRes = await fetch(`${host.baseUrl}/api/sources/ingest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          content: sample01,
          title: "三体纳米飞刃",
          origin: "paste",
        }),
      });
      expect(ingestRes.status).toBe(201);
      const ingested = (await ingestRes.json()) as IngestResult;
      expect(ingested.compiledSlugs.length).toBeGreaterThan(0);

      const searchRes = await fetch(
        `${host.baseUrl}/api/search?q=${encodeURIComponent("100 GPa 碳纳米管")}`,
      );
      const searchJson = (await searchRes.json()) as { hits: SearchHit[] };
      expect(searchJson.hits.length).toBeGreaterThan(0);

      const topSlug = searchJson.hits[0]!.slug;
      const reviewRes = await fetch(
        `${host.baseUrl}/api/concepts/${encodeURIComponent(topSlug)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: "reviewed" }),
        },
      );
      expect(reviewRes.status).toBe(200);
      const reviewedCard = (await reviewRes.json()) as ConceptCard;
      expect(reviewedCard.frontmatter.status).toBe("reviewed");
      expect(reviewedCard.frontmatter.humanVerified).toBe(true);

      const firstCit = reviewedCard.citations[0]!;
      const sliceRes = await fetch(
        `${host.baseUrl}/api/sources/slice?relPath=${encodeURIComponent(firstCit.relPath)}&start=${String(firstCit.startLine)}&end=${String(firstCit.endLine)}`,
      );
      expect(sliceRes.status).toBe(200);
      const sliceJson = (await sliceRes.json()) as SourceSlice;
      expect(sliceJson.lines.length).toBe(
        firstCit.endLine - firstCit.startLine + 1,
      );

      const initialMapRes = await fetch(`${host.baseUrl}/api/maps/default`);
      const initialMap = (await initialMapRes.json()) as MindMapDocument;

      const patchRes = await fetch(`${host.baseUrl}/api/maps/main/patches`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          actor: "human",
          reason: "lock root note",
          operations: [
            {
              type: "create_node",
              node: {
                id: "human-pinned",
                parentId: initialMap.rootId,
                title: "人工锁定的研究结论",
                badges: [],
                collapsed: false,
                humanEdited: true,
                locked: true,
              },
            },
          ],
        }),
      });
      expect(patchRes.status).toBe(200);

      const mapRes = await fetch(`${host.baseUrl}/api/maps/default`);
      const mapDoc = (await mapRes.json()) as MindMapDocument;
      expect(mapDoc.nodes["human-pinned"]?.locked).toBe(true);

      const lintRes = await fetch(`${host.baseUrl}/api/lint`);
      const lintJson = (await lintRes.json()) as {
        issues: Array<{ severity: string }>;
      };
      expect(
        lintJson.issues.filter((issue) => issue.severity === "error"),
      ).toEqual([]);

      await new Promise((r) => setTimeout(r, 40));
      const frameTypes = receivedFrames.map((f) => f.type);
      expect(frameTypes).toContain("hello");
      expect(frameTypes).toContain("pong");
      expect(frameTypes).toContain("ingest-completed");
      expect(frameTypes).toContain("map-updated");
    } finally {
      ws?.close();
      host.stop();
    }
  });
});
