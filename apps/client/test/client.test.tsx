import { expect, open, test } from "nsh/test";
import { workspaceHeading } from "../src/workspace";

test("workspaceHeading falls back to MindGrove when empty", () => {
  expect(workspaceHeading()).toBe("MindGrove");
});

test("mounts the native MindMapCanvas inside the client shell", async () => {
  const app = await open("../App.tsx", {
    width: 1280,
    height: 800,
  });
  expect(app.texts()).toContain("MindGrove");
  expect(app.texts()).toContain(
    "Paste LLM answer or open Q&A to grow your map",
  );
});
