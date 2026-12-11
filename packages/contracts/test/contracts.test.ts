import { describe, expect, it } from "vitest";
import { formatLineCitation, parseLineCitation } from "../src/index.ts";

describe("line citation contract", () => {
  it("parses and formats range citations", () => {
    const parsed = parseLineCitation("^[2026-12/03.md:29-36]");
    expect(parsed).toEqual({
      relPath: "2026-12/03.md",
      startLine: 29,
      endLine: 36,
    });
    expect(parsed && formatLineCitation(parsed)).toBe("^[2026-12/03.md:29-36]");
  });

  it("parses single-line citations", () => {
    const parsed = parseLineCitation("^[02.md:19]");
    expect(parsed).toEqual({
      relPath: "02.md",
      startLine: 19,
      endLine: 19,
    });
    expect(parsed && formatLineCitation(parsed)).toBe("^[02.md:19]");
  });

  it("rejects sources prefix, L prefix, and inverted ranges", () => {
    expect(parseLineCitation("^[sources/02.md:1-5]")).toBeNull();
    expect(parseLineCitation("^[02.md:L1-L5]")).toBeNull();
    expect(parseLineCitation("^[02.md:10-5]")).toBeNull();
    expect(parseLineCitation("^[02.md:0-5]")).toBeNull();
  });
});
