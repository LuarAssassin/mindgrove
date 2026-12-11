import { describe, expect, it } from "vitest";
import { createEmptyMindMap } from "../src/index.ts";

describe("mind-compiler shell", () => {
  it("creates an empty mind map with a root node", () => {
    const map = createEmptyMindMap(
      "default",
      "Every Mind",
      "2026-12-11T00:00:00.000Z",
    );
    expect(map.rootId).toBe("default-root");
    expect(map.nodes[map.rootId]?.title).toBe("Every Mind");
    expect(map.nodes[map.rootId]?.parentId).toBeNull();
  });
});
