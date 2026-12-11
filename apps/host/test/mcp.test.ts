import type {
  ConceptCard,
  SearchHit,
  SourceSlice,
  VaultOverview,
} from "@every-mind/contracts";
import type { JsonRpcResponse } from "../src/mcp.ts";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import { startHostServer } from "../src/server.ts";

const MATERIALS_DIR = resolve(import.meta.dirname, "../../../materials");
const HOST_ROOT = resolve(import.meta.dirname, "..");

interface ToolCallPayload<T> {
  content: Array<{ type: string; text: string }>;
  structuredContent: T;
  isError?: boolean;
}

describe("every-mind local MCP server (HTTP /mcp + stdio)", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("drives L0-L3 progressive disclosure and writeback over HTTP POST /mcp and stdio CLI", async () => {
    const root = mkdtempSync(join(tmpdir(), "mindgrove-mcp-"));
    tempDirs.push(root);
    const vaultDir = join(root, "vault");
    const dataDir = join(root, "data");

    const host = startHostServer({
      hostname: "127.0.0.1",
      port: 0,
      vaultDir,
      dataDir,
    });

    async function rpcCall<T>(
      id: number,
      method: string,
      params?: Record<string, unknown>,
    ): Promise<T> {
      const res = await fetch(`${host.baseUrl}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          ...(params ? { params } : {}),
        }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as JsonRpcResponse;
      expect(body.error).toBeUndefined();
      return body.result as T;
    }

    try {
      const initResult = await rpcCall<{
        protocolVersion: string;
        serverInfo: { name: string };
      }>(1, "initialize", {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test-agent", version: "1.0.0" },
      });
      expect(initResult.protocolVersion).toBe("2024-11-05");
      expect(initResult.serverInfo.name).toBe("mindgrove-mcp");

      const notifyRes = await fetch(`${host.baseUrl}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "notifications/initialized",
        }),
      });
      expect(notifyRes.status).toBe(202);

      const listResult = await rpcCall<{
        tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }>;
      }>(2, "tools/list");
      expect(listResult.tools.map((t) => t.name)).toEqual([
        "mind_overview",
        "mind_search",
        "mind_get_card",
        "mind_get_source_slice",
        "mind_ingest",
        "mind_lint",
      ]);

      const sample02 = readFileSync(join(MATERIALS_DIR, "02.md"), "utf8");
      const ingestTool = await rpcCall<
        ToolCallPayload<{
          compiledSlugs: string[];
          appliedCount: number;
        }>
      >(3, "tools/call", {
        name: "mind_ingest",
        arguments: {
          content: sample02,
          title: "太空电梯与地球同步轨道",
          originApp: "claude-code",
        },
      });
      expect(ingestTool.isError).toBeUndefined();
      expect(ingestTool.structuredContent.compiledSlugs.length).toBeGreaterThan(
        0,
      );
      expect(ingestTool.structuredContent.appliedCount).toBeGreaterThan(0);

      const overviewTool = await rpcCall<ToolCallPayload<VaultOverview>>(
        4,
        "tools/call",
        {
          name: "mind_overview",
          arguments: {},
        },
      );
      expect(overviewTool.structuredContent.sourceCount).toBe(1);
      expect(overviewTool.structuredContent.indexMarkdown).toContain(
        "Knowledge Index",
      );

      const searchTool = await rpcCall<ToolCallPayload<{ hits: SearchHit[] }>>(
        5,
        "tools/call",
        {
          name: "mind_search",
          arguments: { query: "太空电梯 碳纳米管", limit: 5 },
        },
      );
      expect(searchTool.structuredContent.hits.length).toBeGreaterThan(0);
      const topSlug = searchTool.structuredContent.hits[0]!.slug;

      const cardTool = await rpcCall<ToolCallPayload<{ card: ConceptCard }>>(
        6,
        "tools/call",
        {
          name: "mind_get_card",
          arguments: { slug: topSlug },
        },
      );
      const card = cardTool.structuredContent.card;
      expect(card.frontmatter.slug).toBe(topSlug);
      expect(card.citations.length).toBeGreaterThan(0);

      const cit = card.citations[0]!;
      const sliceTool = await rpcCall<ToolCallPayload<{ slice: SourceSlice }>>(
        7,
        "tools/call",
        {
          name: "mind_get_source_slice",
          arguments: {
            relPath: cit.relPath,
            startLine: cit.startLine,
            endLine: cit.endLine,
          },
        },
      );
      expect(sliceTool.structuredContent.slice.lines.length).toBe(
        cit.endLine - cit.startLine + 1,
      );

      const lintTool = await rpcCall<
        ToolCallPayload<{ errorCount: number; issueCount: number }>
      >(8, "tools/call", {
        name: "mind_lint",
        arguments: {},
      });
      expect(lintTool.structuredContent.errorCount).toBe(0);
    } finally {
      host.stop();
    }

    const proc = Bun.spawn(["bun", "src/mcp-stdio.ts"], {
      cwd: HOST_ROOT,
      env: {
        ...process.env,
        EVERY_MIND_VAULT_DIR: vaultDir,
        EVERY_MIND_DATA_DIR: dataDir,
      },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });

    const stdioInput = [
      JSON.stringify({
        jsonrpc: "2.0",
        id: 101,
        method: "initialize",
        params: { protocolVersion: "2024-11-05" },
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 102,
        method: "tools/call",
        params: {
          name: "mind_search",
          arguments: { query: "太空电梯" },
        },
      }),
    ].join("\n");

    proc.stdin.write(`${stdioInput}\n`);
    proc.stdin.end();

    const stdoutText = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;
    expect(exitCode).toBe(0);

    const lines = stdoutText
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as JsonRpcResponse);
    expect(lines.length).toBe(2);
    expect(lines[0]?.id).toBe(101);
    expect(lines[1]?.id).toBe(102);
    const stdioSearch = lines[1]?.result as ToolCallPayload<{
      hits: SearchHit[];
    }>;
    expect(stdioSearch.structuredContent.hits.length).toBeGreaterThan(0);
  });
});
