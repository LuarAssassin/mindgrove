import { describe, expect, it } from "vitest";
import { inspectSource } from "../checks/source.ts";

describe("source structure guardrails", () => {
  it("rejects single-line and multi-line comments in TypeScript", () => {
    const slash = "/" + "/";
    const open = "/" + "*";
    const close = "*" + "/";
    const tsWithSingle = `${slash} comment\nexport const x = 1;\n`;
    const tsWithMulti = `${open} block ${close}\nexport const x = 1;\n`;
    expect(inspectSource("sample.ts", tsWithSingle)).toHaveLength(1);
    expect(inspectSource("sample.ts", tsWithMulti)).toHaveLength(1);
  });

  it("allows clean TypeScript without comments or unsafe assertions", () => {
    const clean =
      "export function add(a: number, b: number): number {\n  return a + b;\n}\n";
    expect(inspectSource("sample.ts", clean)).toEqual([]);
  });

  it("rejects any, double unknown assertion, and skipped tests", () => {
    const anyCode = "export const v: " + "any = 1;\n";
    const doubleCast = "export const v = (1 as " + "unknown as string);\n";
    const skipped = "it." + "skip('x', () => {});\n";
    expect(inspectSource("a.ts", anyCode)).toHaveLength(1);
    expect(inspectSource("b.ts", doubleCast)).toHaveLength(1);
    expect(inspectSource("c.test.ts", skipped)).toHaveLength(1);
  });

  it("rejects files exceeding 400 lines", () => {
    const longFile = Array.from(
      { length: 401 },
      (_, i) => `const v${i} = ${i};`,
    ).join("\n");
    const violations = inspectSource("long.ts", `${longFile}\n`);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("401 lines");
  });

  it("rejects comments in CSS, Rust, and Python", () => {
    const cssOpen = "/" + "*";
    const cssClose = "*" + "/";
    const rsSlash = "/" + "/";
    expect(
      inspectSource("a.css", `${cssOpen} x ${cssClose}\nbody {}\n`),
    ).toHaveLength(1);
    expect(inspectSource("a.rs", `${rsSlash} x\nfn main() {}\n`)).toHaveLength(
      1,
    );
    expect(inspectSource("a.py", "# x\nx = 1\n")).toHaveLength(1);
  });
});
