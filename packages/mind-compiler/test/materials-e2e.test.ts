import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ingestAndCompile,
  lintVault,
  MindVault,
  searchVault,
} from "../src/index.ts";

const MATERIALS_DIR = resolve(import.meta.dirname, "../../../materials");

describe("mind-compiler end-to-end on materials/01..04", () => {
  const tempDirs: string[] = [];

  function makeTempVault(): MindVault {
    const dir = mkdtempSync(join(tmpdir(), "mindgrove-vault-"));
    tempDirs.push(dir);
    return new MindVault(dir);
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("compiles all 4 real sci-fi/materials Q&A files into an interlinked mindmap + wiki with 0 lint errors and accurate BM25 + L3 retrieval", async () => {
    const vault = makeTempVault();
    const files = [
      { file: "01.md", title: "三体智子与古筝行动高光" },
      { file: "02.md", title: "质子二维展开与活性炭比表面积" },
      { file: "03.md", title: "纳米飞刃与碳纳米管切割力学" },
      { file: "04.md", title: "太空电梯悬索力学与工程瓶颈" },
    ];

    for (const entry of files) {
      const content = readFileSync(join(MATERIALS_DIR, entry.file), "utf8");
      const result = await ingestAndCompile(
        vault,
        {
          content,
          title: entry.title,
          origin: "chat",
        },
        { now: "2026-12-11T04:00:00.000Z" },
      );
      expect(result.deduplicated).toBe(false);
      expect(result.compiledSlugs.length).toBeGreaterThan(0);
      expect(result.appliedCount).toBeGreaterThan(0);
    }

    const dupContent = readFileSync(join(MATERIALS_DIR, "03.md"), "utf8");
    const dupResult = await ingestAndCompile(vault, {
      content: dupContent,
      title: "重复导入",
    });
    expect(dupResult.deduplicated).toBe(true);
    expect(dupResult.appliedCount).toBe(0);

    const issues = lintVault(vault);
    const errors = issues.filter((i) => i.severity === "error");
    expect(errors).toEqual([]);

    const map = vault.getMap("main");
    expect(map).not.toBeNull();
    expect(Object.keys(map!.nodes).length).toBeGreaterThan(10);

    const trapHits = searchVault(vault, "直径陷阱 飞刃 崩断");
    expect(trapHits.length).toBeGreaterThan(0);
    expect(trapHits[0]?.mapNodeIds.length).toBeGreaterThan(0);

    const carbonHits = searchVault(vault, "活性炭 网球场 比表面积 MOFs");
    expect(carbonHits.length).toBeGreaterThan(0);

    const elevatorHits = searchVault(vault, "太空电梯 同步轨道 锥度比 月球");
    expect(elevatorHits.length).toBeGreaterThan(0);

    const topCard = vault.getConceptCard(trapHits[0]!.slug);
    expect(topCard).not.toBeNull();
    expect(topCard!.frontmatter.status).toBe("draft");
    expect(topCard!.citations.length).toBeGreaterThan(0);

    const slice = vault.readSourceSlice(topCard!.citations[0]!);
    expect(slice.text.length).toBeGreaterThan(20);
    expect(slice.endLine).toBeLessThanOrEqual(slice.totalLines);
  });

  it("flags wiki-only-citation anti-poisoning errors and preserves locked human-edited nodes during LLM compilation", async () => {
    const vault = makeTempVault();
    vault.ensureLayout("2026-12-11T04:00:00.000Z");

    vault.applyMapPatch({
      batchId: "human-1",
      mapId: "main",
      actor: "human",
      reason: "curate branch",
      createdAt: "2026-12-11T04:01:00.000Z",
      operations: [
        {
          type: "create_node",
          node: {
            id: "locked-branch",
            parentId: "main-root",
            title: "我亲自整理的纳米材料分支",
            badges: [],
            collapsed: false,
            humanEdited: true,
            locked: true,
          },
        },
      ],
    });

    const content = readFileSync(join(MATERIALS_DIR, "03.md"), "utf8");
    await ingestAndCompile(
      vault,
      {
        content,
        title: "纳米飞刃",
        parentNodeId: "locked-branch",
      },
      {
        now: "2026-12-11T04:02:00.000Z",
        modelClient: {
          completeJson: async (prompt) => {
            expect(prompt.system).toContain("De-transactionalize");
            expect(prompt.system).toContain(
              "scientific facts, first principles",
            );
            expect(prompt.user).toContain("1 | ");
            expect(prompt.user).toContain("locked=true");
            const relMatch = /Source relPath: (\S+)/.exec(prompt.user);
            const relPath = relMatch?.[1] ?? "";
            return JSON.stringify({
              concepts: [
                {
                  slug: "cnt-tensile-limit",
                  title: "碳纳米管拉伸极限",
                  summary: "单根完美碳纳米管拉伸强度超 100 GPa",
                  tags: ["100 GPa", "55 cm"],
                  links: [],
                  body: `单根完美碳纳米管理论强度超 100 GPa，清华团队世界纪录 55 厘米 ^[${relPath}:6-19]`,
                },
              ],
              nodes: [
                {
                  parentId: "locked-branch",
                  title: "碳纳米管拉伸极限",
                  badges: [{ label: "100 GPa", tone: "accent" }],
                  conceptSlug: "cnt-tensile-limit",
                },
              ],
            });
          },
        },
      },
    );

    const updatedMap = vault.getMap("main")!;
    expect(updatedMap.nodes["locked-branch"]?.title).toBe(
      "我亲自整理的纳米材料分支",
    );
    expect(updatedMap.nodes["locked-branch"]?.childIds.length).toBe(1);
    expect(lintVault(vault).filter((i) => i.severity === "error")).toEqual([]);

    vault.writeConceptCard({
      frontmatter: {
        slug: "poisoned-summary",
        title: "二次转述无原文卡片",
        summary: "只引用别的维基卡",
        status: "draft",
        tags: [],
        sources: [],
        links: ["cnt-tensile-limit"],
        humanVerified: false,
        hasConflict: false,
        updatedAt: "2026-12-11T04:03:00.000Z",
      },
      body: "这张卡只引用了 [[cnt-tensile-limit]]，没有任何原始对话行号锚点。",
      citations: [],
    });

    const poisonedIssues = lintVault(vault);
    expect(
      poisonedIssues.some(
        (i) =>
          i.code === "wiki-only-citation" && i.target === "poisoned-summary",
      ),
    ).toBe(true);
  });
});
