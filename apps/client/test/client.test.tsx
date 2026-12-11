import type {
  ConceptCard,
  IngestResult,
  MindMapDocument,
  MindNodeMeta,
  SourceSlice,
} from "@every-mind/contracts";
import { createMindMap } from "nsh-mindmap";
import { expect, open, test } from "nsh/test";
import { workspaceHeading } from "../src/workspace";

const BASE = "http://127.0.0.1:9537";

function jsonStub(body: unknown, status = 200) {
  return {
    status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

test("workspaceHeading falls back to MindGrove when empty", () => {
  expect(workspaceHeading()).toBe("MindGrove");
});

test("mounts MindMapCanvas first with empty dual guide and collapsed drawer", async () => {
  const emptyDoc: MindMapDocument = createMindMap<MindNodeMeta>(
    "main",
    "MindGrove",
    "2026-12-11T00:00:00.000Z",
  );
  const app = await open("../App.tsx", {
    width: 1280,
    height: 800,
    platform: "macos",
    network: {
      [`GET ${BASE}/api/health`]: jsonStub({ ok: true, hostId: "test-host" }),
      [`GET ${BASE}/api/maps/default`]: jsonStub(emptyDoc),
      [`GET ${BASE}/api/gateway/providers`]: jsonStub({ providers: [] }),
      [`GET ${BASE}/api/gateway/selection`]: jsonStub({}),
      [`GET ${BASE}/api/lint`]: jsonStub({ issues: [] }),
    },
  });

  await app.waitFor("id:empty-guide-overlay");
  expect(app.shows("id:empty-action-paste")).toBe(true);
  expect(app.shows("id:empty-action-qa")).toBe(true);
  expect(app.shows("id:inspector-drawer")).toBe(false);
});

test("distills pasted content into canvas tree and opens L2 card + L3 source slice", async () => {
  const emptyDoc: MindMapDocument = createMindMap<MindNodeMeta>(
    "main",
    "MindGrove",
    "2026-12-11T00:00:00.000Z",
  );

  let cardStatus: "draft" | "reviewed" = "draft";
  const buildCard = (): ConceptCard => ({
    frontmatter: {
      slug: "cnt-tensile-limit",
      title: "碳纳米管拉伸极限",
      summary: "单根完美碳纳米管理论抗拉强度超 100 GPa",
      status: cardStatus,
      tags: ["100 GPa"],
      sources: ["2026-12/src-01.md"],
      links: [],
      humanVerified: cardStatus === "reviewed",
      hasConflict: false,
      updatedAt: "2026-12-11T10:00:00.000Z",
    },
    body: "单根完美碳纳米管理论拉伸强度超过 100 GPa ^[2026-12/src-01.md:6-19]",
    citations: [{ relPath: "2026-12/src-01.md", startLine: 6, endLine: 19 }],
  });

  const slice: SourceSlice = {
    relPath: "2026-12/src-01.md",
    startLine: 6,
    endLine: 19,
    totalLines: 25,
    lines: ["单根完美碳纳米管理论强度超 100 GPa。"],
    text: "单根完美碳纳米管理论强度超 100 GPa。",
  };

  const ingestPayload: IngestResult = {
    source: {
      id: "src-01",
      relPath: "2026-12/src-01.md",
      title: "纳米飞刃物理极限",
      origin: "paste",
      sha256: "abc123",
      lineCount: 25,
      createdAt: "2026-12-11T10:00:00.000Z",
    },
    deduplicated: false,
    compiledSlugs: ["cnt-tensile-limit"],
    appliedCount: 1,
    patchBatch: {
      batchId: "compile-src-01",
      mapId: "main",
      actor: "agent",
      reason: "compile src-01",
      sourceIds: ["src-01"],
      createdAt: "2026-12-11T10:00:00.000Z",
      operations: [
        {
          type: "create_node",
          node: {
            id: "node-cnt-01",
            parentId: emptyDoc.rootId,
            title: "碳纳米管拉伸极限",
            summary: "单根理论强度超 100 GPa",
            badges: [{ label: "100 GPa", tone: "accent" }],
            meta: { conceptSlug: "cnt-tensile-limit" },
            collapsed: false,
            humanEdited: false,
            locked: false,
          },
        },
      ],
    },
  };

  const app = await open("../App.tsx", {
    width: 1280,
    height: 800,
    platform: "macos",
    network: {
      [`GET ${BASE}/api/health`]: jsonStub({ ok: true, hostId: "test-host" }),
      [`GET ${BASE}/api/maps/default`]: jsonStub(emptyDoc),
      [`POST ${BASE}/api/sources/ingest`]: jsonStub(ingestPayload, 201),
      [`GET ${BASE}/api/concepts/cnt-tensile-limit`]: () =>
        jsonStub(buildCard()),
      [`PATCH ${BASE}/api/concepts/cnt-tensile-limit`]: () => {
        cardStatus = "reviewed";
        return jsonStub(buildCard());
      },
      [`GET ${BASE}/api/sources/slice*`]: jsonStub(slice),
      [`GET ${BASE}/api/gateway/providers`]: jsonStub({ providers: [] }),
      [`GET ${BASE}/api/gateway/selection`]: jsonStub({}),
      [`GET ${BASE}/api/lint`]: jsonStub({ issues: [] }),
    },
  });

  await app.waitFor("id:empty-action-paste");
  await app.press("id:empty-action-paste");
  await app.waitFor("id:paste-ingest-modal");
  await app.type("id:paste-content-input", "碳纳米管拉伸强度超过 100 GPa");
  await app.press("id:paste-submit-button");

  await app.waitFor("id:active-concept-card");
  expect(app.shows("id:empty-guide-overlay")).toBe(false);
  expect(app.texts()).toContain("碳纳米管拉伸极限");

  await app.press("id:citation-chip-6-19");
  await app.waitFor("id:active-source-slice");
  expect(app.texts()).toContain("单根完美碳纳米管理论强度超 100 GPa。");

  await app.press("id:card-mark-reviewed");
  await app.waitUntil(() => app.texts().includes("reviewed"));
});

test("switches to MindMapOutline on mobile viewport and opens gateway tab", async () => {
  const doc: MindMapDocument = createMindMap<MindNodeMeta>(
    "main",
    "MindGrove",
    "2026-12-11T00:00:00.000Z",
  );
  const app = await open("../App.tsx", {
    width: 390,
    height: 844,
    platform: "ios",
    network: {
      [`GET ${BASE}/api/health`]: jsonStub({ ok: true, hostId: "test-host" }),
      [`GET ${BASE}/api/maps/default`]: jsonStub(doc),
      [`GET ${BASE}/api/gateway/providers`]: jsonStub({ providers: [] }),
      [`GET ${BASE}/api/gateway/selection`]: jsonStub({}),
      [`GET ${BASE}/api/lint`]: jsonStub({ issues: [] }),
    },
  });

  await app.waitFor("id:topbar-toggle-view");
  expect(app.texts()).toContain("切换导图");

  await app.press("id:topbar-toggle-drawer");
  await app.waitFor("id:drawer-tab-gateway");
  await app.press("id:drawer-tab-gateway");
  await app.waitFor("id:gateway-settings-panel");
  expect(app.texts()).toContain("防知识库中毒确定性体检（Lint）");
});
