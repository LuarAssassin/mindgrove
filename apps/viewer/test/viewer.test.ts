import { describe, expect, it } from "vitest";
import { describeCanvasState } from "../src/main.ts";

describe("viewer shell", () => {
  it("describes empty canvas state", () => {
    expect(describeCanvasState(null)).toBe("empty");
  });
});
